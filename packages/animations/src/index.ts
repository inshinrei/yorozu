export type { AttachHandle, Key, Playback } from "./core/types"
export type { CancelGroup } from "./core/cancel-group"
export { createCancelGroup } from "./core/cancel-group"
export type { PropertyTrack, PropertyTweenOptions } from "./property-track/track"
export { animateFrom, createPropertyTrack } from "./property-track/track"
export type { SpringEasing, SpringParams } from "./spring/spring"
export {
    springEasing,
    clampLinearOvershoot,
    normalizeLinearEnd,
    SPRING_SMOOTH,
    SPRING_SNAPPY,
    SPRING_BOUNCY,
} from "./spring/spring"
export { prefersReducedMotion } from "./core/reduced-motion"
export type { MotionPreference } from "./core/motion-preference"
export { createMotionPreference, watchReducedMotion } from "./core/motion-preference"
export { staggerDelays, playStagger } from "./stagger/stagger"
export type {
    AnchoredAlign,
    AnchoredExpand,
    AnchoredExpandConfig,
    AnchoredExpandEasing,
    AnchoredExpandPhase,
    AnchoredExpandTiming,
    AnchoredExpandTimingInput,
} from "./anchored-expand/expand"
export { createAnchoredExpand } from "./anchored-expand/expand"
export { dualRaf } from "./core/raf"
export { onAnimationFrame } from "./core/frame"
export { queueMeasure, queueMutate, queueMeasureAfterMutate, flushDomSchedule } from "./core/dom-schedule"
export type { AnimationLevel } from "./core/level"
export {
    ANIMATION_LEVELS,
    DEFAULT_ANIMATION_LEVEL,
    isAnimationLevel,
    parseAnimationLevel,
    defaultAnimationLevel,
    defaultLevel,
    setLevelSource,
    cycleAnimationLevel,
    canAnimate,
    canAnimateFull,
    pickAnimationLevelFromRatio,
    stepAnimationLevel,
} from "./core/level"
export type { TweenOptions } from "./core/tween"
export { easeOutCubic, lerp, tween } from "./core/tween"
export type { HeavyLockLevel, HeavyAnimationLock } from "./core/heavy-lock"
export { DEFAULT_HEAVY_LOCK_TIMEOUT_MS, createHeavyAnimationLock } from "./core/heavy-lock"
export type { LayoutSizeTween } from "./core/layout-size"
export { createLayoutSizeTween } from "./core/layout-size"
export type { LayoutGrow, LayoutGrowAxis } from "./layout-grow/grow"
export { LAYOUT_GROW_MS, LAYOUT_GROW_EPSILON_PX, createLayoutGrow } from "./layout-grow/grow"
export type { AnchoredGrow, AnchoredGrowAxis, AnchoredGrowPin, AnchoredGrowRunOptions } from "./anchored-grow/grow"
export { ANCHORED_GROW_MS, ANCHORED_GROW_EASING, createAnchoredGrow } from "./anchored-grow/grow"
export type { ListShift } from "./list-shift/shift"
export { LIST_SHIFT_MS, LIST_SHIFT_EASING, LIST_SHIFT_EPSILON_PX, createListShift } from "./list-shift/shift"
export {
    MOTION_UI_MS,
    MOTION_SETTLE_MS,
    MOTION_NAV_MS,
    MOTION_MODAL_MS,
    MOTION_EASE,
    MOTION_EASE_OUT,
    MOTION_EASE_IN,
    MOTION_SPRING_EASE,
    MOTION_HERO_EASE,
} from "./core/motion-timing"

export type { Rect, Size, Insets, ObjectFit } from "./rect/types"
export { fitContain, centerFitInViewport } from "./rect/fit"
export type { Flight, OpenFlightOpts, CloseFlightOpts } from "./shared-element/math"
export {
    uncoverByAspect,
    computeFlight,
    resolveNaturalSize,
    computeOpenFlight,
    computeCloseFlight,
    isRectFullyVisibleIn,
    isRectInViewport,
    offViewportLandingRect,
} from "./shared-element/math"
export type { SharedElementSeed, SharedElementPlayOptions, SharedElementController } from "./shared-element/player"
export {
    SHARED_ELEMENT_MS,
    SHARED_ELEMENT_EASING,
    SHARED_ELEMENT_END_MS,
    createSharedElement,
    playSharedElement,
} from "./shared-element/player"

