# @yorozu/animations

Compositor motion primitives. No framework.

Import the root entry unless a section names another export path. Signatures are the published TypeScript surface. A `=` default on a parameter is the default. Defaults applied in the function body are under Defaults.

## Exports

## `.`

```text
type AnchoredExpand = {
    open(): Playback
    close(): Playback
    retarget(): void
    readonly phase: AnchoredExpandPhase
    destroy(): void
}

type AnchoredExpandConfig = {
    shell: HTMLElement
    panel?: HTMLElement
    backdrop?: HTMLElement
    content?: () => HTMLElement[]
    panelContent?: () => HTMLElement[]
    getTargetWidth: () => number
    restPx?: number
    restScale?: number
    origin?: string
    radiusPx?: number
    panelRadiusPx?: number
    timing?: Partial<AnchoredExpandTiming>
    springs?: { open?: SpringEasing; panel?: SpringEasing; close?: SpringEasing }
    level?: () => AnimationLevel
    lock?: HeavyAnimationLock
}

type AnchoredExpandPhase = "closed" | "opening" | "open" | "closing"

type AnchoredExpandTiming = {
    open: {
        shapeMs: number
        panelDelayMs: number
        panelMs: number
        dimMs: number
        contentDelayMs: number
        contentMs: number
        staggerMs: number
        staggerMax: number
    }
    close: { contentMs: number; shapeDelayMs: number; shapeMs: number; panelMs: number; dimMs: number }
    reducedMs: number
}

function animateFrom(el: HTMLElement, prop: string, to: string, options: PropertyTweenOptions): Playback

const LOADING_REVEAL_DELAY_MS: number = 200

const LOADING_REVEAL_EASING: string = MOTION_EASE

const LOADING_REVEAL_FADE_IN_MS: number = 120

const LOADING_REVEAL_MIN_VISIBLE_MS: number = 400

const LOADING_REVEAL_MS: number = 200

const LOADING_REVEAL_REDUCED_MS: number = 150

const ANIMATION_LEVELS: readonly AnimationLevel[] = ["low", "med", "high"]

type AnimationLevel = "low" | "med" | "high"

type AttachHandle = {
    update: (next: Key) => void
    destroy: () => void
}

function boundTranslate(
    translateX: number,
    translateY: number,
    scale: number,
    layoutW: number,
    layoutH: number,
    viewportW: number,
    viewportH: number,
): Translate

function buildDigitSlots(text: string, prevText: string | undefined, shouldAnimate: boolean): DigitSlot[]

function buildOrderDiff(prev: Map<Key, number>, curr: Map<Key, number>): OrderDiffByKey

function canAnimate(level: AnimationLevel): boolean

function canAnimateFull(level: AnimationLevel): boolean

type CancelGroup = {
    take(slot: string, playback: Playback): void
    cancel(slot: string): void
    cancelAll(): void
    get(slot: string): Playback | undefined
}

function centerFitInViewport(fit: Size, viewport: Size, insets: Insets): Rect

function clampScale(scale: number, min: number, max: number): number

function classifyReorderAnim(orderDiffByKey: OrderDiffByKey, key: Key): ReorderAnimKind

type CloseFlightOpts = {
    fromStage: Rect
    thumb: Rect
    objectFit: ObjectFit
}

function computeCloseFlight(opts: CloseFlightOpts): Flight | null

function computeFlight(from: Rect, to: Rect): Flight | null

function computeOpenFlight(opts: OpenFlightOpts): Flight | null

type CoverMotion = "scale" | "fade"

function createAnchoredExpand(config: AnchoredExpandConfig): AnchoredExpand

function createCancelGroup(): CancelGroup

function createCrossfade<T extends Readonly<Record<string, HTMLElement>>>(opts: CrossfadeOptions<T>): Crossfade<T>

function createDock(config: DockConfig): Dock

function createFade(el: HTMLElement, options?: FadeOptions): Fade

function createHeavyAnimationLock(opts?: {
    onLock?: (level: HeavyLockLevel) => void
    onUnlock?: () => void
    timeoutMs?: number
}): HeavyAnimationLock

function createLoadingReveal(opts: LoadingRevealOptions): LoadingReveal

function createLayoutGrow(opts: {
    el: HTMLElement
    axis?: LayoutGrowAxis
    observe?: boolean
    isEnabled?: () => boolean
    lock?: HeavyAnimationLock
    durationMs?: number
    onDelta?: (deltaPx: number) => void
}): LayoutGrow

function createLayoutSizeTween(opts: {
    readPx: () => number
    writePx: (px: number) => void
    applyRest: () => void
    lock?: HeavyAnimationLock
}): LayoutSizeTween

function createListReorder<T>(options: {
    getItemHeight: () => number
    getKey: (item: T, index: number) => Key
    isEnabled?: () => boolean
    isReduced?: () => boolean
    isSuppressed?: () => boolean
    durationMs?: number
    easing?: string
    getFromTranslateY?: (key: Key) => number | undefined
}): ListReorder<T>

function createListShift(opts: {
    root: HTMLElement
    observe?: boolean
    isEnabled?: () => boolean
    lock?: HeavyAnimationLock
    durationMs?: number
    easing?: string
}): ListShift

function createMotionPreference(options?: { stored?: AnimationLevel | null }): MotionPreference

function createOffsetDrag(config: OffsetDragConfig): OffsetDrag

function createOverscrollBounce(
    scroller: HTMLElement,
    content: HTMLElement,
    options?: OverscrollBounceOptions,
): OverscrollBounce

function createPinchZoom(config: PinchZoomConfig): PinchZoom

function createPopover(config?: PopoverConfig): Popover

function createPropertyTrack(el: HTMLElement): PropertyTrack

function createSharedElement(): SharedElementController

function createSlidingIndicator(options: SlidingIndicatorOptions): SlidingIndicator

function createSpoiler(el: HTMLElement, options: SpoilerOptions): Spoiler

function createStackLayer(config?: StackLayerConfig): StackLayer

function createSwipeReveal(el: HTMLElement, options: SwipeRevealOptions): SwipeReveal

function createViewSlide(config: ViewSlideConfig): ViewSlide

type LoadingReveal = {
    readonly state: LoadingRevealState
    start(): void
    resolve(render: () => void): Playback
    cancel(): void
    destroy(): void
}

type LoadingRevealOptions = {
    content: HTMLElement
    mountPlaceholder: () => HTMLElement
    delayMs?: number
    fadeInMs?: number
    minVisibleMs?: number
    revealMs?: number
    reducedMs?: number
    easing?: string
    level?: () => AnimationLevel
    onState?: (state: LoadingRevealState) => void
}

type LoadingRevealState = "idle" | "waiting" | "shown" | "revealing" | "done" | "cancelled"

type Crossfade<T extends Readonly<Record<string, HTMLElement>>> = {
    show: (key: keyof T & string) => Playback
    destroy: () => void
}

const CROSSFADE_EASING: string = MOTION_EASE

const CROSSFADE_IN_MS: number = 180

const CROSSFADE_OUT_MS: number = 100

const CROSSFADE_REDUCED_MS: number = 120

const CROSSFADE_STAGGER_MS: number = 40

const CROSSFADE_WIDTH_EASING: string = MOTION_SPRING_EASE

const CROSSFADE_WIDTH_MS: number = 220

type CrossfadeOptions<T extends Readonly<Record<string, HTMLElement>>> = {
    cell: HTMLElement
    items: T
    active: keyof T & string
    width?: boolean
    durationMs?: number
    widthMs?: number
    widthDelayMs?: number | ((from: keyof T & string, to: keyof T & string) => number)
    staggerMs?: number
    reducedMs?: number
    level?: () => AnimationLevel
}

function cycleAnimationLevel(level: AnimationLevel): AnimationLevel

function decodeWaveform(encoded5bit: Uint8Array): number[]

const DEFAULT_ANIMATION_LEVEL: AnimationLevel = "high"

const DEFAULT_HEAVY_LOCK_TIMEOUT_MS: number = 1000

function defaultAnimationLevel(prefersReduced: boolean): AnimationLevel

const defaultLevel: () => AnimationLevel

const DIGIT_FLIP_EASING: string = MOTION_EASE

const DIGIT_FLIP_MS: number = MOTION_UI_MS

type DigitSlot = { kind: "static"; char: string } | { kind: "flip"; char: string; prevChar: string }

type Dock = {
    readonly mounted: boolean
    readonly leaving: boolean
    readonly animating: boolean
    setOpen: (open: boolean) => Playback
    attach: (panel: HTMLElement) => DockHandle
    attachBackdrop: (el: HTMLElement) => DockHandle
    destroy: () => void
}

const DOCK_EASING: string = MOTION_EASE

const DOCK_FADE_OFFSET: string = "1.5rem"

const DOCK_MS: number = MOTION_NAV_MS

type DockConfig = {
    getMode: () => DockMode
    edge?: DockEdge
    durationMs?: number
    easing?: string
    onChange?: () => void
}

type DockEdge = "right" | "left" | "top" | "bottom"

type DockHandle = {
    destroy: () => void
}

type DockMode = "none" | "fade" | "slide"

type DockPanelState = { transform: string; opacity: string }

function dockTransforms(mode: Exclude<DockMode, "none">, edge: DockEdge): DockTransforms

type DockTransforms = { closed: DockPanelState; open: DockPanelState }

const DRAG_LOCK_PX: number = 10

const DRAG_LOCK_RATIO: number = 1.5

type DragAxis = "none" | "horizontal" | "vertical"

function dualRaf(): Promise<void>

function easeOutCubic(t: number): number

function elasticOverscrollAt(x0: number, v0: number, elapsedSec: number): number

const ELEMENT_FLIGHT_ARC_PX: number = 40

const ELEMENT_FLIGHT_EASING: string = MOTION_SPRING_EASE

const ELEMENT_FLIGHT_LAND_MS: number = 160

const ELEMENT_FLIGHT_MS: number = 420

const ELEMENT_FLIGHT_REDUCED_MS: number = 150

type ElementFlightOptions = {
    host: HTMLElement
    from: Rect
    to: HTMLElement
    content: string | Node
    arcPx?: number
    durationMs?: number
    easing?: string
    hideTarget?: boolean
    landPulse?: boolean
    level?: () => AnimationLevel
}

type Fade = {
    setVisible: (visible: boolean) => Playback
    destroy: () => void
}

const FADE_EASING: string = MOTION_EASE

const FADE_MS: number = MOTION_UI_MS

type FadeOptions = {
    durationMs?: number | ((level: AnimationLevel, direction: "in" | "out") => number)
    easing?: string
    level?: () => AnimationLevel
    offset?: { x: number; y: number }
}

function fitContain(natural: Size, box: Size): Size | null

function fitWaveform(data: readonly number[], fitCount: number): number[]

type Flight = {
    to: Rect
    fromTranslateX: number
    fromTranslateY: number
    fromScaleX: number
    fromScaleY: number
}

function flushDomSchedule(): void

function formatCounterText(value: number): string

type HeavyAnimationLock = {
    acquire(reason: string, opts?: { level?: HeavyLockLevel; durationMs?: number }): () => void
    isHeld(): boolean
    level(): HeavyLockLevel | null
    subscribe(listener: () => void): () => void
}

type HeavyLockLevel = "any" | "blocking"

const INDICATOR_EASING: string = MOTION_EASE

const INDICATOR_MS: number = MOTION_NAV_MS

type Insets = {
    top: number
    right: number
    bottom: number
    left: number
}

function invertOverscrollVisual(
    visual: number,
    map: OverscrollMap,
    dim: number,
    coeff: number = OVERSCROLL_COEFF,
    stiffness: number = OVERSCROLL_APPKIT_STIFFNESS,
): number

function isAnimationLevel(value: unknown): value is AnimationLevel

function isRectFullyVisibleIn(rect: Rect, clip: Rect, epsilon = 1): boolean

function isRectInViewport(rect: Rect, viewport: Size, minVisiblePx = 8): boolean

type Key = string | number

const LAYOUT_GROW_EPSILON_PX: number = 1

const LAYOUT_GROW_MS: number = MOTION_SETTLE_MS

type LayoutGrow = {
    snapshot: () => number
    play: (toPx: number, durationMs?: number) => Playback
    snap: () => void
    destroy: () => void
}

type LayoutGrowAxis = "block" | "inline"

type LayoutSizeTween = {
    play(toPx: number, durationMs: number): Playback
    snap(): void
}

function lerp(from: number, to: number, t: number): number

const LIST_REORDER_EASING: string = MOTION_EASE_OUT

const LIST_REORDER_EPSILON_PX: number = 1

const LIST_REORDER_MS: number = MOTION_SETTLE_MS

const LIST_SHIFT_EASING: string = MOTION_SPRING_EASE

const LIST_SHIFT_EPSILON_PX: number = 1

const LIST_SHIFT_MS: number = MOTION_SETTLE_MS

type ListReorder<T> = {
    register: (el: HTMLElement, key: Key) => AttachHandle
    sync: (items: readonly T[], options?: ListReorderSyncOptions) => void
    cancel: () => void
    destroy: () => void
}

type ListReorderSyncOptions = {
    fromTranslateY?: ReadonlyMap<Key, number>
}

type ListShift = {
    register: (el: HTMLElement, key: Key) => AttachHandle
    snapshot: () => void
    play: (options?: { durationMs?: number }) => void
    cancel: () => void
    destroy: () => void
}

const MAX_SIMULTANEOUS_DIGIT_FLIPS: number = 10

function maxTranslate(
    scale: number,
    layoutW: number,
    layoutH: number,
    viewportW: number,
    viewportH: number,
): Translate

const MOTION_EASE: string = "cubic-bezier(0.25, 0.1, 0.25, 1)"

const MOTION_EASE_IN: string = "ease-in"

const MOTION_EASE_OUT: string = "ease-out"

const MOTION_HERO_EASE: string = "cubic-bezier(0.38, 0.70, 0.125, 1)"

const MOTION_MODAL_MS: number = 500

const MOTION_NAV_MS: number = 350

const MOTION_SETTLE_MS: number = 250

const MOTION_SPRING_EASE: string = "cubic-bezier(0.2, 0.8, 0.2, 1)"

const MOTION_UI_MS: number = 200

type MotionPreference = {
    get(): AnimationLevel
    set(level: AnimationLevel | null): void
    readonly stored: AnimationLevel | null
    subscribe(listener: (level: AnimationLevel) => void): () => void
    destroy(): void
}

function nextScaleFromWheel(
    scale: number,
    deltaY: number,
    minScale: number = PINCH_MIN_SCALE,
    maxScale: number = PINCH_MAX_SCALE,
): number

type ObjectFit = "cover" | "contain"

type OffsetDrag = {
    offsetX: () => number
    offsetY: () => number
    axis: () => DragAxis
    gesturing: () => boolean
    settling: () => boolean
    onPointerDown: (e: PointerEvent) => boolean
    onPointerMove: (e: PointerEvent) => void
    onPointerUp: (e: PointerEvent) => void
    onPointerCancel: (e: PointerEvent) => void
    onWheel: (e: WheelEvent) => boolean
    trapWheel: (e: WheelEvent) => boolean
    setOffset: (x: number, y: number) => void
    settleTo: (x: number, y: number, durationMs?: number) => void
    consumeWheelSession: () => void
    reset: () => void
    destroy: () => void
}

type OffsetDragConfig = {
    getEnabled: () => boolean
    prefersReducedMotion?: () => boolean
    lockPx?: number
    lockRatio?: number
    wheelQuietPx?: number
    wheelReleaseMs?: number
    wheelCooldownMs?: number
    mapOffset?: (raw: { x: number; y: number; axis: DragAxis }) => { x: number; y: number }
    onChange?: () => void
    onRelease?: (snap: OffsetDragRelease) => void
}

type OffsetDragRelease = {
    axis: DragAxis
    offsetX: number
    offsetY: number
    lastDeltaX: number
    lastDeltaY: number
    from: "pointer" | "wheel" | "cancel"
}

function offViewportLandingRect(from: Rect, thumb: Rect, viewportHeight: number): Rect

function onAnimationFrame(fn: (t: number) => void): () => void

type OpenFlightOpts = {
    thumb: Rect
    naturalWidth?: number
    naturalHeight?: number
    objectFit: ObjectFit
    viewport: Size
    insets?: Insets
    /** Prefer live destination rect when already laid out. */
    to?: Rect | null
}

type OrderDiffByKey = Map<Key, number>

const OVERSCROLL_APPKIT_STIFFNESS: number = 20

const OVERSCROLL_COEFF: number = 0.55

const OVERSCROLL_SPRING_AMPLITUDE: number = 0.31

const OVERSCROLL_SPRING_DONE_PX: number = 0.5

const OVERSCROLL_SPRING_MAX_MS: number = 500

const OVERSCROLL_SPRING_MIN_MS: number = 24

const OVERSCROLL_SPRING_PERIOD: number = 1.6

const OVERSCROLL_SPRING_RATE: number = 12.5

const OVERSCROLL_SPRING_V_MAX: number = 2000

const OVERSCROLL_VELOCITY_ZERO_MS: number = 100

type OverscrollBounce = {
    destroy: () => void
}

type OverscrollBounceOptions = {
    coeff?: number
    getDurationMs?: () => number
}

type OverscrollMap = "ios" | "appkit"

function overscrollVisual(
    raw: number,
    map: OverscrollMap,
    dim: number,
    coeff: number = OVERSCROLL_COEFF,
    stiffness: number = OVERSCROLL_APPKIT_STIFFNESS,
): number

type PanelRole = "entering" | "leaving" | "active" | "idle"

function parseAnimationLevel(raw: unknown): AnimationLevel | null

function pickAnimationLevelFromRatio(t: number): AnimationLevel

const PINCH_MAX_SCALE: number = 20

const PINCH_MIN_SCALE: number = 1

const PINCH_WHEEL_FACTOR: number = 0.01

type PinchZoom = {
    setState: (next: ZoomState) => ZoomState
    reset: () => ZoomState
    destroy: () => void
}

type PinchZoomConfig = {
    getEl: () => HTMLElement | null
    getLayout: () => Size
    getViewport: () => Size
}

type Playback = {
    readonly done: Promise<boolean>
    cancel: () => void
}

function playDigitFlip(el: HTMLElement, options?: { durationMs?: number; easing?: string }): Playback

function playElementFlight(options: ElementFlightOptions): Playback

function playPresencePop(el: HTMLElement, options?: PresencePopOptions): Playback

function playRipple(host: HTMLElement, options: RippleOptions): Playback

function playShake(el: HTMLElement, options?: ShakeOptions): Playback

function playScrollTween(el: HTMLElement, options: ScrollTweenOptions): Playback

function playSendFlight(options: SendFlightOptions): Playback | null

function playSharedElement(opts: SharedElementPlayOptions): Playback | null

function playStagger(
    els: readonly HTMLElement[],
    keyframes: Keyframe[],
    options: {
        durationMs: number
        easing?: string
        stepMs?: number
        max?: number
        startMs?: number
        level?: () => AnimationLevel
        cleanup?: boolean
    },
): Playback

type Point = { offsetX: number; offsetY: number }

type Popover = {
    playOpen: (el: HTMLElement, options?: PopoverPlayOptions) => Playback
    playClose: (el: HTMLElement, options?: PopoverPlayOptions) => Playback
}

const POPOVER_EASING: string = MOTION_EASE_OUT

const POPOVER_MS: number = MOTION_UI_MS

const POPOVER_ORIGIN: string = "center top"

const POPOVER_SCALE: number = 0.92

type PopoverConfig = {
    scale?: number
    origin?: string
    durationMs?: number
    easing?: string
    level?: () => AnimationLevel
}

type PopoverPlayOptions = {
    origin?: string
    durationMs?: number
    easing?: string
    scale?: number
}

function prefersReducedMotion(): boolean

const PRESENCE_POP_EASING: string = MOTION_EASE

const PRESENCE_POP_MS: number = MOTION_UI_MS

const PRESENCE_POP_REDUCED_MS: number = 150

type PresencePopOptions = {
    durationMs?: number
    easing?: string
    direction?: "in" | "out"
    level?: () => AnimationLevel
}

function projectDragOffset(axis: DragAxis, offsetX: number, offsetY: number): { x: number; y: number }

type PropertyTrack = {
    to(prop: string, value: string, options: PropertyTweenOptions): Playback
    cancel(prop?: string): void
    isAnimating(prop?: string): boolean
    destroy(): void
}

type PropertyTweenOptions = {
    durationMs: number
    easing?: string
    delayMs?: number
    from?: string
}

function queueMeasure(fn: () => void): void

function queueMeasureAfterMutate(fn: () => void | (() => void)): void

function queueMutate(fn: () => void): void

type Rect = {
    top: number
    left: number
    width: number
    height: number
}

type ReorderAnimKind = "move" | "opacity" | "none"

function resetZoom(): ZoomState

function resolveDragAxis(
    current: DragAxis,
    offsetX: number,
    offsetY: number,
    lockPx: number = DRAG_LOCK_PX,
    lockRatio: number = DRAG_LOCK_RATIO,
): DragAxis

function resolveNaturalSize(
    naturalWidth: number | undefined,
    naturalHeight: number | undefined,
    thumb: Rect,
): Size

function resolveViewSlideMode(level: AnimationLevel, kind: ViewSlideKind): ViewSlideMode

const RIPPLE_COLOR: string = "currentColor"

const RIPPLE_EASING: string = MOTION_EASE_OUT

const SHAKE_MS: number = 360

const SHAKE_REDUCED_MS: number = 150

const SHAKE_EASING: string = "linear"

const SHAKE_OFFSETS: readonly number[] = [0, -8, 8, -6, 6, -2.8, 0]

const SHAKE_REDUCED_OPACITY: number = 0.55

type ShakeAxis = "x" | "y"

type ShakeOptions = {
    offsets?: readonly number[]
    durationMs?: number
    axis?: ShakeAxis
    easing?: string
    reducedMs?: number
    reducedOpacity?: number
    level?: () => AnimationLevel
}

const RIPPLE_MS: number = MOTION_UI_MS

const RIPPLE_SIZE_PX: number = 48

type RippleOptions = {
    x: number
    y: number
    color?: string
    durationMs?: number
    easing?: string
}

function rubberBandAppKit(overscroll: number, stiffness: number = OVERSCROLL_APPKIT_STIFFNESS): number

function rubberBandOverscroll(overscroll: number, dim: number, coeff: number = OVERSCROLL_COEFF): number

function rubberSwipeOffset(delta: number, max: number): number

function scheduleDigitFlip(condition: boolean, lock?: { isHeld(): boolean }): boolean

function setLevelSource(source: (() => AnimationLevel | null) | null): void

const SCROLL_TWEEN_MS: number = MOTION_SETTLE_MS

type ScrollTweenOptions = {
    left?: number
    top?: number
    durationMs?: number
}

const SEND_FLIGHT_EASING: string = MOTION_EASE

const SEND_FLIGHT_MS: number = MOTION_NAV_MS

type SendFlightOptions = {
    host: HTMLElement
    from: Rect
    to: Rect
    node?: HTMLElement
    imageUrl?: string | null
    durationMs?: number
    easing?: string
}

const SHARED_ELEMENT_EASING: string = MOTION_EASE

const SHARED_ELEMENT_END_MS: number = 16

const SHARED_ELEMENT_MS: number = MOTION_NAV_MS

type SharedElementController = {
    play: (opts: SharedElementPlayOptions) => Playback | null
    playOpen: (opts: {
        host: HTMLElement
        seed: SharedElementSeed
        viewport?: Size
        insets?: Insets
        to?: Rect | null
        durationMs?: number
        easing?: string
        hideTarget?: HTMLElement | null
        onLand?: () => void | Promise<void>
    }) => Playback | null
    playClose: (opts: {
        host: HTMLElement
        fromStage: Rect
        target: SharedElementSeed | null
        imageUrl?: string | null
        image?: CanvasImageSource | null
        fadeOut?: boolean
        durationMs?: number
        easing?: string
        viewport?: Size
        hideTarget?: HTMLElement | null
        onLand?: () => void | Promise<void>
    }) => Playback | null
    cancel: () => void
    cloneCount: () => number
}

type SharedElementPlayOptions = {
    host: HTMLElement
    from: Rect
    to: Rect
    imageUrl?: string | null
    image?: CanvasImageSource | null
    objectFit?: ObjectFit
    durationMs?: number
    easing?: string
    fadeOut?: boolean
    roundedStart?: boolean
    roundedEnd?: boolean
    hideTarget?: HTMLElement | null
    onLand?: () => void | Promise<void>
}

type SharedElementSeed = {
    rect: Rect
    imageUrl?: string | null
    image?: CanvasImageSource | null
    objectFit?: ObjectFit
    naturalWidth?: number
    naturalHeight?: number
}

function shouldCommitSwipe(offset: number, threshold: number): boolean

function shouldPresencePop(prev: number | undefined, next: number): boolean

type Size = {
    width: number
    height: number
}

type SlideDirection = "forward" | "back"

function slideDirectionByIndex(from: Key, to: Key, items: readonly { id: Key }[]): SlideDirection | null

type SlidePanelState = { transform: string; opacity: string; clipPath?: string }

type SlideTransforms = {
    fromStart: SlidePanelState
    fromEnd: SlidePanelState
    toStart: SlidePanelState
    toEnd: SlidePanelState
}

type SlidingIndicator = {
    measure: () => void
    destroy: () => void
}

type SlidingIndicatorOptions = {
    getTrack: () => HTMLElement | null
    getIndicator: () => HTMLElement | null
    getActive: () => HTMLElement | null
    enabled?: () => boolean
    durationMs?: number
    easing?: string
}

type Spoiler = {
    reveal: () => Playback
    reset: () => Playback
    destroy: () => void
}

const SPOILER_EASING: string = MOTION_EASE_OUT

const SPOILER_MS: number = MOTION_SETTLE_MS

type SpoilerOptions = {
    revealed: () => boolean
    durationMs?: number
    easing?: string
}

const SPRING_BOUNCY: SpringEasing = springEasing({ duration: 0.5, bounce: 0.3 })

const SPRING_SMOOTH: SpringEasing = springEasing({ duration: 0.5, bounce: 0 })

const SPRING_SNAPPY: SpringEasing = springEasing({ duration: 0.5, bounce: 0.15 })

function springEasing(
    params: SpringParams,
    options?: { samples?: number; fallback?: string; durationMs?: number },
): SpringEasing

type SpringEasing = {
    easing: string
    durationMs: number
}

type SpringParams = { response: number; dampingFraction: number } | { duration: number; bounce: number }

const STACK_LAYER_EASING: string = MOTION_EASE

const STACK_LAYER_MAX_BEHIND: number = 3

const STACK_LAYER_MS: number = MOTION_UI_MS

const STACK_LAYER_OFFSET_PX: number = 8

const STACK_LAYER_OPACITY_STEP: number = 0.2

const STACK_LAYER_SCALE_STEP: number = 0.05

type StackAxis = "up" | "down"

type StackLayer = {
    set: (el: HTMLElement, depth: number, options?: StackLayerSetOptions) => Playback
    forget: (el: HTMLElement) => void
    destroy: () => void
}

type StackLayerConfig = {
    durationMs?: number
    easing?: string
    scaleStep?: number
    opacityStep?: number
    offsetPx?: number
    maxBehind?: number
}

function stackLayerFrame(depth: number, options?: StackLayerFrameOptions): StackLayerFrame

type StackLayerFrame = {
    transform: string
    opacity: string
}

type StackLayerFrameOptions = {
    scaleStep?: number
    opacityStep?: number
    offsetPx?: number
    maxBehind?: number
    axis?: StackAxis
}

type StackLayerSetOptions = {
    axis?: StackAxis
    durationMs?: number
    easing?: string
}

function staggerDelays(count: number, options?: { stepMs?: number; max?: number; startMs?: number }): number[]

function stepAnimationLevel(level: AnimationLevel, delta: number): AnimationLevel

const SWIPE_MAX: number = 80

const SWIPE_THRESHOLD: number = 56

const SWIPE_TWEEN_MS: number = MOTION_SETTLE_MS

type SwipeReveal = {
    destroy: () => void
}

type SwipeRevealOptions = {
    axis?: "x"
    threshold?: number
    max?: number
    durationMs?: number
    onCommit: () => void
}

type Translate = { translateX: number; translateY: number }

function tween(options: TweenOptions): Playback

type TweenOptions = {
    from: number
    to: number
    durationMs: number
    easing?: (t: number) => number
    onUpdate: (value: number) => void
}

function uncoverByAspect(aspectWidth: number, aspectHeight: number, thumb: Rect): Rect

const VIEW_SLIDE_COVER_EASING: string = MOTION_SPRING_EASE

const VIEW_SLIDE_COVER_MS: number = MOTION_NAV_MS

const VIEW_SLIDE_EASING: string = MOTION_EASE

const VIEW_SLIDE_FADE_OFFSET: string = "1.5rem"

const VIEW_SLIDE_MS: number = MOTION_NAV_MS

const VIEW_SLIDE_REVEAL_EASING: string = MOTION_EASE_IN

const VIEW_SLIDE_REVEAL_MS: number = MOTION_NAV_MS

const VIEW_SLIDE_SETTLE_SLACK_MS: number = 80

const VIEW_SLIDE_ZOOM_EASING: string = MOTION_SPRING_EASE

const VIEW_SLIDE_ZOOM_MS: number = MOTION_NAV_MS

type ViewSlide = {
    readonly mountedKeys: readonly Key[]
    readonly animating: boolean
    readonly leavingKey: Key | undefined
    setActive: (key: Key | undefined) => void
    attach: (el: HTMLElement, key: Key) => AttachHandle
    isMounted: (key: Key) => boolean
    isVisible: (key: Key) => boolean
    role: (key: Key) => PanelRole
    cancel: () => void
    destroy: () => void
}

type ViewSlideConfig = {
    getMode: () => ViewSlideMode
    getDirection: (from: Key, to: Key) => SlideDirection | null
    transforms?: (dir: SlideDirection, mode: Exclude<ViewSlideMode, "none">) => SlideTransforms
    coverMotion?: CoverMotion
    durationMs?: (mode: Exclude<ViewSlideMode, "none">) => number
    easing?: (mode: Exclude<ViewSlideMode, "none">) => string
    mountPolicy?: ViewSlideMountPolicy
    settleSlackMs?: number
    onChange?: () => void
}

function viewSlideDurationMs(mode: Exclude<ViewSlideMode, "none">): number

function viewSlideEasing(mode: Exclude<ViewSlideMode, "none">): string

type ViewSlideKind = "stack" | "layer"

type ViewSlideMode = "push" | "crossfade" | "cover" | "peek" | "lift" | "zoom" | "reveal" | "none"

type ViewSlideMountPolicy = "keep-visited" | "active-plus-leaving"

function viewSlideTransforms(
    direction: SlideDirection,
    mode: Exclude<ViewSlideMode, "none">,
    coverMotion?: CoverMotion,
): SlideTransforms

function watchReducedMotion(listener: (reduced: boolean) => void): () => void

const WHEEL_COOLDOWN_MS: number = 420

const WHEEL_MOMENTUM_ACCEL_MAX: number = 0.97

const WHEEL_MOMENTUM_ACCEL_MIN: number = 0.55

const WHEEL_MOMENTUM_DT_MS: number = 40

const WHEEL_MOMENTUM_PEAK_PX: number = 18

const WHEEL_MOMENTUM_WINDOW: number = 4

const WHEEL_QUIET_PX: number = 10

const WHEEL_RELEASE_MS: number = 140

function zoomAtOrigin(
    state: ZoomState,
    nextScale: number,
    origin: Point | null | undefined,
    layoutW: number,
    layoutH: number,
    viewportW: number,
    viewportH: number,
    minScale: number = PINCH_MIN_SCALE,
    maxScale: number = PINCH_MAX_SCALE,
): ZoomState

type ZoomState = Translate & { scale: number }

function zoomTransform(state: ZoomState): string

```


