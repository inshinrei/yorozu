# @yorozu/toast

Toast session plus an optional DOM root.

CSS: `import "@yorozu/toast/default.css"` (it imports `./tokens.css`). `@yorozu/toast/tokens.css` is the variables only.

Import the root entry unless a section names another export path. Signatures are the published TypeScript surface. A `=` default on a parameter is the default. Defaults applied in the function body are under Defaults.

## Exports

## `.`

```text
function attachToastRoot<T extends ToastContent>(
    session: ToastSession<T>,
    root: HTMLElement,
    opts?: AttachToastRootOpts,
): () => void

type AttachToastRootOpts = {
    level?: () => AnimationLevel
    prefersReducedMotion?: () => boolean
    closeButton?: boolean | ((record: ToastRecord<ToastContent>) => boolean)
}

function bindToastItem<T>(
    el: HTMLElement,
    session: ToastSession<T>,
    id: string,
    opts?: { closeSelector?: string },
): () => void

function createOptimisticStore<M, P = unknown>(opts: {
    snapshot: () => M
    diff: (before: M, after: M) => P
    applyPatch: (p: P) => void
    describe?: (kind: string, p: P) => string
    generateId?: () => string
    now?: () => number
    targets?: (p: P) => Record<string, string[]>
}): OptimisticStore<P>

function createToastSession<T = ToastContent>(opts?: ToastSessionOpts): ToastSession<T>

type FailedEntry<P = unknown> = {
    id: string
    kind: string
    what: string
    patch: P
    targets: Record<string, string[]>
    attempts: number
    state: "failed" | "retrying"
    at: number
    error?: unknown
}

type OptimisticChange =
    | "failed"
    | "retrying"
    | "synced"
    | "failed-again"
    | "discarded"
    | "discard-blocked"
    | "rolled-back"

type OptimisticRunOpts = {
    onFail?: "keep" | "rollback"
}

type OptimisticStore<P = unknown> = {
    run<T>(
        kind: string,
        apply: () => T,
        send: () => Promise<unknown>,
        opts?: OptimisticRunOpts,
    ): {
        result: T
        sent: Promise<FailedEntry<P> | null>
        cancel(): void
    }
    readonly failed: readonly FailedEntry<P>[]
    retry(e: FailedEntry<P>): Promise<boolean>
    retryAll(): Promise<boolean[]>
    discard(e: FailedEntry<P>): boolean
    isUnsynced(type: string, id: string): boolean
    onChange(fn: (what: OptimisticChange, e: FailedEntry<P>) => void): () => void
}

const TOAST_DURATION_MS: number = 5000

const TOAST_ENTER_MS: number = 150

const TOAST_EXIT_MS: number = 200

const TOAST_PLACEMENT_DEFAULT: ToastPlacement = "bottom-left"

const TOAST_RESUME_MIN_MS: number = 50

const TOAST_SCALE: number = 0.85

const TOAST_STACK_MAX_BEHIND: number = STACK_LAYER_MAX_BEHIND

type ToastAction = {
    label: string
    run: () => void | Promise<unknown>
    dismiss?: boolean
}

type ToastAnchor = {
    rect: DOMRect | (() => DOMRect | null)
    side?: "above" | "below"
    offset?: number
    margin?: number
}

type ToastBody = {
    state?: ToastState
    text: string
    actions?: ToastAction[]
    icon?: string
}

type ToastContent = string | ToastMount | ToastBody

type ToastMount = (container: HTMLElement) => void | (() => void)

type ToastPlacement = "top-left" | "top-center" | "top-right" | "bottom-left" | "bottom-center" | "bottom-right"

type ToastRecord<T = ToastContent> = {
    id: string
    content: T
    duration: number
    permanent: boolean
    exiting: boolean
    width?: number
    height?: number
    progress: boolean
    anchor?: ToastAnchor
}

type ToastSession<T = ToastContent> = {
    show: (content: T, durationOrOpts?: number | ToastShowOpts) => string
    update: (id: string, patch: ToastUpdateOpts<T>, extras?: ToastUpdateExtras) => void
    remaining: (id: string) => number
    dismiss: (id: string) => void
    pause: (id: string) => void
    resume: (id: string) => void
    subscribe: (listener: () => void) => () => void
    toasts: () => readonly ToastRecord<T>[]
    placement: () => ToastPlacement
    destroy: () => void
}

type ToastSessionOpts = {
    generateId?: () => string
    duration?: number
    exitMs?: number
    placement?: ToastPlacement
}

type ToastShowOpts = {
    duration?: number
    permanent?: boolean
    width?: number
    height?: number
    progress?: boolean
    anchor?: ToastAnchor
    id?: string
}

type ToastState = "success" | "error" | "info"

type ToastUpdateExtras = {
    duration?: number
    anchor?: ToastAnchor | null
}

type ToastUpdateOpts<T = ToastContent> = {
    content?: T
    duration?: number
    permanent?: boolean
    width?: number
    height?: number
    progress?: boolean
    anchor?: ToastAnchor | null
}

function track<T, P = unknown>(session: ToastSession<ToastContent>, opts: TrackOpts<T, P>): T

type TrackOpts<T, P = unknown> = {
    kind: string
    apply: () => T
    send?: () => Promise<unknown>
    store?: OptimisticStore<P>
    success?: ToastContent
    undo?: () => void
    rollback?: () => void
    what?: string
    onFail?: "keep" | "rollback"
    error?: string | ((err: unknown, what: string) => string)
    errorDuration?: number
    anchor?: ToastAnchor
}

```


