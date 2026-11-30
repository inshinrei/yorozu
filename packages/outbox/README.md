# @yorozu/outbox

Durable job queue + claim/lease worker. Persistence is an injected `OutboxStore` (memory or `@yorozu/db` Collection). This package does not open IndexedDB or SQLite.

## Setup

```ts
import { openMemoryDb } from "@yorozu/db"
import type { Logger } from "@yorozu/log"
import {
    OutboxWorker,
    createOutboxStore,
    openMemoryOutbox,
    outboxCollectionDef,
    type Clock,
    type OutboxHandler,
} from "@yorozu/outbox"

let clock: Clock = { now: () => Date.now() }
let log: Logger | undefined

// tests
let store = openMemoryOutbox({ clock })

// prod: host opens a driver and wraps the collection
let db = await openMemoryDb({
    name: "app",
    version: 1,
    collections: [outboxCollectionDef()],
})
store = createOutboxStore({
    collection: db.collection("outbox"),
    db,
    clock,
    log,
})

let handlers: Record<string, OutboxHandler> = {
    "msg/send": {
        process: async (entry) => {
            /* call API; must be idempotent */
        },
        onExhausted: async (entry) => {
            /* surface failed send for manual retry */
        },
    },
    "msg/react": {
        process: async (entry) => {
            /* call API */
        },
        rollback: async (entry) => {
            /* revert optimistic reaction */
        },
    },
}

let worker = new OutboxWorker(store, handlers, {
    log, // optional; silent default
    clock,
    isOnline: () => navigator.onLine,
    isUncountedError: (err) => false,
    isRetryableError: (err) => true,
    onActivity: () => {
        /* push outbox status */
    },
    // prune: false to disable; default 90d / 200 failed
})
worker.start()
```

Worker drains on `start` / `resume` / `wake()` / store `subscribe` (enqueue, retry, release, releaseUncounted, updateAfterFailure) / `subscribeOnline`.

`pollIntervalMs` is a watchdog fuse, default 30s — not a 2s claim loop. After an empty drain, one timeout is armed for `nextDueAt` (backoff and lease reclaim).

`yieldEvery` defaults to 1 (await `requestIdle` with `{ timeout: 1 }` after each handled entry so a long drain yields the event loop even in a background tab). `0` disables.

`OutboxWorker` is a claim/lease class, not a Web Worker, unless the host passes `transport` whose `send` posts to a dedicated worker. Domain `process` / `rollback` / `onExhausted` always run on the page thread. Payloads must already be structured-cloneable. This package does not spawn workers. When `transport` is set: `result = await transport.send(entry)` then `process(entry, { result })`; send and process errors share the existing retry / offline / exhaust path. `transport.send` and `process` must be idempotent — a `process` throw after a successful send retries the pair.

Cross-tab: this package does not open `BroadcastChannel`. Host should `bc.onmessage → worker.wake()` and post on local enqueue. Without that, other-tab enqueue waits up to the watchdog. Lease steal on **this** tab is the due timer (not worse than the old 2s poll). Two IndexedDB connections on the same database name cannot both claim one id. Two tabs share that exclusion when `navigator.locks` exists.

Offline: pass `subscribeOnline` (e.g. `window` `online`) or call `wake()` when connectivity returns; otherwise the watchdog is the fuse.

Logger is optional. Internally: `options.log ?? init("yorozu-outbox", "worker")`. Process messages: `start` / `done` / `retry` / `skip` / `never-happen`; failures via `reportError`.

## Musts

- Collection `claim` is `keysOnly` + one `get` (FIFO by `createdAt` among due keys); payloads are `structuredClone`d on enqueue / get / claim / listFailed.
- Claim/lease is a queue. Host injects `OutboxStore` + `Clock` + logger + handlers.
- Success deletes. Uncounted (`isUncountedError`, checked before retryable) `releaseUncounted` + drain break (does not count toward the cap). Non-retryable or max attempts exhaust. Offline `releaseUncounted` (does not count toward the cap) then skip. Else exponential backoff on `reservedTo`: `min(base * 2^(attempts-1), cap)` minus 0–20% jitter.
- Unknown type: `warning("never-happen")` then delete.
- `onExhausted` → `markFailed` (retain). Else `rollback?` then delete.
- Messenger keeps SyncManager, connectivity pause/resume, `withDurableWrite` / durability, and domain handlers. This package does not own those.
- Tests in this package use `openMemoryOutbox` / `openMemoryDb` only. Do not import `@yorozu/db-idb` or `@yorozu/db-sqlite` here.
