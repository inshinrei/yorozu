import {
    canAnimateFull,
    createPropertyTrack,
    defaultLevel,
    MOTION_EASE,
    type AnimationLevel,
    type Playback,
} from "@yorozu/animations"
import { bindHistoryLayer, type HistoryLayer } from "@yorozu/context-menu"
import { firstFocusable, trapTab } from "./focus"
import { growFromRect, shrinkToRect } from "./grow-from-rect"
import { ISLAND_HISTORY_STATE, ISLAND_OPEN_MS, nextIslandPhase, type IslandPhase } from "./phase"
import {
    ACTION_ISLAND_BOTTOM_DOCK_PX,
    placeActionIsland,
    type ActionIslandMode,
    type PlaceActionIslandResult,
} from "./place-action"

export type ActionIslandCloseReason = "escape" | "outside" | "button" | "history" | "submit" | "api"

export type ActionIslandConfig = {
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

export type ActionIsland = {
    readonly mode: ActionIslandMode
    readonly phase: IslandPhase
    relayout(): void
    close(reason?: ActionIslandCloseReason, opts?: { force?: boolean }): Playback
    reopen(): Playback
    destroy(): void
}

const SOURCE_TILE_PX: number = 40
const DEFAULT_RADIUS_PX: number = 20
const CLICK_SWALLOW_MS: number = 400
const DISCARD_REASONS: ReadonlySet<ActionIslandCloseReason> = new Set(["escape", "outside", "button", "history"])

type LiveActionIsland = {
    destroy: () => void
    invoker: HTMLElement | null
}

let liveActionIsland = new WeakMap<HTMLElement, LiveActionIsland>()

function invokerOutside(el: HTMLElement, node: EventTarget | null): HTMLElement | null {
    if (!(node instanceof HTMLElement)) return null
    if (node === el || el.contains(node)) return null
    return node
}

function settledPlayback(ran: boolean): Playback {
    return {
        done: Promise.resolve(ran),
        cancel() {},
    }
}

function isNodeIn(el: HTMLElement, node: EventTarget | Node | null): boolean {
    return node instanceof Node && el.contains(node)
}

function radiusOf(el: HTMLElement): number {
    let n = Number.parseFloat(getComputedStyle(el).borderTopLeftRadius)
    return Number.isFinite(n) && n > 0 ? n : DEFAULT_RADIUS_PX
}

export function createActionIsland(config: ActionIslandConfig): ActionIsland {
    let el = config.el
    let previous = liveActionIsland.get(el)
    let inherited = previous == null ? null : invokerOutside(el, previous.invoker)
    previous?.destroy()
    let point = { x: config.point.x, y: config.point.y }
    let width = config.width
    let level = config.level ?? defaultLevel
    let historyOpt = config.history !== false
    let useCatcher = config.catcher !== false
    let onClose = config.onClose
    let invoker: HTMLElement | null
    if (config.invoker !== undefined) invoker = config.invoker
    else invoker = invokerOutside(el, document.activeElement) ?? inherited

    if (!el.getAttribute("role")) {
        el.setAttribute("role", "dialog")
        el.setAttribute("aria-modal", "true")
    }
    if (config.labelledBy) {
        el.setAttribute("aria-labelledby", config.labelledBy)
        el.removeAttribute("aria-label")
    } else if (!el.hasAttribute("aria-labelledby") && config.label != null) {
        el.setAttribute("aria-label", config.label)
    }

    let phase: IslandPhase = "closed"
    let mode: ActionIslandMode | null = null
    let closeReason: ActionIslandCloseReason = "api"
    let current: Playback | null = null
    let historyLayer: HistoryLayer | null = null
    let catcher: HTMLElement | null = null
    let swallowClick: ((event: Event) => void) | null = null
    let swallowTimer = 0
    let destroyed = false
    let bound = false

    function sourceRect(): DOMRect {
        let source = config.source
        if (typeof source === "function") {
            let live = source()
            if (live) return live
        } else if (source) {
            return source
        }
        let half = SOURCE_TILE_PX / 2
        return new DOMRect(point.x - half, point.y - half, SOURCE_TILE_PX, SOURCE_TILE_PX)
    }

    function place(): PlaceActionIslandResult {
        return placeActionIsland({
            point,
            width,
            height: config.height(),
            viewportWidth: window.innerWidth,
            viewportHeight: window.innerHeight,
            minHeight: config.minHeight,
            prevMode: mode ?? undefined,
        })
    }

    function applyPlace(placed: PlaceActionIslandResult): void {
        el.style.left = `${placed.left}px`
        el.style.width = `${placed.width}px`
        el.style.height = `${placed.height}px`
        el.style.maxHeight = "none"
        if (placed.top != null) {
            el.style.top = `${placed.top}px`
            el.style.bottom = "auto"
        } else {
            el.style.top = "auto"
            el.style.bottom = `${placed.bottom ?? ACTION_ISLAND_BOTTOM_DOCK_PX}px`
        }
        mode = placed.mode
        el.dataset.mode = placed.mode
    }

    function animateBelowToDocked(oldTop: number): void {
        let dy = oldTop - el.getBoundingClientRect().top
        if (dy === 0) return
        if (!canAnimateFull(level())) {
            el.style.translate = "0px 0px"
            return
        }
        createPropertyTrack(el).to("translate", "0px 0px", {
            durationMs: ISLAND_OPEN_MS,
            easing: MOTION_EASE,
            from: `0px ${dy}px`,
        })
    }

    function focusInitial(): void {
        let target = config.initialFocus?.() ?? firstFocusable(el)
        target?.focus({ preventScroll: true })
    }

    function armHistory(): void {
        if (!historyOpt || historyLayer) return
        historyLayer = bindHistoryLayer({
            onBack: () => {
                historyLayer = null
                if (shouldPrompt("history")) {
                    config.onDiscardPrompt?.()
                    armHistory()
                    return
                }
                close("history")
            },
            state: ISLAND_HISTORY_STATE,
        })
    }

    function releaseHistory(): void {
        let layer = historyLayer
        historyLayer = null
        if (!layer || closeReason === "history") return
        layer.release()
    }

    function mountCatcher(): void {
        if (!useCatcher || catcher) return
        let node = document.createElement("div")
        node.dataset.yorozuIslandCatcher = ""
        node.setAttribute("aria-hidden", "true")
        node.style.position = "fixed"
        node.style.inset = "0"
        let z = Number.parseInt(getComputedStyle(el).zIndex, 10)
        if (Number.isFinite(z)) node.style.zIndex = String(z - 1)
        if (el.parentNode) el.before(node)
        else document.body.append(node)
        node.addEventListener("pointerdown", onCatcherPointerDown)
        catcher = node
    }

    function removeCatcher(): void {
        let node = catcher
        catcher = null
        if (!node) return
        node.removeEventListener("pointerdown", onCatcherPointerDown)
        node.remove()
    }

    function armClickSwallow(): void {
        if (swallowClick) return
        let onClick = (event: Event): void => {
            event.preventDefault()
            event.stopPropagation()
            dropClickSwallow()
        }
        swallowClick = onClick
        document.addEventListener("click", onClick, true)
        swallowTimer = window.setTimeout(dropClickSwallow, CLICK_SWALLOW_MS)
    }

    function dropClickSwallow(): void {
        if (swallowTimer) {
            window.clearTimeout(swallowTimer)
            swallowTimer = 0
        }
        if (!swallowClick) return
        document.removeEventListener("click", swallowClick, true)
        swallowClick = null
    }

    function clearInlineStyles(): void {
        el.style.opacity = ""
        el.style.translate = ""
        el.style.clipPath = ""
        el.style.left = ""
        el.style.top = ""
        el.style.bottom = ""
        el.style.width = ""
        el.style.height = ""
        el.style.maxHeight = ""
        el.style.pointerEvents = ""
    }

    function unbind(): void {
        if (!bound) return
        bound = false
        document.removeEventListener("keydown", onKeyDown)
        window.removeEventListener("resize", relayout)
        removeCatcher()
    }

    function enter(next: IslandPhase): void {
        let prev = phase
        if (next === prev) return
        phase = next
        el.dataset.phase = next

        if (next === "opening") {
            armHistory()
            mountCatcher()
            focusInitial()
        }

        if (next === "closing") {
            el.style.pointerEvents = "none"
        }

        if (next === "closed") {
            releaseHistory()
            removeCatcher()
            if (closeReason !== "submit" && invoker?.isConnected) {
                invoker.focus({ preventScroll: true })
            }
            onClose?.(closeReason)
            unbind()
        }
    }

    function watch(playback: Playback): Playback {
        current = playback
        void playback.done.then((ran) => {
            if (!ran || destroyed || current !== playback) return
            enter(nextIslandPhase(phase, "settled"))
        })
        return playback
    }

    function shouldPrompt(reason: ActionIslandCloseReason, force?: boolean): boolean {
        if (force) return false
        if (!DISCARD_REASONS.has(reason)) return false
        return config.isDirty?.() === true
    }

    function close(reason: ActionIslandCloseReason = "api", opts?: { force?: boolean }): Playback {
        if (destroyed) return settledPlayback(false)
        if (phase === "closing" || phase === "closed") {
            return current ?? settledPlayback(true)
        }
        if (shouldPrompt(reason, opts?.force)) {
            config.onDiscardPrompt?.()
            return settledPlayback(false)
        }
        current?.cancel()
        closeReason = reason
        enter(nextIslandPhase(phase, "close"))
        return watch(
            shrinkToRect(el, {
                to: sourceRect(),
                radiusFrom: radiusOf(el),
                level,
            }),
        )
    }

    function bind(): void {
        if (bound || destroyed) return
        bound = true
        document.addEventListener("keydown", onKeyDown)
        window.addEventListener("resize", relayout)
    }

    function reopen(): Playback {
        if (destroyed) return settledPlayback(false)
        if (phase === "opening" || phase === "open") return current ?? settledPlayback(true)
        closeReason = "api"
        el.style.pointerEvents = ""
        bind()
        enter(nextIslandPhase(phase, "open"))
        return watch(
            growFromRect(el, {
                from: sourceRect(),
                radiusTo: radiusOf(el),
                level,
            }),
        )
    }

    function relayout(): void {
        if (destroyed || phase === "closed" || phase === "closing") return
        let prevMode = mode
        let oldTop = el.getBoundingClientRect().top
        applyPlace(place())
        if (prevMode === "below" && mode === "docked" && phase === "open") {
            animateBelowToDocked(oldTop)
        }
    }

    function onKeyDown(event: KeyboardEvent): void {
        if (destroyed) return
        if (phase !== "opening" && phase !== "open") return
        if (event.key === "Escape") {
            if (event.isComposing || event.keyCode === 229) return
            if (event.defaultPrevented) return
            event.preventDefault()
            close("escape")
            return
        }
        if (event.key !== "Tab") return
        if (isNodeIn(el, event.target) || isNodeIn(el, document.activeElement)) {
            trapTab(el, event)
        }
    }

    function onCatcherPointerDown(event: PointerEvent): void {
        event.preventDefault()
        event.stopPropagation()
        if (destroyed) return
        if (phase !== "opening" && phase !== "open") return
        if (shouldPrompt("outside")) {
            config.onDiscardPrompt?.()
            return
        }
        armClickSwallow()
        close("outside")
    }

    function destroy(): void {
        if (destroyed) return
        destroyed = true
        if (liveActionIsland.get(el) === live) liveActionIsland.delete(el)
        current?.cancel()
        current = null
        clearInlineStyles()
        if (historyLayer && closeReason !== "history") historyLayer.release()
        historyLayer = null
        unbind()
        dropClickSwallow()
        phase = "closed"
        el.dataset.phase = "closed"
    }

    let live: LiveActionIsland = {
        destroy,
        invoker,
    }
    liveActionIsland.set(el, live)
    applyPlace(place())
    bind()
    enter(nextIslandPhase(phase, "open"))
    watch(
        growFromRect(el, {
            from: sourceRect(),
            radiusTo: radiusOf(el),
            level,
        }),
    )

    return {
        get mode(): ActionIslandMode {
            return mode ?? "below"
        },
        get phase(): IslandPhase {
            return phase
        },
        relayout,
        close,
        reopen,
        destroy,
    }
}
