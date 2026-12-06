# @yorozu/sortable

Pointer and keyboard reorder sessions.

Import the root entry unless a section names another export path. Signatures are the published TypeScript surface. A `=` default on a parameter is the default. Defaults applied in the function body are under Defaults.

## Exports

## `.`

```text
const AUTO_SCROLL_MAX_PX_PER_FRAME: number = 8

const AUTO_SCROLL_ZONE_PX: number = 60

type AxisSnapshot = {
    key: string | number
    start: number
    end: number
    size: number
    mid: number
}

function computeAutoScrollDelta(pointerY: number, rect: ViewportRect, zone: number, maxStep: number): number

function computeAutoScrollDelta1d(pointer: number, range: EdgeRange, zone: number, maxStep: number): number

function computeAutoScrollDeltaX(
    pointerX: number,
    rect: { left: number; right: number },
    zone: number,
    maxStep: number,
): number

function computeInsertIndex(rects: RectSnapshot[], clientY: number): number

function computeInsertIndex1d(snapshots: AxisSnapshot[], pointer: number): number

function computeInsertIndexFlow(rects: readonly FlowRectSnapshot[], pointerX: number, pointerY: number): number

function createReorderMode(): ReorderMode

function createSortableAutoScroll(opts: {
    axis: SortableAxis
    zone: number
    maxStep: number
    getPointer: () => number
    isDragging: () => boolean
    onScrolled: (scrollDelta: number) => void
    onAutoScroll?: (delta: number, viewport: HTMLElement) => void
}): SortableAutoScroll

function createSortableBothAxis<T>(options: SortableBothAxisOptions<T>): SortableBothAxis

function createSortableSession<T>(options: SortableSessionOptions<T>): SortableSession

type EdgeRange = { start: number; end: number }

function estimateAxisSnapshots(args: {
    keys: Array<string | number>
    itemEls: ReadonlyMap<string | number, HTMLElement>
    axis: SortableAxis
    itemSize: number
    originStart: number
}): AxisSnapshot[]

function findScrollParent(el: HTMLElement | null, axis: SortableAxis = "y"): HTMLElement | null

type FlowOffset = { x: number; y: number }

type FlowRectSnapshot = {
    key: string | number
    left: number
    top: number
    right: number
    bottom: number
    width: number
    height: number
    cx: number
    cy: number
}

const HOLD_ACTIVATION: SortableActivation = { delayMs: 200, moveThresholdPx: 10, delayFailPx: 4 }

function moveItem<T>(arr: T[], from: number, to: number): T[]

function paintSortableFlowTransforms(
    session: SortableBothAxis,
    nodes: ReadonlyMap<string | number, HTMLElement>,
    opts?: { reduced?: boolean },
): void

function paintSortableTransforms(
    session: SortableSession,
    nodes: ReadonlyMap<string | number, HTMLElement>,
    opts?: { reduced?: boolean },
): void

const POINTER_ACTIVATION: SortableActivation = { delayMs: 0, moveThresholdPx: 10, delayFailPx: 4 }

function readAxisSnapshot(el: HTMLElement, axis: SortableAxis, key: string | number): AxisSnapshot

type RectSnapshot = {
    key: string | number
    top: number
    bottom: number
    height: number
    mid: number
}

function rectToAxisSnapshot(rect: RectSnapshot): AxisSnapshot

type ReorderMode = {
    get isActive(): boolean
    enter(): void
    exit(): void
    subscribe(listener: () => void): () => void
}

const SORTABLE_FEEL: SortableFeel = {
    liftScale: 1.05,
    siblingMs: 250,
    siblingEase: "cubic-bezier(0.42, 0, 0.58, 1)",
}

type SortableActivation = {
    delayMs: number
    moveThresholdPx: number
    delayFailPx: number
}

type SortableAnnounce =
    | false
    | (SortableAnnounceText & {
          speak?: (text: string) => void
      })

type SortableAutoScroll = {
    begin(viewport: HTMLElement | null): void
    kick(): void
    tick(): boolean
    pending(): boolean
    stop(): void
    get scrollDelta(): number
}

type SortableAxis = "x" | "y"

type SortableBothAxis = {
    get draggingKey(): string | number | null
    get insertIndex(): number | null
    get isActive(): boolean
    get liftScale(): number
    get siblingTransition(): string
    registerItem(node: HTMLElement, key: string | number): SortableItemHandle
    getOffset(key: string | number): FlowOffset
    getOverlayOffset(): FlowOffset
    pointerDown(key: string | number, e: PointerEvent): void
    activate(key: string | number, clientX: number, clientY: number): void
    cancel(): void
    subscribe(listener: () => void): () => void
}

type SortableBothAxisOptions<T> = {
    getItems: () => T[]
    getKey: (item: T, index: number) => string | number
    onReorder?: (items: T[]) => void
    getViewport?: () => HTMLElement | null
    activation?: SortableActivation
    canDragKey?: (key: string | number) => boolean
    onDragEnd?: (reason: "pointerup" | "cancel") => void
    reducedMotion?: () => boolean
    feel?: Partial<SortableFeel>
    handleSelector?: string
    announce?: SortableAnnounce
}

type SortableFeel = {
    liftScale: number
    siblingMs: number
    siblingEase: string
}

type SortableItemHandle = {
    update(key: string | number): void
    destroy(): void
}

type SortableSession = {
    get draggingKey(): string | number | null
    get insertIndex(): number | null
    get isActive(): boolean
    get axis(): SortableAxis
    get liftScale(): number
    get siblingTransition(): string
    subscribe(listener: () => void): () => void
    registerItem(node: HTMLElement, key: string | number): SortableItemHandle
    getOffset(key: string | number): number
    getOverlayOffset(): number
    pointerDown(key: string | number, e: PointerEvent): void
    activate(key: string | number, clientX: number, clientY: number): void
    cancel(): void
    moveBy(key: string | number, delta: number): number | null
}

type SortableSessionOptions<T> = {
    axis: SortableAxis
    getItems: () => T[]
    getKey: (item: T, index: number) => string | number
    onReorder?: (items: T[]) => void
    getViewport?: () => HTMLElement | null
    getItemSize?: () => number
    autoScrollZonePx?: number
    autoScrollMaxPxPerFrame?: number
    activation?: SortableActivation
    canDragKey?: (key: string | number) => boolean
    onDragEnd?: (reason: "pointerup" | "cancel") => void
    onAutoScroll?: (delta: number, viewport: HTMLElement) => void
    reducedMotion?: () => boolean
    feel?: Partial<SortableFeel>
    handleSelector?: string
    announce?: SortableAnnounce
    keyboard?: boolean
    clampToItems?: boolean
}

function toTargetIndex(srcIdx: number, visualIdx: number): number

type ViewportRect = { top: number; bottom: number }

```