## Defaults

- `prefersReducedMotion()` is false when `window` or `matchMedia` is missing. Otherwise it is `matchMedia("(prefers-reduced-motion: reduce)").matches`.
- `DEFAULT_ANIMATION_LEVEL` is `"high"`. `defaultAnimationLevel(true)` is `"med"`. `defaultLevel()` returns the `setLevelSource` callback's level when that value is `"low"`, `"med"`, or `"high"`. `null`, any other return, or no source uses `defaultAnimationLevel(prefersReducedMotion())`. The callback is one module-level value. It is not called at import. It stays until `setLevelSource(null)`. On the server, reset it between requests. A missing `window` with no source still yields `"high"`. A returned level does not read `matchMedia`. If the source calls `defaultLevel` again, that inner call returns the OS level.
- `canAnimate` is false only for `"low"`. `canAnimateFull` is true only for `"high"`.
- `createMotionPreference({ stored })`: `stored` defaults to `null`. `get()` returns `stored` when set, otherwise `defaultLevel()`. Wire an app switch with `setLevelSource(() => motion.get())` or `setLevelSource(() => motion.stored)`. A stored level ignores later media-query changes. `watchReducedMotion` is a no-op without `matchMedia` or `addEventListener`.
- `createLoadingReveal`: `content` and `mountPlaceholder` are required. `start` begins a wait of `delayMs` (default `LOADING_REVEAL_DELAY_MS`, 200). If `resolve(render)` is called inside that wait, `render` runs at once, `mountPlaceholder` is never called, nothing animates, and the state goes to `"done"` (the fast path: no placeholder, no fade). When the wait ends with no `resolve`, `mountPlaceholder()` runs, the state is `"shown"`, and the placeholder fades opacity 0 → 1 over `fadeInMs` (default 120, linear). `resolve(render)` while `"shown"` waits until the placeholder has been shown for `minVisibleMs` (default `LOADING_REVEAL_MIN_VISIBLE_MS`, 400, counted from the moment it was mounted, read with `performance.now()`), then sets the state to `"revealing"`, writes opacity `0` on `content`, calls `render`, and tweens `content` opacity 0 → 1 over `revealMs` (default 200, `easing`, default `LOADING_REVEAL_EASING` = `MOTION_EASE`) while the placeholder goes 1 → 0 over the same time, linear. Both tweens are opacity only; nothing translates or scales. When both end the placeholder is removed from the DOM, the inline opacity on `content` is removed, the state is `"done"`, and the playback from `resolve` resolves `true`. `level` defaults to `defaultLevel` and is read for each fade. `"high"` uses the durations above. `"med"` uses `reducedMs` (default 150) linear for every fade. `"low"` uses duration 0. `delayMs` and `minVisibleMs` apply at every level, because they stop a flash rather than add motion. `resolve` in `"idle"` renders at once. `resolve` in `"revealing"`, `"done"` or `"cancelled"` does not call `render` and returns a resolved playback with `done` false. A second `resolve` while `"shown"` replaces the first job: the replaced `render` never runs and its playback resolves `false`. `start` is ignored unless the state is `"idle"`. `cancel` clears both timers, cancels in-flight fades, removes the placeholder, removes inline opacity on `content`, resolves a pending playback `false`, and sets the state to `"cancelled"`. If cancel runs before `"revealing"`, `render` never runs. If it runs during `"revealing"`, `render` already ran. If `render` throws, the error propagates (to the `resolve` caller on the fast path, to the timer callback during a reveal), the placeholder is removed and inline opacity cleared: the state is `"done"` on the fast path and `"cancelled"` (playback `false`) during a reveal. Skip `start` for content that is already cached; the host decides, the package only gates. `destroy` cancels when not finished. The package paints nothing: the placeholder markup, its shimmer and its tokens belong to the host.
- `createFade`: `durationMs` defaults to `FADE_MS` (`MOTION_UI_MS`, 200), `easing` to `FADE_EASING` (`MOTION_EASE`). `level` defaults to `defaultLevel` and is read when visibility changes. A number applies to both `"in"` and `"out"`. A function is called with the current level and `"in"` or `"out"` only when the requested visibility differs from the last one. `setVisible` of the current visibility returns the in-flight playback, or a resolved playback (`done` true) when idle, and does not call the function. `"low"` forces duration 0 even when the function returns a positive number. `"med"` fades opacity for the resolved duration and ignores `offset`. `"high"` fades opacity and, when `offset.x` or `offset.y` is non-zero, translates from that point to `0px 0px` on `"in"` and back on `"out"`, with the same duration and easing. `{ x: 0, y: 0 }` does not slide. `offset.x` and `offset.y` are physical pixels. Positive x is right. Positive y is down. They are not mirrored for RTL. The first run in a direction starts opacity at `"0"` or `"1"`, not the computed value. A reverse while a run is in flight uses the computed opacity when that string is non-empty. When the new run slides, it also uses the computed `translate` when that value is set and not `"none"`. It multiplies the resolved duration by the absolute opacity distance. The run writes CSS `translate`. An inline `translate` that was already set is restored when the playback finishes and on `destroy`. `cancel` leaves the in-flight `translate` until one of those. It does not write `transform`. `destroy` cancels the run and clears `will-change`.
- `createCrossfade`: `cell`, `items`, and `active` are required. `active` is `keyof items & string`. Construction paints `active` with no transition. The cell gets inline `display: inline-grid`, `position: relative`, and `overflow: hidden`. Each item gets `grid-area: 1 / 1`, `justify-self: start`, and `min-inline-size: 0`. The active item stays in flow at opacity `1`, with no `aria-hidden`, and `inert` false. Every other item is `position: absolute`, `inset-inline-start: 0`, `inset-block-start: 0`, opacity `0`, `aria-hidden="true"`, and `inert`. `width` defaults to `true`. `durationMs` defaults to `CROSSFADE_IN_MS` (180) and is the incoming fade at `"high"` only. `widthMs` defaults to `CROSSFADE_WIDTH_MS` (220). `widthDelayMs` defaults to 0. It is a number or `(from, to) => number`. `from` is the active key and `to` is the key passed to `show`. A number applies to every `"high"` width tween. The function runs on a `show` that changes the key while `width` is true, including at `"med"` and `"low"`. Only that `"high"` tween uses the returned delay. `show` takes no per-call options. `"med"` and `"low"` ignore the delay. `staggerMs` defaults to `CROSSFADE_STAGGER_MS` (40). `reducedMs` defaults to `CROSSFADE_REDUCED_MS` (120). `level` defaults to `defaultLevel` and is read on each `show`, so an omitted `level` follows `setLevelSource`. The outgoing fade at `"high"` is `CROSSFADE_OUT_MS` (100) with `CROSSFADE_EASING` and delay 0. It is not an option. The incoming fade at `"high"` uses `durationMs`, `CROSSFADE_EASING`, and delay `staggerMs` only when that item's opacity is `<= 0.01`. Any higher opacity uses delay 0. `"high"` tweens width only when `width` is true and the cell's max-content used width with the incoming item in flow differs from the cell's current used width by more than 1px. The from width is `parseFloat(getComputedStyle(cell).width)`. A running width animation is committed and cancelled before that read, so an interrupt continues from the current used width. The target puts the incoming item in flow, sets the cell to `width: max-content` and `flex-shrink: 0` only for that read, reads that same property, then restores the previous inline width and `flex-shrink` before the tween. That used width is the cell's own `width` under its `box-sizing`: padding and border are included when `box-sizing` is `border-box`. A scaled ancestor does not change that computed width. When the value is `auto` or not a number, the measure uses `getBoundingClientRect().width`. The tween uses `widthMs`, the resolved `widthDelayMs`, and `CROSSFADE_WIDTH_EASING`, then clears the inline width when the run finishes. `"med"` crossfades every changing opacity over `reducedMs` with `"linear"` and delay 0, and clears the inline width without a width tween. `"low"` writes opacity `1` on the incoming item and `0` on the others with no WAAPI, and clears the inline width. `width: false` skips the width tween at every level and clears an inline width. `show` moves the incoming item into flow and the others out of flow before the opacity fade. `show` of the active key returns the in-flight playback, or a resolved playback (`done` true) when nothing is running. `show` of a key that is not in `items` returns a resolved playback (`done` true) and leaves the active item. A `show` that replaces a run resolves the previous playback `false` and starts from the computed opacity and the used width. An item already within `0.001` of its target opacity is written and not animated. A `show` that changes the key and `destroy` cancel only the crossfade's own tracks: `width` on the cell and `opacity` on the items. A host animation on another property of the cell keeps running. A host animation on the cell's `width` or an item's `opacity` is cancelled. Cancelling the active playback cancels those same tracks. `destroy` resolves an in-flight playback `false` and removes the inline properties it set: cell `display`, `position`, `overflow`, `width`, `will-change`; every item `grid-area`, `justify-self`, `min-inline-size`, `position`, `inset-inline-start`, `inset-block-start`, `opacity`, `will-change`. It removes `aria-hidden` and sets `inert` false on every item. It does not put back a previous inline value of those properties. A second `destroy` does nothing. `show` after `destroy` resolves `false`.
- `createPopover`: `scale` `POPOVER_SCALE` (0.92), `origin` `POPOVER_ORIGIN` (`"center top"`), `durationMs` `POPOVER_MS` (200), `easing` `POPOVER_EASING` (`MOTION_EASE_OUT`). `level` defaults to `defaultLevel`. `"low"`: opacity and transform durations are 0. `"med"`: transform duration is 0, opacity uses the run duration. `"high"`: both use the run duration.
- `staggerDelays`: `stepMs` 28, `max` 6, `startMs` 0.
- `playStagger`: `level` defaults to `defaultLevel`. `easing` defaults to `MOTION_EASE`. `"low"` writes the last keyframe and resolves. `"med"` uses opacity 0→1 frames and zero delays. `"high"` uses the given keyframes and `staggerDelays`. Elements with `offsetParent === null` are skipped. `cleanup: true` uses `fill: "backwards"` and cancels every animation after the last one finishes (default `false`: `fill: "both"`, animations stay).
- `createAnchoredExpand`: `level` defaults to `defaultLevel`. `"low"` writes open/close geometry and opacity and settles. `"med"` writes geometry immediately and fades opacity over `timing.reducedMs` (default 150) with easing `"linear"`. `"high"` runs the shape/panel/content timing. `retarget` uses `SPRING_SMOOTH`.
- `resolveViewSlideMode(level, kind)`: `"low"` → `"none"`, `"med"` → `"crossfade"`, `"high"` → `"cover"` when `kind` is `"layer"`, otherwise `"push"`. It does not read the media query; pass `defaultLevel()` if you want that.
- `createListReorder`: `durationMs` `LIST_REORDER_MS` (250), `easing` `LIST_REORDER_EASING`. `isEnabled` defaults to true. `isReduced` defaults to `() => defaultLevel() !== "high"`. A passed `isReduced` replaces that. `isSuppressed` defaults to false. While `isReduced()` or not enabled, sync drops the baseline and does not animate. `"med"` and `"low"` both count as reduced.
- `createLayoutGrow`: `axis` `"block"`, `observe` true, `durationMs` `LAYOUT_GROW_MS` (250). `isEnabled` defaults to `() => defaultLevel() === "high"`. A passed `isEnabled` replaces that. When it is false, or the duration is 0, `play` snaps and the observer rebases. `"med"` and `"low"` snap.
- `createListShift`: `observe` true, `durationMs` `LIST_SHIFT_MS` (250), `easing` `LIST_SHIFT_EASING`. `isEnabled` defaults to `() => defaultLevel() === "high"`. A passed `isEnabled` replaces that. When it is false, or the duration is 0, `play` rebases and does not FLIP. `"med"` and `"low"` rebase.
- `createOffsetDrag`: a passed `prefersReducedMotion` decides reduced settle. Omitting it uses `defaultLevel() !== "high"`. When that is true, `settleTo` without an explicit duration uses 0 instead of `MOTION_SETTLE_MS` (250). `"med"` and `"low"` both settle in 0. `lockPx` / `lockRatio` / wheel timings default to the exported `DRAG_*` and `WHEEL_*` constants.
- `createOverscrollBounce`: `coeff` defaults to `OVERSCROLL_COEFF`. `getDurationMs` defaults to 0 unless `defaultLevel()` is `"high"`, then `OVERSCROLL_SPRING_MAX_MS` (500). A passed `getDurationMs` replaces that. A cap `<= 0` paints rest immediately. `"med"` and `"low"` use 0.
- `tween` requires `from`, `to`, `durationMs`, and `onUpdate`. `easing` defaults to `easeOutCubic`. `durationMs <= 0` writes `to` and resolves.
- `createCancelGroup()` starts empty. `animateFrom` / `createPropertyTrack` take the element you pass; they do not read reduced motion.
- Spring presets: `SPRING_SMOOTH` bounce 0, `SPRING_SNAPPY` bounce 0.15, `SPRING_BOUNCY` bounce 0.3, each `duration` 0.5. `springEasing` `samples` defaults to 40. Omitted `durationMs` is the simulated settle time. If `linear()` easing is unsupported, `easing` falls back to `options.fallback` or `MOTION_EASE`.
- `playElementFlight` requires `host`, `from`, `to`, and `content`. `arcPx` defaults to `ELEMENT_FLIGHT_ARC_PX` (40). `durationMs` defaults to `ELEMENT_FLIGHT_MS` (420). `easing` defaults to `ELEMENT_FLIGHT_EASING` (`MOTION_SPRING_EASE`). A passed `0` is kept. `hideTarget` and `landPulse` default to true. `level` defaults to `defaultLevel` and is read once. `"high"` flies a glyph and resolves `done` when that flight ends, before the land pulse. `"med"` fades `to` from opacity 0 to 1 over `ELEMENT_FLIGHT_REDUCED_MS` (150), linear, with no ghost and no pulse. `"low"` resolves `true` and writes nothing. The return is always a `Playback`. The target rectangle is read once. The ghost is `position: fixed` on `host`, with the glyph centered in the box. A transformed host offsets the landing, as it does for `playSendFlight`. A later call for the same target cancels the flight already running, including a `"low"` call, which otherwise writes nothing. A cloned node drops its `id` and every `id` inside it.
- `playPresencePop` reads `level` once. Omitted `level` calls `defaultLevel()`. `"high"` scales and fades over `durationMs` (default `PRESENCE_POP_MS`, 200) with `easing` (default `PRESENCE_POP_EASING`). `"med"` fades opacity only over `durationMs` (default `PRESENCE_POP_REDUCED_MS`, 150), linear, and ignores `easing`. `"low"` uses the high frames at duration 0 and ignores `durationMs` and `easing`. `playDigitFlip` does not read `level`.

