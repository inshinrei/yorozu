import type { AnimationLevel, Playback } from "@yorozu/animations"
import { bindHistoryLayer, type HistoryLayer } from "./history"
import { MENU_LONG_PRESS_SWALLOW_MS } from "./long-press"
import type { AboveAnchorPlacement } from "./place-above"
import { placeFixedMenu } from "./place-fixed"
import {
    MENU_POPOVER_CLOSE_EASING,
    MENU_POPOVER_CLOSE_MS,
    MENU_POPOVER_OPEN_EASING,
    MENU_POPOVER_OPEN_MS,
    createMenuPopover,
} from "./popover"

export type MenuCloseReason = "escape" | "outside" | "select" | "api" | "history"

export type PlacePointerOpts = {
    extraMinWidth?: number
    extraTopSpace?: number
    extraPaddingX?: number
    withMaxHeight?: boolean
    margin?: number
    applyMaxHeightStyle?: boolean
}

export type MenuSessionOpts = {
    onClose: (reason: MenuCloseReason) => void
    getDurationMs?: (kind: "open" | "close") => number
    nested?: boolean
    listenEsc?: boolean
    insideSelector?: string
    historyState?: Record<string, unknown>
    invoker?: HTMLElement | null
    swallowOutsideClick?: boolean
    scale?: number
    level?: () => AnimationLevel
    focusOnOpen?: boolean | (() => boolean)
    history?: boolean
}

export type MenuSession = {
    attach: (el: HTMLElement) => void
    placePointer: (anchor: { x: number; y: number }, opts?: PlacePointerOpts) => void
    placeAbove: (placed: AboveAnchorPlacement) => void
    close: (reason?: MenuCloseReason) => void
    destroy: () => void
}

type MenuEscapeLayer = (reason: MenuCloseReason) => void

const escapeStack: MenuEscapeLayer[] = []
let escapeListening = false

function onMenuEscapeKey(event: KeyboardEvent): void {
    if (event.isComposing || event.keyCode === 229) return
    if (event.key !== "Escape") return
    let top = escapeStack[escapeStack.length - 1]
    if (top == null) return
    event.preventDefault()
    event.stopPropagation()
    top("escape")
}

function pushMenuEscape(layer: MenuEscapeLayer): void {
    escapeStack.push(layer)
    if (escapeListening) return
    document.addEventListener("keydown", onMenuEscapeKey, true)
    escapeListening = true
}

function popMenuEscape(layer: MenuEscapeLayer): void {
    let i = escapeStack.lastIndexOf(layer)
    if (i < 0) return
    escapeStack.splice(i, 1)
    if (escapeStack.length > 0 || !escapeListening) return
    document.removeEventListener("keydown", onMenuEscapeKey, true)
    escapeListening = false
}

function armOutsideClickSwallow(): void {
    let dropped = false
    let timer: ReturnType<typeof setTimeout> | undefined
    let swallow = (event: MouseEvent): void => {
        event.preventDefault()
        event.stopPropagation()
        drop()
    }
    let drop = (): void => {
        if (dropped) return
        dropped = true
        document.removeEventListener("click", swallow, true)
        document.removeEventListener("pointerdown", drop, true)
        document.removeEventListener("pointercancel", drop, true)
        document.removeEventListener("contextmenu", drop, true)
        if (timer != null) clearTimeout(timer)
        timer = undefined
    }
    document.addEventListener("click", swallow, true)
    document.addEventListener("pointerdown", drop, true)
    document.addEventListener("pointercancel", drop, true)
    document.addEventListener("contextmenu", drop, true)
    timer = setTimeout(drop, MENU_LONG_PRESS_SWALLOW_MS)
}