## Defaults

- `createSortableSession` requires `axis`, `getItems`, and `getKey`. `activation` defaults to `POINTER_ACTIVATION` (`delayMs` 0, `moveThresholdPx` 10, `delayFailPx` 4). `HOLD_ACTIVATION` is the 200ms hold preset. `autoScrollZonePx` defaults to `AUTO_SCROLL_ZONE_PX`, `autoScrollMaxPxPerFrame` to `AUTO_SCROLL_MAX_PX_PER_FRAME`. `canDragKey` defaults to allowing every key. `feel` overlays `SORTABLE_FEEL` (`liftScale` 1.05, `siblingMs` 250, `siblingEase` `cubic-bezier(0.42, 0, 0.58, 1)`).
- `createSortableBothAxis` uses the same activation, feel, and `reducedMotion` rules, without a single `axis`.
- Space or Enter starts a keyboard grab when the focused node is the registered row. `handleSelector` also allows a matching descendant. Other descendants, including buttons and links, do not grab, and a keydown that is already `defaultPrevented` does not grab.
- `keyboard` and `clampToItems` exist only on `createSortableSession`. `keyboard` defaults to `true`. `false` skips Space, Enter, and arrow grab, and it does not mount the live region, so Space, Enter, and arrows keep their native meaning on the rows. Escape still cancels a pointer drag. `moveBy` is unaffected.
- `clampToItems` defaults to `false`. `true` clamps `getOffset(draggingKey)` and `getOverlayOffset()` to the span of the keys in `getItems()` (measured at drag start; the overlay bound shifts by the auto-scrolled distance).
- `moveBy(key, delta)` moves one key inside `getItems()` order, truncates a fractional `delta`, clamps the target index to the ends, calls `onReorder` with the new array and returns the new index. The array still includes items that `canDragKey` refuses. It returns `null`, without calling `onReorder`, for an unknown key, `canDragKey` false on the moved key, `NaN` or non-finite `delta`, `delta` that truncates to 0, no movement left, a pending pointer activation, or a drag in progress. It is not a gesture: `onDragEnd` does not fire.
- `findScrollParent(el, axis = "y")` walks parents for `overflow` `auto` | `scroll` | `overlay` that actually overflow.

## Reduced motion

Nothing in this package reads `matchMedia`. `reducedMotion` defaults to a missing callback, which is treated as false.

When `reducedMotion()` returns true, `liftScale` is 1 and `siblingTransition` is `"none"`. Otherwise `liftScale` is `feel.liftScale` and `siblingTransition` is `` `${feel.siblingMs}ms ${feel.siblingEase}` ``. Pass `reducedMotion: () => matchMedia("(prefers-reduced-motion: reduce)").matches` to follow the OS.

## Rules

- Do return a new array from `getItems` only when the list changes; the session reads it during drag.
- Do register each row with `registerItem` and call the handle's `destroy` when the row unmounts.
- Don't set CSS `transition` on the dragged items if you also apply `siblingTransition`; the session expects to own that string.

## Examples

```ts
import { createSortableSession } from "@yorozu/sortable"

let items = [{ id: "a" }, { id: "b" }]
let session = createSortableSession({
    axis: "y",
    getItems: () => items,
    getKey: (item) => item.id,
    onReorder: (next) => {
        items = next
    },
    reducedMotion: () => matchMedia("(prefers-reduced-motion: reduce)").matches,
})
void session
```

### both axes

```ts
import { createSortableBothAxis } from "@yorozu/sortable"

let items = [{ id: "a" }]
createSortableBothAxis({
    getItems: () => items,
    getKey: (item) => item.id,
})
```

### move by

```ts
import { createSortableSession } from "@yorozu/sortable"

let pinned = ["a", "b"]
let session = createSortableSession({
    axis: "y",
    getItems: () => pinned,
    getKey: (item) => item,
    keyboard: false,
    clampToItems: true,
    onReorder: (next) => {
        pinned = next
    },
})
session.moveBy("a", 1)
```