export type {
    SlideDirection,
    ViewSlideMode,
    CoverMotion,
    ViewSlideKind,
    ViewSlideMountPolicy,
    PanelRole,
    SlidePanelState,
    SlideTransforms,
} from "./view-slide/transforms"
export {
    VIEW_SLIDE_FADE_OFFSET,
    VIEW_SLIDE_MS,
    VIEW_SLIDE_EASING,
    VIEW_SLIDE_COVER_MS,
    VIEW_SLIDE_COVER_EASING,
    VIEW_SLIDE_ZOOM_MS,
    VIEW_SLIDE_ZOOM_EASING,
    VIEW_SLIDE_REVEAL_MS,
    VIEW_SLIDE_REVEAL_EASING,
    slideDirectionByIndex,
    resolveViewSlideMode,
    viewSlideDurationMs,
    viewSlideEasing,
    viewSlideTransforms,
} from "./view-slide/transforms"
export type { ViewSlideConfig, ViewSlide } from "./view-slide/session"
export { VIEW_SLIDE_SETTLE_SLACK_MS, createViewSlide } from "./view-slide/session"

export type { SlidingIndicator, SlidingIndicatorOptions } from "./sliding-indicator/indicator"
export { INDICATOR_MS, INDICATOR_EASING, createSlidingIndicator } from "./sliding-indicator/indicator"

export type { ReorderAnimKind, OrderDiffByKey } from "./list-reorder/classify"
export { buildOrderDiff, classifyReorderAnim } from "./list-reorder/classify"
export type { ListReorder, ListReorderSyncOptions } from "./list-reorder/reorder"
export {
    LIST_REORDER_MS,
    LIST_REORDER_EASING,
    LIST_REORDER_EPSILON_PX,
    createListReorder,
} from "./list-reorder/reorder"

export type { LoadingReveal, LoadingRevealOptions, LoadingRevealState } from "./loading-reveal/loading-reveal"
export {
    LOADING_REVEAL_DELAY_MS,
    LOADING_REVEAL_FADE_IN_MS,
    LOADING_REVEAL_MIN_VISIBLE_MS,
    LOADING_REVEAL_MS,
    LOADING_REVEAL_REDUCED_MS,
    LOADING_REVEAL_EASING,
    createLoadingReveal,
} from "./loading-reveal/loading-reveal"
export type { Fade, FadeOptions } from "./fade/fade"
export { FADE_MS, FADE_EASING, createFade } from "./fade/fade"
export type { Crossfade, CrossfadeOptions } from "./crossfade/crossfade"
export {
    CROSSFADE_EASING,
    CROSSFADE_IN_MS,
    CROSSFADE_OUT_MS,
    CROSSFADE_REDUCED_MS,
    CROSSFADE_STAGGER_MS,
    CROSSFADE_WIDTH_EASING,
    CROSSFADE_WIDTH_MS,
    createCrossfade,
} from "./crossfade/crossfade"

export type {
    StackAxis,
    StackLayer,
    StackLayerConfig,
    StackLayerFrame,
    StackLayerFrameOptions,
    StackLayerSetOptions,
} from "./stack-layer/layer"
export {
    STACK_LAYER_EASING,
    STACK_LAYER_MAX_BEHIND,
    STACK_LAYER_MS,
    STACK_LAYER_OFFSET_PX,
    STACK_LAYER_OPACITY_STEP,
    STACK_LAYER_SCALE_STEP,
    createStackLayer,
    stackLayerFrame,
} from "./stack-layer/layer"

export type { Dock, DockConfig, DockEdge, DockHandle, DockMode, DockPanelState, DockTransforms } from "./dock/dock"
export { DOCK_EASING, DOCK_FADE_OFFSET, DOCK_MS, createDock, dockTransforms } from "./dock/dock"

export type { Popover, PopoverConfig, PopoverPlayOptions } from "./popover/popover"
export { POPOVER_EASING, POPOVER_MS, POPOVER_ORIGIN, POPOVER_SCALE, createPopover } from "./popover/popover"

export type { DigitSlot } from "./digit-flip/slots"
export {
    DIGIT_FLIP_MS,
    MAX_SIMULTANEOUS_DIGIT_FLIPS,
    buildDigitSlots,
    formatCounterText,
    scheduleDigitFlip,
    shouldPresencePop,
} from "./digit-flip/slots"
export type { PresencePopOptions } from "./digit-flip/play"
export {
    DIGIT_FLIP_EASING,
    PRESENCE_POP_EASING,
    PRESENCE_POP_MS,
    PRESENCE_POP_REDUCED_MS,
    playDigitFlip,
    playPresencePop,
} from "./digit-flip/play"

export type { SendFlightOptions } from "./send-flight/flight"
export { SEND_FLIGHT_EASING, SEND_FLIGHT_MS, playSendFlight } from "./send-flight/flight"

export type { ElementFlightOptions } from "./element-flight/play"
export {
    ELEMENT_FLIGHT_ARC_PX,
    ELEMENT_FLIGHT_EASING,
    ELEMENT_FLIGHT_LAND_MS,
    ELEMENT_FLIGHT_MS,
    ELEMENT_FLIGHT_REDUCED_MS,
    playElementFlight,
} from "./element-flight/play"

