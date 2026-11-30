import { AsyncLock } from "@yorozu/utils"
import { compareIndexKey, inRange } from "./bounds"
import { createTxAls, type TxAlsGate } from "./tx-als"
import type {
    Collection,
    CollectionDef,
    Db,
    DbSchema,
    IndexDef,
    IndexKey,
    FlushOpts,
    PutOpts,
    ScanBound,
    ScanHit,
    TxMode,
} from "./types"

function abortedReason(signal?: AbortSignal): unknown | undefined {
    if (!signal?.aborted) return undefined
    return signal.reason ?? new DOMException("The operation was aborted.", "AbortError")
}

function isScalarKey(value: unknown): value is string | number {
    return typeof value === "string" || (typeof value === "number" && !Number.isNaN(value))
}

function projectIndexKey(row: Record<string, unknown>, keyPath: string | readonly string[]): IndexKey | undefined {
    if (typeof keyPath === "string") {
        let value = row[keyPath]
        if (!isScalarKey(value)) return undefined
        return value
    }
    let parts: Array<string | number> = []
    for (let field of keyPath) {
        let value = row[field]
        if (!isScalarKey(value)) return undefined
        parts.push(value)
    }
    return parts
}

function primaryKeyOf(row: Record<string, unknown>, keyPath: string): string {
    let raw = row[keyPath]
    if (raw === undefined || raw === null) throw new Error(`missing primary key field: ${keyPath}`)
    return String(raw)
}

function withStringPk<T extends Record<string, unknown>>(row: T, keyPath: string, pk: string): T {
    if (row[keyPath] === pk) return row
    return { ...row, [keyPath]: pk }
}

function cloneRow<T extends Record<string, unknown>>(row: T): T {
    return { ...row }
}

function compareHits(a: ScanHit<unknown>, b: ScanHit<unknown>, rev: boolean): number {
    let c = compareIndexKey(a.indexKey, b.indexKey)
    if (c === 0) c = compareIndexKey(a.primaryKey, b.primaryKey)
    return rev ? -c : c
}

class MemoryCollection<T extends Record<string, unknown>> implements Collection<T> {
    readonly name: string
    protected _keyPath: string
    protected _indexes: Map<string, IndexDef>
    protected _rows: Map<string, T> = new Map()

    constructor(def: CollectionDef) {
        this.name = def.name
        this._keyPath = def.keyPath
        this._indexes = new Map()
        for (let index of def.indexes ?? []) {
            this._indexes.set(index.name, index)
        }
    }

    async get(key: string): Promise<T | null> {
        let row = this._rows.get(key)
        return row ? cloneRow(row) : null
    }

    async getMany(keys: readonly string[]): Promise<Array<T | null>> {
        let out: Array<T | null> = []
        for (let key of keys) {
            let row = this._rows.get(key)
            out.push(row ? cloneRow(row) : null)
        }
        return out
    }

    protected _assertUnique(pk: string, row: T): void {
        for (let index of this._indexes.values()) {
            if (index.unique !== true) continue
            let key = projectIndexKey(row, index.keyPath)
            if (key === undefined) continue
            for (let [otherPk, other] of this._rows) {
                if (otherPk === pk) continue
                let otherKey = projectIndexKey(other, index.keyPath)
                if (otherKey === undefined) continue
                if (compareIndexKey(key, otherKey) === 0) {
                    throw new Error(`unique index conflict: ${index.name}`)
                }
            }
        }
    }

    async put(row: T, _opts?: PutOpts): Promise<void> {
        let pk = primaryKeyOf(row, this._keyPath)
        let stored = cloneRow(withStringPk(row, this._keyPath, pk))
        this._assertUnique(pk, stored)
        this._rows.set(pk, stored)
    }

    async putMany(rows: readonly T[], _opts?: PutOpts): Promise<void> {
        for (let row of rows) {
            let pk = primaryKeyOf(row, this._keyPath)
            let stored = cloneRow(withStringPk(row, this._keyPath, pk))
            this._assertUnique(pk, stored)
            this._rows.set(pk, stored)
        }
    }

    async delete(keys: readonly string[]): Promise<void> {
        for (let key of keys) {
            this._rows.delete(key)
        }
    }

    async clear(): Promise<void> {
        this._rows.clear()
    }

    async count(): Promise<number> {
        return this._rows.size
    }

    async getAll(): Promise<T[]> {
        let entries = [...this._rows.entries()]
        entries.sort((a, b) => compareIndexKey(a[0], b[0]))
        let out: T[] = []
        for (let [, row] of entries) out.push(cloneRow(row))
        return out
    }

