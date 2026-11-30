# @yorozu/outbox

Durable job outbox: memory or `@yorozu/db` collection, plus a drain worker.

Import the root entry unless a section names another export path. Signatures are the published TypeScript surface. A `=` default on a parameter is the default. Defaults applied in the function body are under Defaults.

## Exports

## `.`

```text
type Clock = { now(): number }

function createOutboxStore(opts: {
    collection: Collection<OutboxEntry & Record<string, unknown>>
    db: Db
    clock?: Clock
    log?: Logger
}): OutboxStore

function openMemoryOutbox(opts?: { clock?: Clock }): OutboxStore

const OUTBOX_MAX_FAILED: number = 200

const OUTBOX_MAX_FAILED_AGE_MS: number = 90 * 24 * 60 * 60 * 1000

function outboxCollectionDef(name: string = "outbox"): CollectionDef

type OutboxEntry = {
    id: string
    createdAt: number
    reservedTo: number
    type: string
    payload: unknown
    rollbackType?: string
    rollbackPayload?: unknown
    attempts: number
    lastError?: string
    failedAt?: number
}

type OutboxHandler = {
    process: (entry: OutboxEntry, ctx?: OutboxProcessContext) => Promise<void>
    /**
     * Revert an optimistic mutation that can no longer succeed (e.g. restore a reaction).
     * Runs at exhaustion only when no `onExhausted` is defined; the entry is then deleted.
     */
    rollback?: (entry: OutboxEntry) => Promise<void>
    /**
     * Called when the entry reaches a terminal failure. When defined, the worker marks the
     * entry `failed` (retained, not deleted) instead of rolling back+deleting, so the action
     * stays visible and can be manually retried/discarded.
     */
    onExhausted?: (entry: OutboxEntry) => Promise<void>
}

type OutboxProcessContext = {
    result?: unknown
}

interface OutboxStore {
    enqueue(params: {
        type: string
        payload: unknown
        rollbackType?: string
        rollbackPayload?: unknown
    }): Promise<string>
    get(id: string): Promise<OutboxEntry | null>
    claim(leaseDurationMs: number): Promise<OutboxEntry | null>
    delete(id: string): Promise<void>
    release(id: string): Promise<void>
    updateAfterFailure(id: string, error: string, nextReservedTo?: number): Promise<void>
    markFailed(id: string, error?: string): Promise<void>
    listFailed(): Promise<OutboxEntry[]>
    retry(id: string): Promise<void>
    releaseUncounted(id: string, error?: string, nextReservedTo?: number): Promise<void>
    deleteAll(): Promise<void>
    count(): Promise<number>
    subscribe(listener: () => void): () => void
    nextDueAt(): Promise<number | null>
}

type OutboxTransport = {
    send(entry: OutboxEntry): Promise<unknown>
}

class OutboxWorker {
    constructor(
            protected readonly store: OutboxStore,
            protected readonly handlers: Record<string, OutboxHandler>,
            protected readonly options: OutboxWorkerOptions = {},
        )
    wake(): void
    start(): void
    stop(): void
    pause(): void
    resume(): void
}

type OutboxWorkerOptions = {
    pollIntervalMs?: number
    leaseDurationMs?: number
    maxAttempts?: number
    /** Base delay for exponential retry backoff, in ms. Default 1000. */
    retryBaseMs?: number
    /** Cap for exponential retry backoff, in ms. Default 30_000. */
    retryCapMs?: number
    /**
     * Reports whether the network is currently up. Transient failures observed while offline do
     * not advance the terminal attempt cap (they're not real failures). Defaults to always-online.
     */
    isOnline?: () => boolean
    /** Host-level online signal (e.g. `window` `online`). If omitted, offline→online waits for `wake()` or the watchdog. */
    subscribeOnline?: (onOnline: () => void) => () => void
    /**
     * Park-and-break without burning the retry cap. Checked **before** `isRetryableError`.
     * True → `releaseUncounted` + drain break, same as offline. Defaults to never-uncounted.
     */
    isUncountedError?: (err: unknown) => boolean
    /**
     * Classifies an error as retryable (transient: network/5xx/429 → keep retrying) vs.
     * non-retryable (terminal: 4xx → fail now). Defaults to treating every error as retryable.
     */
    isRetryableError?: (err: unknown) => boolean
    log?: Logger
    clock?: Clock
    /**
     * Invoked after a tick that claimed at least one entry (success, retry, or exhaust).
     */
    onActivity?: () => void
    /** Failed-entry hygiene. Default 90d / 200. `false` disables. */
    prune?: { maxAgeMs: number; maxCount: number } | false
    /**
     * Yield to idle every N handled entries. Default 1. `<= 0` disables. Non-finite is treated as 1.
     */
    yieldEvery?: number
    /**
     * Optional send before `process`. When set: `result = await transport.send(entry)` then
     * `process(entry, { result })`. Send and process errors share the retry/offline/exhaust path.
     * This package does not spawn a Web Worker; the host may post inside `send`.
     */
    transport?: OutboxTransport
}

async function pruneOutboxFailed(store: OutboxStore, log: Logger, opts?: PruneOutboxFailedOpts): Promise<void>

type PruneOutboxFailedOpts = {
    maxAgeMs?: number
    maxCount?: number
    clock?: Clock
}

```


## Defaults

- `outboxCollectionDef(name = "outbox")` is the `CollectionDef` to put on a `DbSchema`.
- `openMemoryOutbox({ clock })` stores entries in memory. `clock` defaults to `Date.now`.
- `createOutboxStore` requires `collection` and `db`. `log` defaults to `init("yorozu-outbox", "store")` when omitted. `clock` defaults to `Date.now`.
- `OutboxWorker` options: `pollIntervalMs` 30000, `leaseDurationMs` 30000, `maxAttempts` 5, `retryBaseMs` 1000, `retryCapMs` 30000, `yieldEvery` 1 (non-finite becomes 1, `<= 0` disables idle yield). `isOnline` defaults to true. `isRetryableError` defaults to true. `isUncountedError` defaults to false. `prune` omitted uses `OUTBOX_MAX_FAILED_AGE_MS` (90 days) and `OUTBOX_MAX_FAILED` (200). `prune: false` skips pruning. `log` defaults to `init("yorozu-outbox", "worker")`.
- `subscribeOnline` omitted means offline→online waits for `wake()` or the poll. `transport` omitted means `process(entry)` with no `ctx.result`.

No reduced-motion API.

## Rules

- Do `start()` the worker. Constructing it does not drain.
- Two IndexedDB connections on the same database name cannot both claim one id. Two tabs share that exclusion when `navigator.locks` exists.
- Do define `onExhausted` when a failed job must stay for a manual retry. Without it, exhaustion runs `rollback` (if any) and deletes the entry.
- Don't prune by calling `deleteAll` for hygiene. `pruneOutboxFailed` deletes only `failed` rows.

## Examples

```ts
import { openMemoryOutbox, OutboxWorker } from "@yorozu/outbox"

let store = openMemoryOutbox()
let worker = new OutboxWorker(store, {
    send: {
        process: async () => {},
    },
})
worker.start()
await store.enqueue({ type: "send", payload: { id: "1" } })
```
