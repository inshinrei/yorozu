# @yorozu/virtual-list

Windowed list slice and scroll-edge loading. No DOM renderer.

Import the root entry unless a section names another export path. Signatures are the published TypeScript surface. A `=` default on a parameter is the default. Defaults applied in the function body are under Defaults.

## Exports

## `.`

```text
function areIdArraysEqual<Id extends string | number>(a: Id[] | undefined, b: Id[] | undefined): boolean

function createEdgeDebouncedLoaders(
    onLoadMore: (args: { direction: LoadDirection; noScroll?: boolean }) => void,
    debounceMs: number = DEFAULT_EDGE_DEBOUNCE_MS,
): {
    loadMoreForwards: () => void
    loadMoreBackwards: (noScroll?: boolean) => void
}

function createVirtualList<Id extends string | number>(options: VirtualListOptions<Id>): VirtualList<Id>

const DEFAULT_EDGE_DEBOUNCE_MS: number = 150

const DEFAULT_IDLE_TRIM_MS: number = 150

const DEFAULT_LIST_SLICE: number = 30

const DEFAULT_MAX_MOUNTED_FACTOR: number = 3

const DEFAULT_SENSITIVE_AREA_PX: number = 800

type EdgeScrollState = {
    isScrollTopJustUpdated?: boolean
    lastScrollTop?: number
}

function firstVisibleIndexFromPrefix(prefix: number[], scrollTop: number): number

function getViewportSlice<Id extends string | number>(
    sourceIds: Id[],
    direction: LoadDirection,
    listSlice: number,
    offsetId?: Id,
): ViewportSliceResult<Id>

function handleEdgeScroll(args: {
    scrollTop: number
    viewportHeight: number
    itemHeight: number
    fromOffset: number
    mountedCount: number
    sensitiveArea: number
    state: EdgeScrollState
    loadMoreForwards: () => void
    loadMoreBackwards: (noScroll?: boolean) => void
    mountedTopPx?: number
    mountedBottomPx?: number
}): boolean

function heightPrefix(count: number, heightAt: (i: number) => number): number[]

function isScrollOverscrolled(scrollTop: number, maxScroll: number): boolean

function leadingDebounce<A extends unknown[]>(fn: (...args: A) => void, ms: number): (...args: A) => void

const LIST_SLICE_MAX: number = 48

const LIST_SLICE_MIN: number = 16

const LIST_SLICE_OVERSCAN_ROWS: number = 4

function listSliceForViewport(
    viewportHeight: number,
    itemHeight: number,
    opts?: { min?: number; max?: number; overscanRows?: number },
): number

type LoadDirection = "forwards" | "backwards"

function maybePreloadBackwards(args: {
    itemCount: number
    preloadBackwards: number
    loadMoreBackwards: (noScroll?: boolean) => void
    itemHeight?: number
    viewportHeight?: number
    scrollContainer?: HTMLElement | null
}): boolean

function paintedIndexRange(
    scrollTop: number,
    viewportHeight: number,
    itemHeight: number,
    count: number,
): { start: number; end: number }

function reuseIfEqual<Id extends string | number>(prev: Id[] | undefined, next: Id[]): Id[]

function rowTopFromPrefix(prefix: number[], index: number): number

class ViewportIdSliceController<Id extends string | number> {
    constructor(options?: ViewportIdSliceControllerOptions<Id>)
    get viewportIds(): Id[] | undefined
    get fromOffset(): number
    get isOnTop(): boolean
    setListSlice(n: number): void
    sync(sourceIds: Id[] | undefined, isDisabled: boolean = false): boolean
    getMore(sourceIds: Id[] | undefined, args: { direction: LoadDirection; noScroll?: boolean }): boolean
    reanchorAtIndex(sourceIds: Id[], index: number): boolean
    trimToSlice(sourceIds: Id[], firstVisibleIndex: number): boolean
    resetToTop(sourceIds: Id[]): void
}

type ViewportIdSliceControllerOptions<Id extends string | number> = {
    listSlice?: number
    loadMoreBackwards?: (args: { offsetId?: Id }) => void
}

type ViewportSliceResult<Id extends string | number> = {
    viewportIds: Id[]
    fromOffset: number
    isOnTop: boolean
    areSomeLocal: boolean
    areAllLocal: boolean
}

type VirtualList<Id extends string | number> = {
    viewportIds: () => Id[] | undefined
    fromOffset: () => number
    isOnTop: () => boolean
    totalSize: () => number
    rowTop: (index: number) => number
    rowHeight: (index: number) => number
    slotIndex: (id: Id) => number | undefined
    fromTranslateY: (key: string | number) => number | undefined
    sync: (isDisabled?: boolean) => boolean
    onScroll: (metrics: { scrollTop: number; viewportHeight: number }) => void
    reanchor: (index: number) => void
    scrollToIndex: (index: number) => number
    resetToTop: () => void
    getMore: (direction: LoadDirection, noScroll?: boolean) => boolean
    trimIdle: (firstVisibleIndex: number) => boolean
    setListSlice: (n: number) => void
    destroy: () => void
}

type VirtualListOptions<Id extends string | number> = {
    getItems: () => readonly Id[]
    itemSize: number | ((index: number) => number)
    listSlice?: number
    sensitiveArea?: number
    edgeDebounceMs?: number
    idleTrimMs?: number
    nearEndThreshold?: number
    loadMoreBackwards?: (args: { offsetId?: Id }) => void
    onNearEnd?: () => void
    onVisibleRange?: (range: VirtualListRange) => void
    onPaintedRange?: (range: VirtualListRange) => void
    onChange?: () => void
    getFromTranslateY?: (key: string | number) => number | undefined
    scheduleIdle?: (fn: () => void, timeoutMs: number) => { cancel(): void }
}

type VirtualListRange = {
    start: number
    end: number
}

```


## Defaults

- `createVirtualList` requires `getItems` and `itemSize` (number or `(index) => number`). `listSlice` defaults to `DEFAULT_LIST_SLICE` (30). `sensitiveArea` defaults to `DEFAULT_SENSITIVE_AREA_PX` (800). `edgeDebounceMs` defaults to `DEFAULT_EDGE_DEBOUNCE_MS` (150). `idleTrimMs` defaults to `DEFAULT_IDLE_TRIM_MS` (150). `nearEndThreshold` defaults to 10. `scheduleIdle` defaults to `setTimeout` and returns `{ cancel() }`. Idle trim raises the mounted window above `LIST_SLICE_MAX` when the viewport needs more rows. A jump past the mounted window still calls `onNearEnd`.
- `ViewportIdSliceController` uses `DEFAULT_LIST_SLICE` and `DEFAULT_MAX_MOUNTED_FACTOR` (3) when those options are omitted.
- `getViewportSlice` does not read the document. You pass ids and a direction `"forwards"` | `"backwards"`.

There is no reduced-motion branch.

## Rules

- Do call `onScroll({ scrollTop, viewportHeight })` from the scroller. The list does not attach listeners.
- Do call `sync()` after `getItems()` changes. `sync(true)` is the disabled path.
- Don't read layout from inside `getItems`. `itemSize` must be a pure measurement.

## Examples

```ts
import { createVirtualList } from "@yorozu/virtual-list"

let ids = ["a", "b", "c"]
let list = createVirtualList({
    getItems: () => ids,
    itemSize: 24,
})
list.onScroll({ scrollTop: 0, viewportHeight: 240 })
list.sync()
```
