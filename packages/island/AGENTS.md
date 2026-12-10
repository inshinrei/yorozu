# @yorozu/island

Anchored expanding island: placement, session, and focus.

CSS: `import "@yorozu/island/default.css"` (it imports `./tokens.css`). `@yorozu/island/tokens.css` is the variables only.

Import the root entry unless a section names another export path. Signatures are the published TypeScript surface. A `=` default on a parameter is the default. Defaults applied in the function body are under Defaults.

## Exports

## `.`

```text
const ACTION_ISLAND_BOTTOM_DOCK_PX: number = 16

const ACTION_ISLAND_CURSOR_INSET_PX: number = 20

const ACTION_ISLAND_CURSOR_OFFSET_PX: number = 8

const ACTION_ISLAND_MARGIN_PX: number = 12

const ACTION_ISLAND_MAX_HEIGHT_PX: number = 600

const ACTION_ISLAND_MIN_HEIGHT_PX: number = 280

type ActionIsland = {
    readonly mode: ActionIslandMode
    readonly phase: IslandPhase
    relayout(): void
    close(reason?: ActionIslandCloseReason, opts?: { force?: boolean }): Playback
    reopen(): Playback
    destroy(): void
}

type ActionIslandCloseReason = "escape" | "outside" | "button" | "history" | "submit" | "api"

type ActionIslandConfig = {
    el: HTMLElement
    point: { x: number; y: number }
    source?: DOMRect | (() => DOMRect | null)
    invoker?: HTMLElement | null
    width: number
    height: () => number
    minHeight?: number
    level?: () => AnimationLevel
    isDirty?: () => boolean
    onDiscardPrompt?: () => void
    catcher?: boolean
    history?: boolean
    initialFocus?: () => HTMLElement | null
    label?: string
    labelledBy?: string
    onClose?: (reason: ActionIslandCloseReason) => void
}

type ActionIslandMode = "below" | "docked"

function computeIslandWidth(opts: {
    anchor: DOMRect
    maxWidth: number
    viewportWidth: number
    marginPx?: number
}): number

function createActionIsland(config: ActionIslandConfig): ActionIsland

function createIsland(config: IslandConfig): Island

function fitRow(input: FitRowInput): FitRowResult

type FitRowInput = {
    widths: readonly number[]
    available: number
    gap?: number
    overflow: number | ((hidden: number) => number)
    minVisible?: number
}

type FitRowResult = {
    visible: number
    hidden: number
    used: number
}

function growFromRect(el: HTMLElement, opts: GrowFromRectOpts): Playback

type GrowFromRectOpts = {
    from: DOMRect
    radiusFrom?: number
    radiusTo: number
    stagger?: HTMLElement[]
    level?: () => AnimationLevel
    durationMs?: number
    easing?: string
    reducedMs?: number
}

type Island = {
    readonly phase: IslandPhase
    open(options?: { focus?: boolean }): Playback
    close(reason?: IslandCloseReason): Playback
    toggle(): Playback
    relayout(): void
    destroy(): void
}

const ISLAND_CLOSE_MS: number = 270

const ISLAND_HISTORY_STATE: { yorozuIsland: 1 } = { yorozuIsland: 1 }

const ISLAND_OPEN_MS: number = 360

const ISLAND_REDUCED_MS: number = 150

const ISLAND_REST_PX: number = 40

type IslandCloseReason = "escape" | "backdrop" | "outside" | "button" | "history" | "select" | "api"

type IslandConfig = {
    root: HTMLElement
    trigger: HTMLElement
    shell: HTMLElement
    input: HTMLInputElement
    panel?: HTMLElement
    backdrop?: HTMLElement
    backdropPassive?: boolean
    content?: () => HTMLElement[]
    panelContent?: () => HTMLElement[]
    getTargetWidth?: () => number
    level?: () => AnimationLevel
    shortcut?: { key: string; meta?: boolean; ctrl?: boolean } | false
    escape?: "clear-then-close" | "close"
    closeOnOutside?: boolean
    history?: boolean | Record<string, unknown>
    restoreFocus?: boolean
    inertTarget?: HTMLElement
    timing?: Partial<IslandTiming>
    springs?: { open?: SpringEasing; panel?: SpringEasing; close?: SpringEasing }
    lock?: HeavyAnimationLock
    label?: string
    labelledBy?: string
    onPhaseChange?: (phase: IslandPhase, prev: IslandPhase) => void
    onClose?: (reason: IslandCloseReason) => void
}

type IslandEvent = "open" | "close" | "settled" | "destroy"

type IslandPhase = "closed" | "opening" | "open" | "closing"

type IslandTiming = AnchoredExpandTiming

function moveIslandActive(listbox: HTMLElement, input: HTMLInputElement, direction: 1 | -1): HTMLElement | null

function nextIslandPhase(phase: IslandPhase, event: IslandEvent): IslandPhase

function placeActionIsland(input: PlaceActionIslandInput): PlaceActionIslandResult

type PlaceActionIslandInput = {
    point: { x: number; y: number }
    width: number
    height: number
    viewportWidth: number
    viewportHeight: number
    cursorOffset?: number
    cursorInset?: number
    margin?: number
    bottomDock?: number
    minHeight?: number
    maxHeight?: number
    prevMode?: ActionIslandMode | null
}

type PlaceActionIslandResult = {
    left: number
    top: number | null
    bottom: number | null
    width: number
    mode: ActionIslandMode
    height: number
}

function shrinkToRect(el: HTMLElement, opts: ShrinkToRectOpts): Playback

type ShrinkToRectOpts = {
    to: DOMRect
    radiusFrom?: number
    radiusTo?: number
    stagger?: HTMLElement[]
    level?: () => AnimationLevel
    durationMs?: number
    easing?: string
    reducedMs?: number
}

function trapTab(root: HTMLElement, event: KeyboardEvent): void

```