Exports other than the ones named in this section and in Reduced motion do not read `prefers-reduced-motion`.

## Reduced motion

With no source, `prefers-reduced-motion: reduce` changes `defaultLevel()` from `"high"` to `"med"`. It does not select `"low"`. A source level replaces that for every caller that omits its motion option.

| caller | `"med"` (the OS reduced default) | `"low"` |
| --- | --- | --- |
| `createFade` | resolved opacity duration, no offset | duration 0 |
| `createLoadingReveal` | `delayMs` and `minVisibleMs` unchanged; every fade `reducedMs` (150) linear | same timers, fades duration 0 (instant swap) |
| `createCrossfade` | opacity crossfade `reducedMs` (120) linear, width snaps, `widthDelayMs` ignored | instant swap, `widthDelayMs` ignored |
| `createPopover` | opacity animates, transform duration 0 | both durations 0 |
| `playStagger` | opacity frames, no stagger delay | snaps to the last keyframe |
| `playShake` | opacity dip to 0.55 and back, 150ms, no movement | nothing, `done` true |
| `createAnchoredExpand` | geometry snaps, opacity fades 150ms linear | geometry and opacity snap |
| `resolveViewSlideMode` | `"crossfade"` | `"none"` |
| `createListReorder` | no FLIP; baseline dropped | same; both are not `"high"` |
| `createLayoutGrow` | snap | snap |
| `createListShift` | rebase, no FLIP | rebase, no FLIP |
| `createOffsetDrag` | settle duration 0 | settle duration 0 |
| `createOverscrollBounce` | settle duration 0 | settle duration 0 |
| `playElementFlight` | opacity fade 150ms linear, no ghost, no arc, no pulse | settles, no writes |
| `playPresencePop` | opacity only, 150ms linear | high frames at duration 0 |