## Defaults

- `createToastSession`: `duration` `TOAST_DURATION_MS` (5000), `exitMs` `TOAST_EXIT_MS` (200), `placement` `TOAST_PLACEMENT_DEFAULT` (`"bottom-left"`). `generateId` uses `crypto.randomUUID` when present, otherwise `toast-N`.
- `show(content, durationOrOpts)`: a number sets duration. `permanent: true` forces duration 0. `progress` defaults false. Omitted duration uses the session default.
- `attachToastRoot`: `level`, when passed, wins over `prefersReducedMotion`. When `prefersReducedMotion` is passed, `true` is `"med"` and `false` is `"high"`. When both are omitted, level is `defaultLevel()` from `@yorozu/animations`, which reads `setLevelSource` first. `"low"` motion duration is 0. `"med"` uses 150. `"high"` uses `TOAST_ENTER_MS` (150) for enter and the stack/exit fallbacks (`TOAST_EXIT_MS`, `STACK_LAYER_MS`).
- `:focus-visible` on `[data-yorozu-toast-action]` and `[data-yorozu-toast-close]` uses `--yorozu-toast-action-focus-bg` (default `rgba(0, 0, 0, 0.08)`, or `rgba(255, 255, 255, 0.12)` in dark) and `--yorozu-toast-action-focus-color` (default `initial`). `initial` makes the `var()` fallback apply: the action keeps `inherit`, the close button keeps `--yorozu-toast-close-color`. `--yorozu-toast-action-focus-outline` defaults to `none`. Set it to opt into a ring. Default styles draw no focus outline. Focus shows as that fill and does not transition. `--yorozu-toast-action-decoration` defaults to `underline`. `forced-colors: active` keeps `outline: 2px solid CanvasText` on those buttons.
- `TOAST_SCALE` is 0.85. `TOAST_STACK_MAX_BEHIND` follows `@yorozu/animations` `STACK_LAYER_MAX_BEHIND`. `TOAST_RESUME_MIN_MS` is 50.
- `createOptimisticStore` has no timers of its own. `generateId` and `now` are optional.

## Reduced motion

`attachToastRoot` is what reads motion. With no `level` and no `prefersReducedMotion`, level is `defaultLevel()`. That reads `setLevelSource` first. A null source, a null return, or any other non-level return follows the OS: `prefers-reduced-motion: reduce` selects `"med"` (150ms opacity, no scale). The session object does not animate. Skipping `attachToastRoot` means no motion. Passing `prefersReducedMotion: () => true` forces `"med"` even when the OS query does not match. Passing `prefersReducedMotion: () => false` forces `"high"` even when the OS query matches. `level` wins when both are set. `"low"` happens when `level` or the level source returns `"low"`.

## Rules

- Do keep `show` ids if you will `update`, `pause`, or `dismiss`.
- Do call the function returned by `attachToastRoot` to unmount the root.
- Don't put untrusted HTML through the string content path. String content is text. Use `ToastMount` to build DOM yourself.

## Examples

```ts
import { attachToastRoot, createToastSession } from "@yorozu/toast"

let session = createToastSession()
let root = document.createElement("div")
let stop = attachToastRoot(session, root)
session.show("Saved")
stop()
```

### optimistic

```ts
import { createOptimisticStore } from "@yorozu/toast"

let model = { n: 0 }
let store = createOptimisticStore({
    snapshot: () => model,
    diff: (before, after) => after.n - before.n,
    applyPatch: (delta) => {
        model = { n: model.n + delta }
    },
})
void store
```
