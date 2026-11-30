# @yorozu/log-persist

Persists `@yorozu/log` records through a `@yorozu/db` collection.

Import the root entry unless a section names another export path. Signatures are the published TypeScript surface. A `=` default on a parameter is the default. Defaults applied in the function body are under Defaults.

## Exports

## `.`

```text
const LOG_COLLECTION: "logs" = "logs"

const logPersistSchema: {    readonly name: "yorozu-log-persist";    readonly version: 1;    readonly collections: readonly [{        readonly name: "logs";        readonly keyPath: "id";        readonly indexes: readonly [{            readonly name: "by-time";            readonly keyPath: "timestamp";        }, {            readonly name: "by-subsystem";            readonly keyPath: readonly ["subsystem", "timestamp"];        }, {            readonly name: "by-subsystem-category";            readonly keyPath: readonly ["subsystem", "category", "timestamp"];        }];    }];}

type LogQuery = {
    subsystem?: string
    category?: string
    level?: LogLevel | readonly LogLevel[]
    since?: number
    until?: number
    limit?: number
    direction?: "fwd" | "rev"
}

type LogRow = {
    id: string
    timestamp: number
    subsystem: string
    category: string
    level: string
    msg: string
    arguments: Record<string, unknown>
}

type LogStore = {
    readonly handler: LogHandler
    query: (filter?: LogQuery) => Promise<LogRecord[]>
    rotate: () => Promise<void>
    clear: () => Promise<void>
    flush: () => Promise<void>
}

type LogStoreOpts = {
    maxCount?: number
    maxAgeMs?: number
    rotateEvery?: number
    clock?: { now: () => number }
}

function openLogStore(db: Db, opts?: LogStoreOpts): LogStore

```


## Defaults

- `logPersistSchema` is `{ name: "yorozu-log-persist", version: 1 }` with collection `LOG_COLLECTION` (`"logs"`), `keyPath` `"id"`, indexes `by-time`, `by-subsystem`, `by-subsystem-category`.
- `openLogStore(db, opts?)`: `maxCount` 10000, `maxAgeMs` 7 days, `rotateEvery` 32. `clock.now` defaults to `Date.now`.
- `handler` is a `LogHandler`. Wire it with `configure({ handlers: [store.handler] })`. Rotation runs from the handler every `rotateEvery` records.

No reduced-motion API.

## Rules

- Do open `db` with `logPersistSchema` (or a schema that includes that collection and indexes).
- Do `flush()` before process exit if a driver batches puts.
- Don't query with `category` set and `subsystem` omitted. The range index is subsystem, then category, then time.

## Examples

```ts
import { openMemoryDb } from "@yorozu/db"
import { configure } from "@yorozu/log"
import { logPersistSchema, openLogStore } from "@yorozu/log-persist"

let db = await openMemoryDb(logPersistSchema)
let store = openLogStore(db, { maxCount: 100 })
configure({ handlers: [store.handler] })
```