export type { SurfaceMorphOptions } from "./surface-morph/play"
export {
    SURFACE_MORPH_MS,
    SURFACE_MORPH_REDUCED_MS,
    SURFACE_MORPH_STAGGER_MS,
    playSurfaceMorph,
} from "./surface-morph/play"

export type { SwipeReveal, SwipeRevealOptions } from "./swipe-reveal/swipe"
export {
    SWIPE_MAX,
    SWIPE_THRESHOLD,
    SWIPE_TWEEN_MS,
    createSwipeReveal,
    rubberSwipeOffset,
    shouldCommitSwipe,
} from "./swipe-reveal/swipe"

export type { DragAxis } from "./offset-drag/math"
export { DRAG_LOCK_PX, DRAG_LOCK_RATIO, resolveDragAxis, projectDragOffset } from "./offset-drag/math"
export {
    WHEEL_QUIET_PX,
    WHEEL_RELEASE_MS,
    WHEEL_COOLDOWN_MS,
    WHEEL_MOMENTUM_DT_MS,
    WHEEL_MOMENTUM_ACCEL_MIN,
    WHEEL_MOMENTUM_ACCEL_MAX,
    WHEEL_MOMENTUM_PEAK_PX,
    WHEEL_MOMENTUM_WINDOW,
} from "./offset-drag/wheel-session"
export type { OffsetDrag, OffsetDragConfig, OffsetDragRelease } from "./offset-drag/session"
export { createOffsetDrag } from "./offset-drag/session"

export type { OverscrollBounce, OverscrollBounceOptions } from "./overscroll-bounce/session"
export { createOverscrollBounce } from "./overscroll-bounce/session"
export type { OverscrollMap } from "./overscroll-bounce/math"
export {
    OVERSCROLL_COEFF,
    OVERSCROLL_APPKIT_STIFFNESS,
    OVERSCROLL_SPRING_AMPLITUDE,
    OVERSCROLL_SPRING_PERIOD,
    OVERSCROLL_SPRING_RATE,
    OVERSCROLL_SPRING_DONE_PX,
    OVERSCROLL_SPRING_MIN_MS,
    OVERSCROLL_SPRING_MAX_MS,
    OVERSCROLL_SPRING_V_MAX,
    OVERSCROLL_VELOCITY_ZERO_MS,
    rubberBandOverscroll,
    rubberBandAppKit,
    elasticOverscrollAt,
    invertOverscrollVisual,
    overscrollVisual,
} from "./overscroll-bounce/math"

export type { ScrollTweenOptions } from "./scroll-tween/scroll"
export { SCROLL_TWEEN_MS, playScrollTween } from "./scroll-tween/scroll"

export type { ShakeAxis, ShakeOptions } from "./shake/shake"
export {
    SHAKE_EASING,
    SHAKE_MS,
    SHAKE_OFFSETS,
    SHAKE_REDUCED_MS,
    SHAKE_REDUCED_OPACITY,
    playShake,
} from "./shake/shake"

export type { RippleOptions } from "./ripple/ripple"
export { RIPPLE_COLOR, RIPPLE_EASING, RIPPLE_MS, RIPPLE_SIZE_PX, playRipple } from "./ripple/ripple"

export type { Point, Translate, ZoomState, PinchZoom, PinchZoomConfig } from "./pinch-zoom/pinch"
export {
    PINCH_MAX_SCALE,
    PINCH_MIN_SCALE,
    PINCH_WHEEL_FACTOR,
    boundTranslate,
    clampScale,
    createPinchZoom,
    maxTranslate,
    nextScaleFromWheel,
    resetZoom,
    zoomAtOrigin,
    zoomTransform,
} from "./pinch-zoom/pinch"

export { decodeWaveform, fitWaveform } from "./waveform/decode"

export type { Spoiler, SpoilerOptions } from "./spoiler/spoiler"
export { SPOILER_EASING, SPOILER_MS, createSpoiler } from "./spoiler/spoiler"
export type {
    ScrollAnchorAlign,
    ScrollAnchorPhase,
    ScrollToAnchorOptions,
    ScrollToAnchorPlayback,
} from "./scroll-anchor/anchor"
export { SCROLL_ANCHOR_SNAP_VIEWPORTS, anchorScrollTop, snapStart, playScrollToAnchor } from "./scroll-anchor/anchor"
export type { StickyPill, StickyPillMode, StickyPillOptions } from "./sticky-pill/sticky-pill"
export {
    STICKY_PILL_IDLE_MS,
    STICKY_PILL_ROLL_MS,
    activeSectionIndex,
    createStickyPill,
} from "./sticky-pill/sticky-pill"
