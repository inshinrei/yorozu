# @yorozu/db-idb

IndexedDB `DbDriver` for `@yorozu/db`.

Import the root entry unless a section names another export path. Signatures are the published TypeScript surface. A `=` default on a parameter is the default. Defaults applied in the function body are under Defaults.

## Exports

## `.`

```text
function createIdbDriver(
    opts: {
        dbName?: string
        indexedDB?: IDBFactory
        IDBKeyRange?: typeof IDBKeyRange
        log?: Logger
        deferPut?: (collectionName: string) => boolean
        autoFlush?: boolean | { pendingPuts?: number; idleMs?: number }
    } = {},
): DbDriver

```


## Defaults

- `createIdbDriver({})` uses the global `indexedDB` and `IDBKeyRange`. `dbName` falls back to `schema.name` from `open`.
- `autoFlush` omitted, `false`, or a non-object means no auto flush. `true` or `{}` uses `DEFAULT_AUTO_FLUSH_PENDING` (32) and `DEFAULT_AUTO_FLUSH_IDLE_MS` (1000) from `@yorozu/db`. Non-finite or `pendingPuts < 1` also falls back to those constants. `idleMs < 0` falls back to 1000.
- `log` defaults to a logger from `@yorozu/log` `init` inside the driver. `deferPut` omitted means puts are not deferred.

No reduced-motion API.

## Rules

- Do pass the same `DbSchema` you would pass to `openMemoryDb`. This package does not define collections.
- Do pass `indexedDB` in tests that cannot touch the global factory.
- Don't open two drivers on the same `dbName` with different schemas without a version bump.
- Do call `db.flush()` from inside `transact` when a batch must hit IndexedDB before the callback returns. That flush does not take the connection queue a second time.

## Examples

```ts
import type { DbSchema } from "@yorozu/db"
import { createIdbDriver } from "@yorozu/db-idb"

let schema: DbSchema = {
    name: "app",
    version: 1,
    collections: [{ name: "notes", keyPath: "id" }],
}
let driver = createIdbDriver({ dbName: "app", autoFlush: true })
let db = await driver.open(schema)
await db.close()
```