`createListReorder`, `createLayoutGrow`, `createListShift`, `createOffsetDrag`, and `createOverscrollBounce` follow `defaultLevel` when their motion option is omitted. A passed `isReduced`, `isEnabled`, `prefersReducedMotion`, or `getDurationMs` replaces that default. A source `"low"` reaches them through `defaultLevel` and counts as not `"high"`, the same as `"med"`. With no source, `defaultLevel` is `"med"` or `"high"`. `createCrossfade` reads `level` on each `show`. Omitting `level` uses `defaultLevel`. `"med"` and `"low"` do not do the same thing there: `"med"` still crossfades opacity, `"low"` snaps. Both ignore `widthDelayMs`.

## Rules

- Do call `setLevelSource(() => motion.get())` or `setLevelSource(() => motion.stored)` when the app stores a level on `createMotionPreference`. Omitted motion options follow that callback. `get()` returns the stored level when one is set, and the OS level when nothing is stored. A `null` `stored` still follows the OS. Call `setLevelSource(null)` to drop the source, including between server requests.
- Do pass `level: defaultLevel` (or `motion.get`) into primitives that take `level` when the screen should follow that same default.
- Do cancel a `Playback` you are replacing. `done` resolves `false` when cancelled, `true` when it finishes.
- Don't treat `"med"` as "no motion". Opacity and crossfades still run. `createCrossfade` at `"med"` crossfades opacity and snaps width. `"low"` is the instant swap.
- Don't assume every primitive reads `prefersReducedMotion()`. Most timing helpers (`playRipple`, `playDigitFlip`, `createDock`, `createSpoiler`, `createSwipeReveal`, `createStackLayer`, `playScrollTween`, `playSendFlight`, `createPinchZoom`) use their duration constants unless you pass a shorter `durationMs`.
- Don't fly a glyph with `playSharedElement`. Use `playElementFlight`.
- Do pass the first visible key as `active` on `createCrossfade`. Construction paints it with no transition. A deep link passes that key as `active`.
- Don't pass `durationMs` to change the outgoing crossfade. At `"high"` that fade is `CROSSFADE_OUT_MS` (100). `durationMs` is only the incoming fade.
- Don't expect `widthDelayMs` below `"high"`. `"med"` snaps the width and `"low"` swaps. `show` takes the key only.
- Do set `max-inline-size: 100%` on a `createCrossfade` cell in a fixed-size grid track, or size that track `auto` / `max-content`.
- Do set `flex-shrink: 0` on a flex cell. A shrinkable flex cell dips on the first frame. Do not stretch a flex cell.
- Do set `max-inline-size: 100%`, `overflow: hidden`, and `text-overflow: ellipsis` on the item when the cell has `max-inline-size`. Without `max-inline-size: 100%` the text hard-clips.
- Don't call `resolve` late to "avoid a flash": call it as soon as the data is there. If the placeholder has not shown, nothing is ever mounted; if it has, `createLoadingReveal` holds the swap for `minVisibleMs` by itself.
- Don't expect `createFade` `offset` below `"high"`, or when both axes are 0. `"med"` fades opacity and leaves `translate` alone. `"low"` snaps opacity and does not write `translate`.
- Don't expect `createCrossfade` `destroy` to keep inactive items hidden. It clears the opacity, `aria-hidden`, `inert`, and positioning it wrote on every item.

