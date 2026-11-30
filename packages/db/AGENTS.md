# @yorozu/db

Injectable collection store. Root export is the memory driver and the shared types. `./tx-als` is the async-context gate drivers use.

Import the root entry unless a section names another export path. Signatures are the published TypeScript surface. A `=` default on a parameter is the default. Defaults applied in the function body are under Defaults.

## Exports

## `.`

```text
interface Collection<T extends Record<string, unknown> = Record<string, unknown>> {
    readonly name: string
    get(key: string): Promise<T | null>
    getMany(keys: readonly string[]): Promise<Array<T | null>>
    put(row: T, opts?: PutOpts): Promise<void>
    putMany(rows: readonly T[], opts?: PutOpts): Promise<void>
    delete(keys: readonly string[]): Promise<void>
    clear(): Promise<void>
    count(): Promise<number>
    /** Full values. Do not use on blob collections for eviction. */
    getAll(): Promise<T[]>
    scan(index: string, bound?: ScanBound): Promise<Array<ScanHit<T>>>
}

type CollectionDef = {
    name: string
    keyPath: string
    indexes?: readonly IndexDef[]
}

function compareIndexKey(a: IndexKey, b: IndexKey): -1 | 0 | 1

interface Db {
    readonly schema: DbSchema
    collection<T extends Record<string, unknown>>(name: string): Collection<T>
    transact<R>(names: readonly string[], mode: TxMode, fn: (db: Db) => Promise<R>): Promise<R>
    flush(opts?: FlushOpts): Promise<void>
    close(): Promise<void>
}

interface DbDriver {
    open(schema: DbSchema): Promise<Db>
    drop?(schema: DbSchema): Promise<void>
}

type DbSchema = {
    name: string
    version: number
    collections: readonly CollectionDef[]
}

const DEFAULT_AUTO_FLUSH_IDLE_MS: number = 1000

const DEFAULT_AUTO_FLUSH_PENDING: number = 32

type FlushOpts = {
    reason?: "idle" | "hidden" | "explicit"
    signal?: AbortSignal
}

type IndexDef = {
    name: string
    keyPath: string | readonly string[]
    unique?: boolean
}

type IndexKey = string | number | Array<string | number>

function inRange(indexKey: IndexKey, bound: ScanBound = {}): boolean

async function openMemoryDb(schema: DbSchema): Promise<Db>

type PutOpts = { flush?: "now" | "batch" }

type ScanBound = {
    lt?: IndexKey
    lte?: IndexKey
    gt?: IndexKey
    gte?: IndexKey
    limit?: number
    /**
     * When true, implementations MUST NOT materialize row values.
     * ScanHit.value is omitted.
     */
    keysOnly?: boolean
    direction?: "fwd" | "rev"
}

type ScanHit<T> = {
    primaryKey: string
    indexKey: IndexKey
    value?: T
}

type TxMode = "r" | "rw"

```

## `./tx-als`

```text
function createTxAls(): TxAlsGate

type TxAls = {
    getStore(): true | undefined
    run<R>(fn: () => R): R
}

type TxAlsGate = {
    enter<R>(fn: (als: TxAls) => Promise<R>): Promise<R>
}

```


## Defaults

- `openMemoryDb(schema)` keeps rows in memory for that `Db` instance. `put` without `opts.flush` is `"batch"` only if the driver implements batching. The memory driver applies puts immediately.
- `DEFAULT_AUTO_FLUSH_PENDING` is 32. `DEFAULT_AUTO_FLUSH_IDLE_MS` is 1000. Drivers that honor `autoFlush: true` use those when `pendingPuts` / `idleMs` are omitted or not finite (`pendingPuts` also rejects `< 1`).
- `ScanBound.direction` defaults to forward when omitted. `keysOnly: true` means `ScanHit.value` is omitted.
- `compareIndexKey` orders arrays element-wise after comparing lengths only when the code says so; the return is `-1 | 0 | 1`.
- `./tx-als` `createTxAls()` uses `globalThis.AsyncLocalStorage` when that constructor exists, otherwise a no-op gate whose `getStore()` is `undefined`.

No reduced-motion API.

## Rules

- Do put the primary key on `keyPath` as a string. `get` / `delete` take that string, not the raw index key.
- Do use `scan(index, bound)` for range reads. `getAll` materializes every value.
- Don't call `transact` with a collection name missing from `schema.collections`.
- Don't put a second row on an index with `unique: true` when another primary key already holds that index key. The put throws. The same primary key may change its own key. A missing index key is not a conflict.

## Examples

```ts
import { openMemoryDb, type DbSchema } from "@yorozu/db"

let schema: DbSchema = {
    name: "app",
    version: 1,
    collections: [{ name: "notes", keyPath: "id" }],
}
let db = await openMemoryDb(schema)
await db.collection<{ id: string; text: string }>("notes").put({ id: "1", text: "hi" })
await db.close()
```

### tx-als

```ts
import { createTxAls } from "@yorozu/db/tx-als"

let gate = createTxAls()
await gate.enter(async (als) => {
    void als.getStore()
})
```
