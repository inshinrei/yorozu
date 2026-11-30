# @yorozu/db-sqlite

better-sqlite3 `DbDriver` for `@yorozu/db`.

Import the root entry unless a section names another export path. Signatures are the published TypeScript surface. A `=` default on a parameter is the default. Defaults applied in the function body are under Defaults.

## Exports

## `.`

```text
function createSqliteDriver(opts: {
    filename: string
    native?: typeof Database
    log?: Logger
    autoFlush?: boolean | { pendingPuts?: number; idleMs?: number }
}): DbDriver

type SqliteHandle = {
    exec(sql: string): void
    prepare(sql: string): SqliteStatement
    transaction<T>(fn: () => T): T
    close(): void
}

type SqliteStatement = {
    run(params?: readonly unknown[]): void
    all<T = Record<string, unknown>>(params?: readonly unknown[]): T[]
    get<T = Record<string, unknown>>(params?: readonly unknown[]): T | undefined
}

function wrapBetterSqlite3(db: Database.Database): SqliteHandle

```


## Defaults

- `createSqliteDriver` requires `filename`. `native` defaults to the package's `better-sqlite3` import. `autoFlush` uses the same rules as `@yorozu/db-idb`: omitted means off; `true` uses pending 32 and idle 1000ms.
- `wrapBetterSqlite3(db)` adapts an existing `better-sqlite3` `Database` to `SqliteHandle`. The driver calls `exec`, `prepare`, `transaction`, and `close`.

No reduced-motion API.

## Rules

- Do keep `better-sqlite3` native bindings installable. The dependency is required, not optional.
- Do pass `filename: ":memory:"` only when the process should drop the database on close.
- Don't share one `Database` across two drivers.
- Do bump `schema.version` when adding an index. Reopen adds the missing columns and stores the version in `PRAGMA user_version`.

## Examples

```ts
import type { DbSchema } from "@yorozu/db"
import { createSqliteDriver } from "@yorozu/db-sqlite"

let schema: DbSchema = {
    name: "app",
    version: 1,
    collections: [{ name: "notes", keyPath: "id" }],
}
let driver = createSqliteDriver({ filename: ":memory:" })
let db = await driver.open(schema)
await db.close()
```