    async scan(index: string, bound: ScanBound = {}): Promise<Array<ScanHit<T>>> {
        let hits: Array<ScanHit<T>> = []
        if (index === "__pk") {
            for (let [pk, row] of this._rows) {
                if (!inRange(pk, bound)) continue
                hits.push(
                    bound.keysOnly
                        ? { primaryKey: pk, indexKey: pk }
                        : { primaryKey: pk, indexKey: pk, value: cloneRow(row) },
                )
            }
        } else {
            let def = this._indexes.get(index)
            if (!def) throw new Error(`unknown index: ${index}`)
            for (let [pk, row] of this._rows) {
                let indexKey = projectIndexKey(row, def.keyPath)
                if (indexKey === undefined) continue
                if (!inRange(indexKey, bound)) continue
                hits.push(
                    bound.keysOnly ? { primaryKey: pk, indexKey } : { primaryKey: pk, indexKey, value: cloneRow(row) },
                )
            }
        }
        let rev = bound.direction === "rev"
        hits.sort((a, b) => compareHits(a, b, rev))
        if (bound.limit !== undefined) {
            hits = hits.slice(0, Math.max(0, bound.limit))
        }
        return hits
    }
}

class WriteGuardCollection<T extends Record<string, unknown>> implements Collection<T> {
    readonly name: string

    constructor(
        protected _inner: Collection<T>,
        protected _mode: { value: TxMode | null },
    ) {
        this.name = _inner.name
    }

    protected _assertWritable(): void {
        if (this._mode.value === "r") throw new Error("write is not allowed in a read-only transact")
    }

    get(key: string): Promise<T | null> {
        return this._inner.get(key)
    }

    getMany(keys: readonly string[]): Promise<Array<T | null>> {
        return this._inner.getMany(keys)
    }

    async put(row: T, opts?: PutOpts): Promise<void> {
        this._assertWritable()
        await this._inner.put(row, opts)
    }

    async putMany(rows: readonly T[], opts?: PutOpts): Promise<void> {
        this._assertWritable()
        await this._inner.putMany(rows, opts)
    }

    async delete(keys: readonly string[]): Promise<void> {
        this._assertWritable()
        await this._inner.delete(keys)
    }

    async clear(): Promise<void> {
        this._assertWritable()
        await this._inner.clear()
    }

    count(): Promise<number> {
        return this._inner.count()
    }

    getAll(): Promise<T[]> {
        return this._inner.getAll()
    }

    scan(index: string, bound?: ScanBound): Promise<Array<ScanHit<T>>> {
        return this._inner.scan(index, bound)
    }
}

class NestedTxDb implements Db {
    constructor(
        protected _inner: Db,
        protected _mode: { value: TxMode | null },
    ) {}

    get schema(): DbSchema {
        return this._inner.schema
    }

    collection<T extends Record<string, unknown>>(name: string): Collection<T> {
        return new WriteGuardCollection(this._inner.collection(name), this._mode)
    }

    transact<R>(_names: readonly string[], _mode: TxMode, _fn: (db: Db) => Promise<R>): Promise<R> {
        return Promise.reject(new Error("nested transact is not supported"))
    }

    flush(opts?: FlushOpts): Promise<void> {
        if (this._mode.value === "r") return Promise.resolve()
        let aborted = abortedReason(opts?.signal)
        if (aborted !== undefined) return Promise.reject(aborted)
        return this._inner.flush(opts)
    }

    close(): Promise<void> {
        return this._inner.close()
    }
}

class MemoryDb implements Db {
    readonly schema: DbSchema
    protected _collections: Map<string, MemoryCollection<Record<string, unknown>>>
    protected _lock: AsyncLock = new AsyncLock()
    protected _inTransact: TxAlsGate = createTxAls()
    protected _txView: Db
    protected _txMode: { value: TxMode | null } = { value: null }

    constructor(schema: DbSchema) {
        this.schema = schema
        this._collections = new Map()
        this._txView = new NestedTxDb(this, this._txMode)
        for (let def of schema.collections) {
            this._collections.set(def.name, new MemoryCollection(def))
        }
    }

    collection<T extends Record<string, unknown>>(name: string): Collection<T> {
        let col = this._collections.get(name)
        if (!col) throw new Error(`unknown collection: ${name}`)
        return col as Collection<T>
    }

    transact<R>(names: readonly string[], mode: TxMode, fn: (db: Db) => Promise<R>): Promise<R> {
        for (let name of names) {
            if (!this._collections.has(name)) throw new Error(`unknown collection: ${name}`)
        }
        return this._inTransact.enter((als) => {
            if (als.getStore()) return Promise.reject(new Error("nested transact is not supported"))
            return this._lock.with(() =>
                als.run(async () => {
                    this._txMode.value = mode
                    try {
                        return await fn(this._txView)
                    } finally {
                        this._txMode.value = null
                    }
                }),
            )
        })
    }

    flush(opts?: FlushOpts): Promise<void> {
        let aborted = abortedReason(opts?.signal)
        if (aborted !== undefined) return Promise.reject(aborted)
        return Promise.resolve()
    }

    close(): Promise<void> {
        return Promise.resolve()
    }
}

export async function openMemoryDb(schema: DbSchema): Promise<Db> {
    return new MemoryDb(schema)
}