## Examples

### fade

```ts
import { createFade } from "@yorozu/animations"

let el = document.createElement("button")
let fade = createFade(el, {
    durationMs: (level, direction) => {
        if (level !== "high") return 120
        return direction === "in" ? 160 : 120
    },
    offset: { x: -6, y: 0 },
})
fade.setVisible(true)
```

### loading reveal

```ts
import { createLoadingReveal } from "@yorozu/animations"

let reveal = createLoadingReveal({
    content: historyEl,
    mountPlaceholder: () => {
        let el = skeletonEl.cloneNode(true) as HTMLElement
        host.prepend(el)
        return el
    },
})
reveal.start()
let history = await loadHistory()
await reveal.resolve(() => renderHistory(historyEl, history)).done
```

### crossfade

```ts
import { createCrossfade } from "@yorozu/animations"

let cell = document.createElement("div")
let chats = document.createElement("span")
let archive = document.createElement("span")
chats.textContent = "Chats"
archive.textContent = "Archive"
cell.append(chats, archive)

let titles = createCrossfade({
    cell,
    items: { chats, archive },
    active: "chats",
    widthDelayMs: (from, to) => (from === "archive" && to === "chats" ? 40 : 0),
})
titles.show("archive")
```

### popover

```ts
import { createPopover } from "@yorozu/animations"

let pop = createPopover()
let el = document.createElement("div")
pop.playOpen(el)
```

