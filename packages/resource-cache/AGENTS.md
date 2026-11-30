# @yorozu/resource-cache

Byte-capped blob rows on a `@yorozu/db` collection, with an optional L1 map.

Import the root entry unless a section names another export path. Signatures are the published TypeScript surface. A `=` default on a parameter is the default. Defaults applied in the function body are under Defaults.

## Exports

## `.`

```text
const BY_EVICT_CLASS_INDEX: string = "by-evict-class"

const BY_EVICT_INDEX: string = "by-evict"

type BytesCapItem = {
    key: string
    storedAt: number
    bytes: number
    class?: ResourceClass
}

class BytesLruMap<K, V> {
    constructor(opts: {
            maxBytes: number
            sizeOf: (value: V) => number
            maxEntries?: number
            onEvict?: (key: K, value: V) => void
            acceptOversize?: boolean
        })
    get size(): number
    get byteSize(): number
    get maxBytes(): number
    setMaxBytes(next: number): void
    get(key: K): V | undefined
    peek(key: K): V | undefined
    has(key: K): boolean
    set(key: K, value: V): boolean
    delete(key: K): boolean
    clear(): void
    *[Symbol.iterator](): IterableIterator<[K, V]>
}

function createResourceCache<Meta = unknown>(opts: {
    collection: Collection<ResourceRow<Meta>>
    drop: DropHandler<Meta>
    caps?: ResourceCacheCaps
    l1?: BytesLruMap<string, ResourceRow<Meta>>
    onDropped?(keys: string[], reason: DropReason): void
    evictMetaEveryNPuts?: number
    log?: Logger
    preferDrop?: ResourceClass[]
}): ResourceCache<Meta>

let dropDelete: DropHandler<unknown> = {
    async apply(col: Collection<ResourceRow<unknown>>, plan: DropPlan): Promise<void> {
        if (plan.keys.length === 0) return
        await col.delete(plan.keys)
    },
}

type DropHandler<Meta = unknown> = {
    apply(col: Collection<ResourceRow<Meta>>, plan: DropPlan): Promise<void>
}

type DropPlan = { keys: string[]; reason: DropReason }

type DropReason = "ttl" | "count" | "bytes"

function dropStripBlob<Meta = unknown>(): DropHandler<Meta>

async function listEvictItems<Meta = unknown>(
    col: Collection<ResourceRow<Meta>>,
    opts?: { beforeStoredAt?: number; limit?: number; includeClass?: boolean },
): Promise<BytesCapItem[]>

type ResourceCache<Meta = unknown> = {
    get(key: string): Promise<ResourceRow<Meta> | null>
    put(record: Omit<ResourceRow<Meta>, "bytes"> & { bytes?: number }): Promise<void>
    delete(keys: string[]): Promise<void>
    clear(): Promise<void>
    evict(mode?: "full" | "meta" | "bytes"): Promise<void>
    setCaps(next: ResourceCacheCaps): Promise<void>
    getBytesTotal(): Promise<number>
    peekL1(key: string): ResourceRow<Meta> | undefined
}

type ResourceCacheCaps = {
    maxBytes?: number
    maxAgeMs?: number
    maxEntries?: number
}

type ResourceClass = "thumb" | "original" | (string & {})

function resourceCollectionDef(name: string): CollectionDef

type ResourceRow<Meta = unknown> = {
    key: string
    storedAt: number
    bytes: number
    blob?: Blob
    class?: ResourceClass
    meta: Meta
}

function resourceSchema(dbName: string, collectionNames: string[], version: number = 2): DbSchema

```


## Defaults

- `resourceSchema(dbName, collectionNames, version = 2)` builds one `resourceCollectionDef` per name. Indexes are `BY_EVICT_INDEX` (`"by-evict"`) and `BY_EVICT_CLASS_INDEX` (`"by-evict-class"`).
- `createResourceCache` requires `collection` and `drop`. `caps` defaults to `{}` (no max bytes, age, or entries). `log` defaults to `init("yorozu-resource-cache", "evict")`. `evict` mode defaults to `"full"`.
- `dropDelete` deletes rows. `dropStripBlob()` removes blob payloads and keeps the row. `preferDrop` is used only when the array is non-empty.
- `BytesLruMap` is an L1 keyed by string. Pass it as `l1` or the cache does not keep one.
- `listEvictItems` `includeClass` defaults off.

No reduced-motion API.

## Rules

- Do set `bytes` on `put`, or let the cache measure `blob`. Eviction uses those bytes. A put larger than `caps.maxBytes` deletes that key and its L1 entry and does not write the new blob. If the new value does not fit in L1, the previous L1 entry for that key is dropped.
- Do pass `dropDelete` unless you need the row to survive without its blob.
- Don't call `getAll` on this collection from `@yorozu/db` to evict. Use `listEvictItems` / `evict`.

## Examples

```ts
import { openMemoryDb } from "@yorozu/db"
import { createResourceCache, dropDelete, resourceSchema, type ResourceRow } from "@yorozu/resource-cache"

let db = await openMemoryDb(resourceSchema("files", ["blobs"]))
let cache = createResourceCache({
    collection: db.collection<ResourceRow>("blobs"),
    drop: dropDelete,
    caps: { maxBytes: 1024 },
})
await cache.put({ key: "a", storedAt: Date.now(), meta: null, bytes: 4 })
```
