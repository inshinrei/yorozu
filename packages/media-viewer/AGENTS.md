# @yorozu/media-viewer

Media gallery session, swipe, zoom, and an optional DOM attach.

CSS: `import "@yorozu/media-viewer/default.css"` (it imports `./tokens.css`). `@yorozu/media-viewer/tokens.css` is the variables only.

Import the root entry unless a section names another export path. Signatures are the published TypeScript surface. A `=` default on a parameter is the default. Defaults applied in the function body are under Defaults.

## Exports

## `.`

```text
function applyCanvasImageSource(
    parent: HTMLElement,
    source: CanvasImageSource,
    opts: { peek?: boolean; stage?: boolean; alt?: string },
): HTMLElement

function attachMediaViewer(
    viewer: MediaViewerAttach,
    root: HTMLElement,
    opts?: AttachMediaViewerOpts,
): () => void

type AttachMediaViewerOpts = {
    getGhostHost?: () => HTMLElement | null
    getHistoryClipRoot?: () => HTMLElement | null
    ariaLabel?: string
    nativeVideoControls?: boolean
    onPaneState?: (event: MediaPaneStateEvent) => void
}

function albumRatiosFromSizes(
    items: ReadonlyArray<{ width?: number | null; height?: number | null }>,
): number[]

type AlbumCell = {
    dimensions: AlbumMediaDimensions
    sides: number
}

type AlbumLayout = {
    layout: AlbumCell[]
    containerStyle: { width: number; height: number }
}

type AlbumMediaDimensions = {
    width: number
    height: number
    x: number
    y: number
}

const AlbumRectPart: { None: 0; Top: 1; Right: 2; Bottom: 4; Left: 8 } = {
    None: 0,
    Top: 1,
    Right: 2,
    Bottom: 4,
    Left: 8,
}

type AlbumRectPartValue = (typeof AlbumRectPart)[keyof typeof AlbumRectPart]

function bindMediaViewerKeys(handlers: MediaViewerKeyHandlers, target?: EventTarget): () => void

function calculateAlbumLayoutByRatios(ratios: number[], opts?: CalculateAlbumLayoutOpts): AlbumLayout

type CalculateAlbumLayoutOpts = {
    maxWidth?: number
    maxHeight?: number
    minWidth?: number
    spacing?: number
    columns?: boolean
}

function calculateSingleMediaBox(media: { width: number; height: number }, opts: SingleMediaBoxOpts): SingleMediaBox

const DEFAULT_MEDIA_MIN_VISIBLE: number = 0.9

function fitMediaInCell(
    cellWidth: number,
    cellHeight: number,
    mediaWidth: number,
    mediaHeight: number,
    opts?: FitMediaInCellOpts,
): MediaCellFit

type FitMediaInCellOpts = {
    minVisible?: number
    maxUpscale?: number
}

type MediaCellFill = "x" | "y" | "both" | null

type MediaCellFit = {
    mode: MediaCellFitMode
    visible: number
    fill: MediaCellFill
    inner: { x: number; y: number; width: number; height: number }
}

type MediaCellFitMode = "cover" | "contain"

type SingleMediaBox = {
    width: number
    height: number
    by: "media" | "caption" | "min"
    fit: MediaCellFit
}

type SingleMediaBoxOpts = {
    maxWidth: number
    maxHeight: number
    minWidth?: number
    minHeight?: number
    captionWidth?: number
    maxUpscale?: number
    minVisible?: number
}

function canZoomIn(scale: number, maxScale: number, epsilon: number = 0.001): boolean

function canZoomOut(scale: number, minScale: number = MEDIA_MIN_SCALE, epsilon: number = 0.001): boolean

function captureOriginFromDom(
    id: string,
    opts?: {
        naturalWidth?: number
        naturalHeight?: number
        objectFit?: "cover" | "contain"
        root?: ParentNode
        attr?: string
    },
): MediaViewerOrigin | null

function clampSwipeOffsetX(offsetX: number, viewportWidth: number): number

function clampSwipeOffsetY(offsetY: number, viewportHeight: number): number

function commitSwipe(args: CommitSwipeArgs): MediaSwipeCommit

type CommitSwipeArgs = {
    axis: MediaSwipeAxis
    offsetX: number
    offsetY: number
    canOlder: boolean
    canNewer: boolean
    xThreshold?: number
    yThreshold?: number
    lastDeltaX?: number
}

function computeStageFitRectFromElement(
    stageEl: HTMLElement,
    natural: { width: number; height: number },
): { top: number; left: number; width: number; height: number } | null

function createMediaDecodePort(opts?: { budget?: Partial<MediaDecodeBudget> }): MediaDecodePort

function createMediaViewer(opts?: MediaViewerSessionOpts): MediaViewerAttach

const DEFAULT_ALBUM_MAX_WIDTH: number = 450

const DEFAULT_ALBUM_SPACING: number = 2

const DEFAULT_DECODE_BUDGET_ACTIVE: number = 1

const DEFAULT_DECODE_BUDGET_PEEK: number = 2

const DEFAULT_DECODE_BUDGET_THUMB: number = 4

const DEFAULT_FILMSTRIP_CURRENT_GAP_PX: number = 8

const DEFAULT_FILMSTRIP_CURRENT_ITEM_SIZE_PX: number = 160

const DEFAULT_FILMSTRIP_GAP_PX: number = 2

const DEFAULT_FILMSTRIP_ITEM_SIZE_PX: number = 44

const DEFAULT_FILMSTRIP_OVERSCAN: number = 4

const DEFAULT_MEDIA_INSETS: { top: number; right: number; bottom: number; left: number } = {
    top: 52,
    right: 12,
    bottom: 52,
    left: 12,
}

function filmstripItemSizes(opts?: {
    neighbor?: number
    current?: number
    gap?: number
    currentGap?: number
}): FilmstripItemSizes

type FilmstripItemSizes = {
    neighbor: number
    current: number
}

function fitContain(natural: Size, box: Size): Size | null

function formatZoomPercent(scale: number): string

function horizontalSlideStepPx(viewportWidth: number): number

function lastDeltaAgrees(offset: number, lastDelta: number): boolean

function legalizeZoomState(
    state: MediaZoomState,
    origin: MediaPoint | null | undefined,
    layoutW: number,
    layoutH: number,
    viewportW: number,
    viewportH: number,
    minScale: number = MEDIA_MIN_SCALE,
    maxScale: number = MEDIA_MAX_ZOOM_FACTOR,
): MediaZoomState

function lerpZoomState(from: MediaZoomState, to: MediaZoomState, t: number): MediaZoomState

function maxScaleFromNatural(
    _layoutWidth: number,
    _naturalWidth: number,
    maxFactor: number = MEDIA_MAX_ZOOM_FACTOR,
): number

const MEDIA_CHROME_CLOSE_MS: number = 100

const MEDIA_CHROME_MS: number = 150

const MEDIA_CHROME_IDLE_MS: number = 2600

const MEDIA_CLOSE_MS: number = 100

const MEDIA_FILMSTRIP_MAX_WIDTH_DEFAULT: string = "36%"

const MEDIA_GHOST_ANIMATING_CLASS: string = "yorozu-media-ghost-animating"

const MEDIA_GHOST_CLOSE_EASING: string = MOTION_HERO_EASE

const MEDIA_GHOST_CLOSE_MS: number = MOTION_SETTLE_MS

const MEDIA_GHOST_EASING: string = MOTION_HERO_EASE

const MEDIA_GHOST_END_MS: number = SHARED_ELEMENT_END_MS

const MEDIA_GHOST_HANDOFF_CLASS: string = "yorozu-media-ghost-handoff"

const MEDIA_GHOST_MS: number = MOTION_SETTLE_MS

const MEDIA_MAX_ZOOM_FACTOR: number = 20

const MEDIA_MIN_SCALE: number = 1

const MEDIA_OPEN_MS: number = 150

const MEDIA_ORIGIN_ATTR: string = "data-media-origin"

const MEDIA_PAN_INERTIA_COAST_MS: number = 180

const MEDIA_PAN_INERTIA_MAX_COAST_PX: number = 1400

const MEDIA_PAN_INERTIA_MIN_SPEED_PX_MS: number = 0.08

const MEDIA_PAN_INERTIA_SAMPLE_WINDOW_MS: number = 80

const MEDIA_SOFT_SCALE_MAX_FACTOR: number = 1.15

const MEDIA_SOFT_SCALE_MIN_FACTOR: number = 0.2

const MEDIA_SWIPE_DIRECTION_THRESHOLD: number = DRAG_LOCK_PX

const MEDIA_SWIPE_DIRECTION_TOLERANCE: number = DRAG_LOCK_RATIO

const MEDIA_SWIPE_EDGE_RESIST: number = 0.28

const MEDIA_SWIPE_MAX_X_VIEWPORT_RATIO: number = 1

const MEDIA_SWIPE_PARALLAX_FACTOR: number = 0.14

const MEDIA_SWIPE_SETTLE_MS: number = MOTION_NAV_MS

const MEDIA_SWIPE_SLIDE_GAP_DESKTOP_PX: number = 80

const MEDIA_SWIPE_SLIDE_GAP_MOBILE_MAX_PX: number = 640

const MEDIA_SWIPE_SLIDE_GAP_PX: number = 40

const MEDIA_SWIPE_WHEEL_COOLDOWN_MS: number = WHEEL_COOLDOWN_MS

const MEDIA_SWIPE_WHEEL_QUIET_PX: number = WHEEL_QUIET_PX

const MEDIA_SWIPE_WHEEL_RELEASE_MS: number = WHEEL_RELEASE_MS

const MEDIA_SWIPE_X_THRESHOLD: number = 50

const MEDIA_SWIPE_Y_THRESHOLD: number = 50

const MEDIA_SWITCH_MS: number = 320

const MEDIA_WHEEL_AMOUNT_MAX: number = 0.55

const MEDIA_WHEEL_DELTA_SCALE: number = 90

const MEDIA_WHEEL_PAN_FLICK_ACCEL: number = 0.85

const MEDIA_WHEEL_PAN_FLICK_REF_PX: number = 28

const MEDIA_WHEEL_PAN_SENSITIVITY: number = 2.75

const MEDIA_WHEEL_ZOOM_RELEASE_MS: number = 150

const MEDIA_ZOOM_SETTLE_MS: number = 350

const MEDIA_ZOOM_SETTLE_MS_MIN: number = 160

const MEDIA_ZOOM_STEP: number = 1.25

type MediaDecodeBudget = {
    active: number
    peek: number
    thumb: number
}

type MediaDecodePort = {
    request(args: {
        id: string
        role: MediaDecodeRole
        src: string
        decode: (req: MediaDecodeRequest) => Promise<CanvasImageSource | null>
    }): Promise<CanvasImageSource | null>
    abort(id: string): void
    abortRole(role: MediaDecodeRole): void
    abortExcept(keep: Iterable<string>): void
    pausePeeksAndThumbs(): void
    resume(): void
    isPaused(): boolean
    inflight(): { id: string; role: MediaDecodeRole }[]
    destroy(): void
}

type MediaDecodeRequest = {
    id: string
    role: MediaDecodeRole
    src: string
    signal: AbortSignal
}

type MediaDecodeRole = "active" | "peek-older" | "peek-newer" | "thumb"

type MediaFilmstripLayout = {
    virtualize: boolean
    sizes: FilmstripItemSizes
    explicitItemSize: boolean
    overscan: number
}

type MediaFilmstripOpts = {
    virtualize?: boolean
    itemSizePx?: number | FilmstripItemSizes
    overscan?: number
}

type MediaGhost = {
    playOpen: (opts: {
        host: HTMLElement
        seed: MediaViewerOrigin
        to?: { top: number; left: number; width: number; height: number } | null
        hideTarget?: HTMLElement | null
        durationMs?: number
        easing?: string
        onLand?: () => void | Promise<void>
        bitmap?: CanvasImageSource | null
    }) => MediaGhostHandle | null
    playClose: (opts: {
        host: HTMLElement
        fromStage: { top: number; left: number; width: number; height: number }
        target: MediaViewerOrigin | null
        imageUrl?: string | null
        fadeOut?: boolean
        hideTarget?: HTMLElement | null
        durationMs?: number
        easing?: string
        onLand?: () => void | Promise<void>
        bitmap?: CanvasImageSource | null
    }) => MediaGhostHandle | null
    cancel: () => void
    cloneCount: () => number
}

type MediaGhostHandle = { cancel: () => void; done: Promise<boolean> }

type MediaKind = "image" | "video" | "gif"

type MediaOpenClosePhase =
    | { kind: "open-flight"; pinnedUrl: string | null; scrimSolid: boolean }
    | { kind: "ready" }
    | { kind: "close-flight" }

type MediaPaneState = "loading" | "ready" | "error"

type MediaPaneStateEvent = { id: string; state: MediaPaneState }

function mediaOriginSelector(id: string): string

function mediaPagerFieldActive(offsetX: number, offsetY: number, dismissing: boolean): boolean

type MediaPoint = { offsetX: number; offsetY: number }

type MediaShell = {
    phase: () => MediaOpenClosePhase
    openPhase: () => "opening" | "open" | "closing"
    scrimSolid: () => boolean
    mediaRevealed: () => boolean
    pinnedPreviewUrl: () => string | null
    switchDir: () => MediaSwitchDirection
    switchAnimKey: () => number
    startOpen: () => Promise<void>
    requestClose: () => Promise<void>
    forceClose: () => void
    trackContentKey: (contentKey: string) => void
    markNav: (kind: MediaViewerNavFrom) => void
    destroy: () => void
}

type MediaSwipeAxis = DragAxis

type MediaSwipeCommit = "none" | "older" | "newer" | "close" | "bounce"

function mediaSwipeParallaxScale(parallaxX: number, clipWidth: number): number

function mediaSwipeParallaxTransformStyle(parallaxX: number, scale: number): string

function mediaSwipeParallaxX(opts: {
    offsetX: number
    side: "older" | "active" | "newer"
    viewportWidth: number
    live: boolean
    reduced: boolean
    parallax?: boolean
}): number

function mediaSwipeSlideGapPx(viewportWidth: number): number

type MediaSwitchDirection = "none" | "older" | "newer" | "jump"

type MediaViewer = {
    open: (opts: MediaViewerOpenOpts) => void
    beginClose: (opts?: { ghost?: boolean }) => boolean
    close: () => void
    forceClose: () => void
    setItems: (items: readonly MediaViewerItem[], index?: number) => void
    setNeighbors: (neighbors: { older: MediaViewerNeighbor | null; newer: MediaViewerNeighbor | null }) => void
    setCanNav: (can: { older?: boolean; newer?: boolean }) => void
    prev: (from?: MediaViewerNavFrom) => void
    next: (from?: MediaViewerNavFrom) => void
    goTo: (index: number) => void
    setFilmstrip: (on: boolean) => void
    setFilmstripMaxWidth: (width: string) => void
    reducedMotion: () => boolean
    swipeParallax: () => boolean
    chromeAutoHideMs: () => number
    lastNav: () => MediaViewerNavFrom | null
    wantsGhost: (kind: "open" | "close") => boolean
    subscribe: (listener: () => void) => () => void
    snapshot: () => MediaViewerSnapshot
    isGesturing: () => boolean
    destroy: () => void
}

type MediaViewerChrome = (container: HTMLElement, api: MediaViewerChromeApi) => void | (() => void)

type MediaViewerChromeApi = {
    close: (opts?: { ghost?: boolean }) => void
    forceClose: () => void
    prev: () => void
    next: () => void
    goTo: (index: number) => void
    zoomIn: () => void
    zoomOut: () => void
    resetZoom: () => void
    percentLabel: () => string
    scale: () => number
    onZoomChange: (listener: () => void) => () => void
    isGesturing: () => boolean
    snapshot: () => MediaViewerSnapshot
    chromeHidden: () => boolean
    setChromeHidden: (hidden: boolean) => void
    pinChrome: (reason: string) => void
    unpinChrome: (reason: string) => void
    onChromeChange: (listener: (hidden: boolean) => void) => () => void
}

type MediaViewerChromeSlots = {
    header?: MediaViewerChrome
    footer?: MediaViewerChrome
    overlay?: MediaViewerChrome
}

type MediaViewerItem = {
    id: string
    kind: MediaKind
    src?: string | null
    poster?: string | null
    alt?: string
    naturalWidth?: number
    naturalHeight?: number
}

type MediaViewerKeyHandlers = {
    close: () => void
    prev: () => void
    next: () => void
    zoomIn: () => void
    zoomOut: () => void
    resetZoom: () => void
    getAllowSwitch: () => boolean
    getAllowZoom: () => boolean
}

type MediaViewerNavFrom = "key" | "swipe" | "jump" | "prev" | "next"

type MediaViewerNeighbor = {
    id: string
    kind: MediaKind
    src?: string | null
    poster?: string | null
}

type MediaViewerOpenOpts = {
    items: readonly MediaViewerItem[]
    index?: number
    origin?: MediaViewerOrigin | null
    ghost?: boolean
    filmstrip?: boolean | MediaFilmstripOpts
    filmstripThumbSrc?: (item: MediaViewerItem) => string | null
    /** CSS length for strip max width (`36%`, `100%`, `24rem`). Default compact. */
    filmstripMaxWidth?: string
    neighbors?: { older: MediaViewerNeighbor | null; newer: MediaViewerNeighbor | null }
    canOlder?: boolean
    canNewer?: boolean
    chrome?: MediaViewerChromeSlots
}

type MediaViewerOrigin = {
    id: string
    rect: { top: number; left: number; width: number; height: number }
    imageUrl: string | null
    objectFit: "cover" | "contain"
    naturalWidth?: number
    naturalHeight?: number
}

type MediaViewerSessionOpts = {
    onClose?: () => void
    onIndexChange?: (index: number, item: MediaViewerItem) => void
    onRequestOlder?: () => void
    onRequestNewer?: () => void
    prefersReducedMotion?: () => boolean
    swipeParallax?: boolean
    decode?: (req: MediaDecodeRequest) => Promise<CanvasImageSource | null>
    decodeBudget?: Partial<MediaDecodeBudget>
    onVisible?: (ids: MediaVisibleIds) => void
    chromeAutoHideMs?: number
}

type MediaViewerSnapshot = {
    open: boolean
    openGen: number
    items: readonly MediaViewerItem[]
    index: number
    current: MediaViewerItem | null
    neighbors: { older: MediaViewerNeighbor | null; newer: MediaViewerNeighbor | null }
    canOlder: boolean
    canNewer: boolean
    origin: MediaViewerOrigin | null
    ghost: boolean
    filmstrip: boolean
    filmstripMaxWidth: string
    filmstripLayout: MediaFilmstripLayout
}

type MediaVisibleIds = {
    stage: string
    peeks: string[]
    thumbs: string[]
}

type MediaZoomSample = { t: number; x: number; y: number }

type MediaZoomState = { scale: number; translateX: number; translateY: number }

type MediaZoomVelocity = { vx: number; vy: number }

function projectPanInertia(
    state: MediaZoomState,
    velocity: MediaZoomVelocity,
    layoutW: number,
    layoutH: number,
    viewportW: number,
    viewportH: number,
    coastMs: number = MEDIA_PAN_INERTIA_COAST_MS,
    maxCoastPx: number = MEDIA_PAN_INERTIA_MAX_COAST_PX,
    minSpeed: number = MEDIA_PAN_INERTIA_MIN_SPEED_PX_MS,
): MediaZoomState

function projectSwipeOffset(axis: MediaSwipeAxis, offsetX: number, offsetY: number): { x: number; y: number }

function queryMediaOriginEl(id: string, root?: ParentNode): HTMLElement | null

function rebasedOffsetAfterNav(offsetX: number, dir: "older" | "newer", viewportWidth: number): number

function resetZoom(): MediaZoomState

function resolveSwipeAxis(current: MediaSwipeAxis, offsetX: number, offsetY: number): MediaSwipeAxis

function scaleByRelativeAmount(scale: number, amount: number, maxScale: number): number

function softScaleLimits(
    minScale: number = MEDIA_MIN_SCALE,
    maxScale: number = MEDIA_MAX_ZOOM_FACTOR,
): { min: number; max: number }

function stageContentSize(
    clientWidth: number,
    clientHeight: number,
    padding: { top: number; right: number; bottom: number; left: number },
): { width: number; height: number }

function stepScale(
    scale: number,
    direction: "in" | "out",
    maxScale: number,
    step: number = MEDIA_ZOOM_STEP,
): number

function swipeSettleDurationMs(kind: "bounce" | "nav", reduced: boolean): number

function velocityFromSamples(
    samples: readonly MediaZoomSample[],
    now: number,
    windowMs: number = MEDIA_PAN_INERTIA_SAMPLE_WINDOW_MS,
): MediaZoomVelocity

function verticalDismissOpacity(offsetY: number, viewportHeight: number): number

function wheelIntent(isZoomed: boolean, ctrlOrMeta: boolean): "zoom" | "pan" | "swipe"

function wheelPanDeltas(
    deltaX: number,
    deltaY: number,
    deltaMode: number,
    lineHeight: number = 16,
    pageHeight: number = 800,
    sensitivity: number = MEDIA_WHEEL_PAN_SENSITIVITY,
): { deltaX: number; deltaY: number }

function wheelZoomAmount(deltaY: number, deltaScale: number = MEDIA_WHEEL_DELTA_SCALE): number

function zoomSettleDurationMs(remainingPx: number, refPx: number = 600): number

function zoomStateDistance(from: MediaZoomState, to: MediaZoomState, layoutW: number, layoutH: number): number

function zoomStatesNearlyEqual(a: MediaZoomState, b: MediaZoomState, epsilon: number = 0.05): boolean

```