export function createMenuSession(opts: MenuSessionOpts): MenuSession {
    let popover = createMenuPopover({ scale: opts.scale, level: opts.level })
    let el: HTMLElement | null = null
    let closing = false
    let currentPlayback: Playback | null = null
    let rafId: number | null = null
    let historyLayer: HistoryLayer | null = null
    let insideSelector = opts.insideSelector ?? "[data-yorozu-menu]"
    let invoker: HTMLElement | null = opts.invoker ?? null
    let stacked = false

    function durationFor(kind: "open" | "close"): number {
        let d = opts.getDurationMs?.(kind)
        if (d === 0) return 0
        if (typeof d === "number" && d > 0) return d
        return kind === "open" ? MENU_POPOVER_OPEN_MS : MENU_POPOVER_CLOSE_MS
    }

    function cancelRaf(): void {
        if (rafId == null) return
        cancelAnimationFrame(rafId)
        rafId = null
    }

    function pushStack(): void {
        if (opts.listenEsc === false || stacked) return
        pushMenuEscape(close)
        stacked = true
    }

    function popStack(): void {
        if (!stacked) return
        popMenuEscape(close)
        stacked = false
    }

    function resetClosing(): void {
        if (!closing) return
        currentPlayback?.cancel()
        currentPlayback = null
        closing = false
        pushStack()
    }

    function finishClose(): void {
        historyLayer?.release()
        historyLayer = null
    }

    function captureInvoker(): void {
        if (invoker != null) return
        let active = document.activeElement
        if (!(active instanceof HTMLElement)) return
        if (active === document.body) return
        if (el != null && (active === el || el.contains(active))) return
        invoker = active
    }

    function shouldFocusOnOpen(): boolean {
        let f = opts.focusOnOpen
        if (typeof f === "function") return f()
        return f !== false
    }

    function restoreInvoker(reason: MenuCloseReason, hadFocus: boolean): void {
        if (reason === "select") return
        if (!hadFocus && !shouldFocusOnOpen()) return
        if (invoker == null || !invoker.isConnected) return
        invoker.focus({ preventScroll: true })
    }

    function playOpen(origin: string): void {
        if (el == null) return
        captureInvoker()
        currentPlayback = popover.playOpen(el, {
            origin,
            durationMs: durationFor("open"),
            easing: MENU_POPOVER_OPEN_EASING,
        })
        if (shouldFocusOnOpen()) el.focus({ preventScroll: true })
    }

    function applyPointer(anchor: { x: number; y: number }, placeOpts?: PlacePointerOpts): void {
        if (el == null) return
        let placed = placeFixedMenu({
            anchorX: anchor.x,
            anchorY: anchor.y,
            menuWidth: el.offsetWidth,
            menuHeight: el.offsetHeight,
            viewportWidth: window.innerWidth,
            viewportHeight: window.innerHeight,
            margin: placeOpts?.margin,
            extraMinWidth: placeOpts?.extraMinWidth,
            extraTopSpace: placeOpts?.extraTopSpace,
            extraPaddingX: placeOpts?.extraPaddingX,
            withMaxHeight: placeOpts?.withMaxHeight,
        })
        el.style.left = `${placed.left}px`
        el.style.top = `${placed.top}px`
        el.style.right = "unset"
        el.style.bottom = "unset"
        if (placed.maxHeight != null) {
            el.style.setProperty("--yorozu-menu-max-height", `${placed.maxHeight}px`)
            if (placeOpts?.applyMaxHeightStyle !== false) {
                el.style.maxHeight = `${placed.maxHeight}px`
                el.style.overflow = "auto"
            }
        } else {
            el.style.removeProperty("--yorozu-menu-max-height")
            el.style.maxHeight = ""
            el.style.overflow = ""
        }
        playOpen(placed.origin)
    }

    function close(reason: MenuCloseReason = "api"): void {
        if (closing) return
        closing = true
        popStack()
        cancelRaf()
        if (el == null) {
            finishClose()
            return
        }
        let active = document.activeElement
        let hadFocus = active instanceof Node && (active === el || el.contains(active))
        let playback = popover.playClose(el, {
            durationMs: durationFor("close"),
            easing: MENU_POPOVER_CLOSE_EASING,
        })
        currentPlayback = playback
        void playback.done.then((ran) => {
            if (!ran || !closing || currentPlayback !== playback) return
            finishClose()
            restoreInvoker(reason, hadFocus)
            opts.onClose(reason)
        })
    }

    function onPointerDown(event: PointerEvent): void {
        if (closing) return
        if ((event.target as Element | null)?.closest?.(insideSelector)) return
        close("outside")
        if (opts.swallowOutsideClick === false) return
        if (event.button !== 0) return
        armOutsideClickSwallow()
    }

    function attach(node: HTMLElement): void {
        if (el === node) return
        if (el != null) {
            document.removeEventListener("pointerdown", onPointerDown, false)
            popStack()
            historyLayer?.release()
            historyLayer = null
        }
        el = node
        if (!opts.nested && opts.history !== false) {
            historyLayer = bindHistoryLayer({
                onBack: () => {
                    close("history")
                },
                state: opts.historyState,
            })
        }
        document.addEventListener("pointerdown", onPointerDown, false)
        pushStack()
    }

    function placePointer(anchor: { x: number; y: number }, placeOpts?: PlacePointerOpts): void {
        resetClosing()
        cancelRaf()
        if (el == null) return
        if (el.offsetWidth === 0 || el.offsetHeight === 0) {
            rafId = requestAnimationFrame(() => {
                rafId = null
                applyPointer(anchor, placeOpts)
            })
            return
        }
        applyPointer(anchor, placeOpts)
    }

    function placeAbove(placed: AboveAnchorPlacement): void {
        resetClosing()
        cancelRaf()
        if (el == null) return
        el.style.bottom = `${placed.bottom}px`
        el.style.top = "unset"
        if (placed.left != null) {
            el.style.left = `${placed.left}px`
            el.style.right = "unset"
        } else {
            el.style.right = `${placed.right ?? 0}px`
            el.style.left = "unset"
        }
        el.style.removeProperty("--yorozu-menu-max-height")
        el.style.maxHeight = ""
        el.style.overflow = ""
        playOpen(placed.origin)
    }

    function destroy(): void {
        currentPlayback?.cancel()
        currentPlayback = null
        cancelRaf()
        document.removeEventListener("pointerdown", onPointerDown, false)
        popStack()
        historyLayer?.release()
        historyLayer = null
        el = null
        closing = false
    }

    return { attach, placePointer, placeAbove, close, destroy }
}