### stagger

```ts
import { playStagger } from "@yorozu/animations"

playStagger([document.createElement("div")], [{ opacity: "0" }, { opacity: "1" }], { durationMs: 200 })
```

### anchored expand

```ts
import { createAnchoredExpand } from "@yorozu/animations"

let shell = document.createElement("div")
let expand = createAnchoredExpand({
    shell,
    getTargetWidth: () => 320,
})
expand.open()
```

### view slide

```ts
import { createViewSlide, resolveViewSlideMode, defaultLevel } from "@yorozu/animations"

let slide = createViewSlide({
    getMode: () => resolveViewSlideMode(defaultLevel(), "stack"),
    getDirection: () => "forward",
})
void slide
```

### list reorder

```ts
import { createListReorder } from "@yorozu/animations"

let reorder = createListReorder({
    getItemHeight: () => 32,
    getKey: (item: { id: string }) => item.id,
})
reorder.sync([{ id: "a" }])
```

### offset drag

```ts
import { createOffsetDrag } from "@yorozu/animations"

let drag = createOffsetDrag({
    getEnabled: () => true,
})
void drag.offsetX
```

### tween

```ts
import { tween } from "@yorozu/animations"

tween({ from: 0, to: 1, durationMs: 200, onUpdate: (value) => void value })
```