## Defaults

- `createMediaViewer` options are all optional. `prefersReducedMotion` omitted means `reducedMotion()` is false. `swipeParallax` defaults on (`!== false`). `chromeAutoHideMs` omitted or `<= 0` means `chromeAutoHideMs()` is 0 (tap toggle only). `open` index defaults to 0. `ghost` on open is on when an `origin` is set, unless `ghost: false`. Filmstrip defaults on when there are at least two items. Item sizes default to `DEFAULT_FILMSTRIP_ITEM_SIZE_PX` (44) and current 44 until `filmstrip` is an object. `decodeBudget` fills missing fields from `DEFAULT_DECODE_BUDGET_ACTIVE` (1), `DEFAULT_DECODE_BUDGET_PEEK` (2), `DEFAULT_DECODE_BUDGET_THUMB` (4).
- `MEDIA_OPEN_MS` 150, `MEDIA_CLOSE_MS` 100, `MEDIA_CHROME_MS` 150, `MEDIA_CHROME_CLOSE_MS` 100, `MEDIA_CHROME_IDLE_MS` 2600, `MEDIA_SWITCH_MS` 320.
- `attachMediaViewer` `nativeVideoControls` defaults true. `onPaneState` omitted means no host callback. A pane with `[data-yorozu-media-error]` is rebuilt when `setItems` or `open` runs. `setCanNav`, `setFilmstrip`, and a swipe settle do not. `calculateAlbumLayoutByRatios` uses `DEFAULT_ALBUM_MAX_WIDTH` 450, `DEFAULT_ALBUM_SPACING` 2, `minWidth` 100, `maxHeight` equal to `maxWidth`, `columns` false. `columns: true` tries a left column for 3 or 4 items whose first ratio is under 0.8, and keeps it only when the summed crop loss is at least 0.05 lower than the row layout. `albumRatiosFromSizes` maps a missing or non-positive size to ratio 1. `fitMediaInCell` uses `minVisible` `DEFAULT_MEDIA_MIN_VISIBLE` (0.9) and no upscale cap. A non-positive size returns `mode: "cover"`. `calculateSingleMediaBox` uses `minWidth` 0, `minHeight` 0, `captionWidth` 0, no upscale cap.
- `swipeSettleDurationMs(kind, reduced)` returns 0 when `reduced` is true. Otherwise it returns `MOTION_NAV_MS` (350) for `"nav"` and `MOTION_SETTLE_MS` (250) for `"bounce"`.
- `attachMediaViewer(viewer, opts)` paints into `opts.root`. It uses `viewer.reducedMotion()` for ghost, zoom, pane kind, and swipe settle. While that is true it sets `data-reduced` on `[data-yorozu-media-viewer]`. That attribute and `@media (prefers-reduced-motion: reduce)` both set chrome, backdrop, and filmstrip transitions to `none`.
- `:focus-visible` on `[data-yorozu-media-thumb]` paints `--yorozu-media-thumb-focus` (default `rgba(255, 255, 255, 0.42)`). `--yorozu-media-thumb-focus-outline` defaults to `none` in `tokens.css`. The `:focus-visible` rule reads that token with no second fallback. Set it to opt into a ring. Default styles draw no focus outline. Focus shows as that fill. The wash does not transition. `forced-colors: active` keeps `outline: 2px solid CanvasText`.

