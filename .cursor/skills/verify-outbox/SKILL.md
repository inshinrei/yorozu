---
name: verify-outbox
description: Formally check @yorozu/outbox claim/lease drain. Use when changing OutboxWorker, OutboxStore claim/releaseUncounted/updateAfterFailure, or the parkedDrain / _wakePending wake path.
---

# Verify outbox drain

A parked outbox job must not run a second drain from the park's own store notify, and that park must not count as a retry. A break duplicates a send or tight-loops `claim` while the session is still "online".

## When to run this

A change touches verified code if it edits any of:

- `packages/outbox/src/worker.ts` — `wake`, `_tick`, `_exhaust`, the `finally` re-wake (`online && !parkedDrain`)
- `packages/outbox/src/memory.ts` — `claim`, `releaseUncounted`, `updateAfterFailure`, `delete`, `markFailed`, `subscribe`
- `packages/outbox/src/collection-store.ts` — the same store ops (claim is one `transact`)
- `packages/outbox/src/types.ts` — `OutboxStore` / `OutboxEntry` fields the model uses (`attempts`, `reservedTo`, `failedAt`)

If none of those files change, stop. The check does not cover prune, yieldEvery, transport.send, start/stop/pause, or two workers.

## Property

**Idle-wake bound.** One `wake()` from idle (start, due timer, host `wake()`, `subscribeOnline`) claims each live job at most once before the worker is idle again. An uncounted or offline park (`releaseUncounted` + `parkedDrain`) consumes the subscribe-wake that `releaseUncounted` itself posted, so the `finally` block does not call `wake()` again.

**Attempts.** `releaseUncounted` restores `attempts` (`max(0, attempts - 1)`). Retryable-online backoff and exhaust leave the claim increment in place.

Harm if this fails: a session-liveness error retries in a tight loop, or a send runs twice on one lease.

## Tool

TLA+ / TLC through `/statechart`. The question is order: `wake` during `_tick`, store `subscribe` from `releaseUncounted`, `parkedDrain` in `finally`. TypeScript has no code-level model checker for that. Unit tests cover single traces; TLC enumerates the interleavings in the bound below.

Read every TLC result with `/statechart`. Do not copy that skill's commands into a script here.

## How to run

1. Read this skill and `model/OutboxWorker.tla`.
2. Run `/statechart` on `.cursor/skills/verify-outbox/model/OutboxWorker.tla` with `.cursor/skills/verify-outbox/model/OutboxWorker.cfg` and `.cursor/skills/verify-outbox/model/view.mjs`. Put `--out` in a scratch folder outside the repo.
3. Pass: every invariant holds, no deadlock in the bound, report has no `breaks` states. Fail: a rule is violated. Tell the counterexample as the numbered path `/statechart` prints, in the worker's words (`claim`, `releaseUncounted`, `finally` re-wake).
4. Replay a suspected bug against the real worker with `pnpm exec vitest run packages/outbox/src/worker.unit.ts`. The traces that match this property are:
   - `parks uncounted errors before retryable and does not claim the next row this tick`
   - `does not tight-loop claim while uncounted and still online`
   - `wake after uncounted drain processes the parked row without burning attempts`
   - `does not advance attempts toward the cap on a transient failure while offline`
   - `does not tight-loop claim while offline`
   - `coalesces a wake that arrives while processing`

## Bounds and assumptions

- One worker. Two jobs (`e1` older than `e2`). `maxAttempts = 2`. At most 2 idle wakes and 6 `claim` calls (`CONSTRAINT Bound`).
- The worker is already `start()`ed. Pause/stop are omitted.
- `inFlight` is the claimed id. JavaScript is single-threaded: `_processing = true` runs before the first `await` in `_tick`, so a second `_tick` cannot overlap. The model still forbids two `leased` rows.
- `releaseUncounted` and `updateAfterFailure` notify subscribers (`memory.ts` / `collection-store.ts`). `delete` and `markFailed` do not.
- Backoff delay is one `DueTimer` step, not wall-clock jitter.
- Process outcome is chosen by TLC (success, uncounted/offline park, non-retryable, retry-backoff, retry-exhaust). Offline park is the same `releaseUncounted` + `parkedDrain` + `break` as uncounted (`worker.ts` after `isUncountedError` and after `!isOnline`). The model keeps one park action. The host supplies `isUncountedError` / `isRetryableError` / `isOnline`.

Left out: `transport.send`, `yieldEvery`, prune, unknown handler types, `retry()` of a failed row, two tabs / two workers, lease steal after a crash that skips `finally`.

## Real bug vs modeling error

A real bug: every step of the `/statechart` path is a call you can point to in `worker.ts` or the store, and a unit test or a patched worker reproduces it.

A modeling error: a step cannot happen in the code (for example two overlapping `_tick` bodies, or `markFailed` notifying). Fix the model. Do not weaken `ClaimsBoundedByUserWakes` or `AttemptsMatchCountedFails` to make TLC pass.

## Update after an intended change

Change the TLA+ so each action still matches one indivisible step in the new code. Point the comments at the new lines. Run `/statechart` again. Move **Sync commit** below only after that run matches the new code. If the promise itself changed, quote the test or commit that says so, then change the invariant, and keep a broken variant that fails TLC.

To see the check fail: in `EndTickRewake`, drop `~parkedDrain`. `/statechart` reports `ClaimsBoundedByUserWakes`. Shortest path: start drain → claim e1 → e1 succeeds → claim e2 → uncounted parks e2 → drain restarts from the park's own notify → claim e2 again. Put `~parkedDrain` back. The same break in `worker.ts` is deleting `parkedDrain = true` in the uncounted or offline branch; `does not tight-loop claim while uncounted and still online` then hangs in a re-wake loop.

## Coverage

| Model action | Code |
|---|---|
| `BeginTick` | `wake()` when `!_processing` → `_runTick` → `_tick` sets `_processing` |
| `WakeWhileBusy` | `wake()` when `_processing` sets `_wakePending` |
| `Claim` | `store.claim` (`memory.ts` `pickClaimable` / `collection-store.ts` `BY_CLAIM`) |
| `ProcessSucceeds` | `h.process` then `store.delete` |
| `ProcessUncounted` | `isUncountedError` or `!isOnline()` → `releaseUncounted` + `parkedDrain` + `break` |
| `ProcessNonRetryable` | `!isRetryableError` → `_exhaust` |
| `ProcessRetryExhaust` | `attempts >= maxAttempts` → `_exhaust` |
| `ProcessRetryBackoff` | `updateAfterFailure` with backoff `reservedTo` |
| `DueTimer` | `_armDueTimer` then `wake()` |
| `EndTickIdle` | `finally`: `_processing = false`; no re-wake |
| `EndTickRewake` | `finally`: `_wakePending && online && !parkedDrain` → `wake()` |

**Sync commit:** `2b2fd7624c9a734e4a4fd105571099b1498c7d58`

Move this hash only after you have rerun `/statechart` and confirmed the model still describes those files at the new commit.

After a change that skipped this skill, run `/maintain-formal-verification-skill`.