### property track

```ts
import { createPropertyTrack } from "@yorozu/animations"

let track = createPropertyTrack(document.createElement("div"))
track.to("opacity", "1", { durationMs: 200, from: "0" })
```

### shared element

```ts
import { playSharedElement } from "@yorozu/animations"

playSharedElement({
    host: document.body,
    from: { top: 0, left: 0, width: 40, height: 40 },
    to: { top: 10, left: 10, width: 200, height: 200 },
})
```

### element flight

```ts
import { playElementFlight } from "@yorozu/animations"

let chip = document.createElement("span")
playElementFlight({
    host: document.body,
    from: { top: 0, left: 0, width: 32, height: 32 },
    to: chip,
    content: "❤",
})
```

### other controllers

```ts
import {
    createCancelGroup,
    createDock,
    createHeavyAnimationLock,
    createLayoutGrow,
    createLayoutSizeTween,
    createListShift,
    createMotionPreference,
    createOverscrollBounce,
    createPinchZoom,
    createSlidingIndicator,
    createSpoiler,
    createStackLayer,
    createSwipeReveal,
    playDigitFlip,
    playPresencePop,
    playRipple,
    playScrollTween,
    playSendFlight,
    playShake,
    setLevelSource,
} from "@yorozu/animations"

let motion = createMotionPreference()
setLevelSource(() => motion.get())

createCancelGroup()
createHeavyAnimationLock()
createStackLayer()
createDock({ getMode: () => "slide" })
createLayoutGrow({ el: document.createElement("div") })
createLayoutSizeTween({
    readPx: () => 0,
    writePx: () => {},
    applyRest: () => {},
})
createListShift({ root: document.createElement("div") })
createSpoiler(document.createElement("div"), { revealed: () => false })
createSwipeReveal(document.createElement("div"), { onCommit: () => {} })
createSlidingIndicator({
    getTrack: () => null,
    getIndicator: () => null,
    getActive: () => null,
})
createPinchZoom({
    getEl: () => null,
    getLayout: () => ({ width: 1, height: 1 }),
    getViewport: () => ({ width: 1, height: 1 }),
})
createOverscrollBounce(document.createElement("div"), document.createElement("div"))
playDigitFlip(document.createElement("div"))
playPresencePop(document.createElement("div"))
playRipple(document.createElement("div"), { x: 0, y: 0 })
playScrollTween(document.createElement("div"), { top: 0 })
playSendFlight({
    host: document.body,
    from: { top: 0, left: 0, width: 8, height: 8 },
    to: { top: 20, left: 20, width: 8, height: 8 },
})
```