## Defaults

- `createIsland`: `escape` `"clear-then-close"`, `closeOnOutside` true, `restoreFocus` true, `history` true, `shortcut` `{ key: "k", meta: true, ctrl: true }`. Pass `shortcut: false` to disable. `level` defaults to `defaultLevel` from `@yorozu/animations`. `getTargetWidth` defaults to `computeIslandWidth` with `maxWidth` 560 and the trigger rect. Sets `role="dialog"` and `aria-modal="true"` when `root` has no role. Back drops the history layer before close. `open()` after that, including while the island is still closing, pushes a new entry. `destroy()` releases that entry.
- `label` sets `aria-label` when `root` has no `aria-labelledby`. `labelledBy` sets `aria-labelledby` and removes `aria-label`. Omit both to leave a host name, or to leave the dialog unnamed.
- `createActionIsland`: `level` defaults to `defaultLevel` from `@yorozu/animations`. `history` defaults on. Dock shift uses `ISLAND_OPEN_MS` only when `canAnimateFull` is true.
- `growFromRect` / `shrinkToRect`: `level` defaults to `defaultLevel`. `durationMs` defaults to 360 (grow) and 240 (shrink); the spring is re-solved for a custom value. `easing` replaces the spring. `reducedMs` (default 150) is the fade at `"med"`. On shrink the 30 ms shape delay, the 190 ms fade delay and the 90 ms fades scale with `durationMs / 240`.
- `ISLAND_OPEN_MS` 360, `ISLAND_CLOSE_MS` 270, `ISLAND_REDUCED_MS` 150, `ISLAND_REST_PX` 40. `ISLAND_HISTORY_STATE` is `{ yorozuIsland: 1 }`.
- `placeActionIsland` uses the exported `ACTION_ISLAND_*` pixel constants when the matching input field is omitted.
- `fitRow`: `gap` 0, `minVisible` 0. When every item fits, `hidden` is 0 and there is no overflow tile.

## Reduced motion

Omitting `level` uses `defaultLevel`. That reads `setLevelSource` first. With no source, a null return, or any other non-level return, `prefers-reduced-motion: reduce` makes the level `"med"`, not `"low"`. A passed `level` replaces that.

- `"low"`: `createAnchoredExpand` (used by `createIsland`) snaps geometry and opacity. `growFromRect` / `shrinkToRect` snap.
- `"med"`: island expand snaps geometry and fades opacity over `timing.reducedMs` (150, linear). Grow/shrink fade opacity for `ISLAND_REDUCED_MS` (150, linear) and skip the spring. Action-island dock translation snaps (`canAnimateFull` is false).
- `"high"`: full springs and the open timing.

## Rules

- Do mount `default.css` once. The session does not inject styles.
- Do call `destroy()` to drop history, listeners, and the expand controller.
- Don't open a second playback without using the returned `Playback`. `open` / `close` return the in-flight playback when already in that phase.

## Examples

### island

```ts
import { createIsland } from "@yorozu/island"

let root = document.createElement("div")
let trigger = document.createElement("button")
let shell = document.createElement("div")
let input = document.createElement("input")
let island = createIsland({ root, trigger, shell, input })
island.open()
```

### action island

```ts
import { createActionIsland, placeActionIsland } from "@yorozu/island"

let placed = placeActionIsland({
    point: { x: 20, y: 20 },
    width: 280,
    height: 120,
    viewportWidth: 800,
    viewportHeight: 600,
})
let el = document.createElement("div")
let island = createActionIsland({
    el,
    point: { x: placed.left, y: 20 },
    width: placed.width,
    height: () => 120,
})
void island.phase
```

### grow

```ts
import { growFromRect, shrinkToRect } from "@yorozu/island"

let el = document.createElement("div")
let from = new DOMRect(0, 0, 40, 40)
growFromRect(el, { from, radiusTo: 12 })
shrinkToRect(el, { to: from })
```

### fit row

```ts
import { fitRow } from "@yorozu/island"

fitRow({ widths: [64, 64, 176, 64], available: 360, gap: 6, overflow: 64 })
```