## Reduced motion

This package does not call `matchMedia` and does not read `defaultLevel` or `setLevelSource`. Omitting `prefersReducedMotion` leaves `reducedMotion()` false, including when an app level source is set. Pass `prefersReducedMotion` if the OS setting should apply.

When `reducedMotion()` is true:

- `wantsGhost` is false for open and close.
- `attachMediaViewer` skips the open ghost.
- A gif stage uses `poster`, then `src`, instead of animating the gif.
- Zoom `animateTo` writes the target state immediately and skips inertia.
- A committed nav or bounce settles in 0ms (`swipeSettleDurationMs` returns 0).
- The overlay has `data-reduced`, so chrome, backdrop, and filmstrip transitions are `none`.

## Rules

- Do give every item a stable `id`. `goTo` / neighbors key off index and id.
- Do call `destroy()` on the viewer and the function returned by `attachMediaViewer`.

## Examples

```ts
import { attachMediaViewer, createMediaViewer } from "@yorozu/media-viewer"

let viewer = createMediaViewer({
    prefersReducedMotion: () => matchMedia("(prefers-reduced-motion: reduce)").matches,
})
let root = document.createElement("div")
let stop = attachMediaViewer(viewer, root)
viewer.open({
    items: [{ id: "a", kind: "image", src: "/a.jpg" }],
    index: 0,
})
stop()
viewer.destroy()
```

### album fit

```ts
import { calculateAlbumLayoutByRatios, calculateSingleMediaBox, fitMediaInCell } from "@yorozu/media-viewer"

fitMediaInCell(200, 120, 400, 300)
calculateSingleMediaBox({ width: 800, height: 600 }, { maxWidth: 320, maxHeight: 400, captionWidth: 280 })
calculateAlbumLayoutByRatios([0.5, 1, 1], { columns: true })
```
