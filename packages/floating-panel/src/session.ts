import { createPropertyTrack, defaultLevel, type AnimationLevel, type Playback } from "@yorozu/animations"
import { bindHistoryLayer, type HistoryLayer } from "@yorozu/context-menu"
import { growFromRect, nextIslandPhase, shrinkToRect } from "@yorozu/island"
import {
    clampBox,
    DEFAULT_MARGIN,
    DEFAULT_MIN_SIZE,
    DEFAULT_NARROW_BELOW,
    DEFAULT_NARROW_HEIGHT,
    DEFAULT_SIZE,
    DEFAULT_SNAP_THRESHOLD,
    edgesAt,
    initialBox,
    moveBox,
    narrowBox,
    parsePanelBox,
    resizeBox,
    snapBox,
    type BoxContainer,
    type PanelAxisKey,
    type PanelBox,
    type PanelDock,
    type SnapEdge,
} from "./place"

export type { PanelBox, PanelDock, SnapEdge } from "./place"

export type FloatingPanelPhase = "closed" | "opening" | "open" | "closing" | "minimized"
export type FloatingPanelCloseReason = "escape" | "outside" | "api" | "history"

export type FloatingPanelConfig = {
    el: HTMLElement
    handle: HTMLElement
    label: string
    initial?: {
        dock?: PanelDock
        inset?: { top?: number; right?: number; bottom?: number; left?: number }
        size?: { w: number; h: number }
    }
    container?: () => DOMRect
    margin?: number
    snap?: { edges?: boolean; threshold?: number }
    minSize?: { w: number; h: number }
    resizable?: boolean
    resizeHandle?: HTMLElement
    narrow?: { below: number; layout: "bottom"; height: number }
    memory?: { key: string }
    keyboard?: { moveStep?: number; fastStep?: number; resizeWithAlt?: boolean }
    focusCycle?: { key?: string; targets: () => HTMLElement[] }
    closeOn?: { escapeInside?: boolean; outside?: boolean }
    /** Element that takes focus on open, restore, and F6 from outside. Default: the first focusable inside, else the handle. */
    initialFocus?: () => HTMLElement | null
    /** Element that takes focus when the panel closes with focus inside. Default: `close({ to })` when it is an element, else the first `focusCycle` target. */
    returnFocus?: () => HTMLElement | null
    /** Push a history entry while open so Back closes the panel. Default `true`. */
    history?: boolean
    level?: () => AnimationLevel
    onClose?: (reason: FloatingPanelCloseReason) => void
    onMinimize?: () => void
    onSnap?: (edges: readonly SnapEdge[]) => void
}

export type FloatingPanel = {
    readonly phase: FloatingPanelPhase
    box(): PanelBox
    open(opts?: { from?: HTMLElement | DOMRect }): Playback
    close(opts?: { to?: HTMLElement | DOMRect; reason?: FloatingPanelCloseReason }): Playback
    minimize(opts: { pill: HTMLElement }): Playback
    restore(): Playback
    moveTo(x: number, y: number): void
    snap(): readonly SnapEdge[]
    clamp(): void
    destroy(): void
}

const HISTORY_STATE: { yorozuFloatingPanel: 1 } = { yorozuFloatingPanel: 1 }
const SNAP_MS: number = 240
const SNAP_EASE: string = "cubic-bezier(0.34, 1.3, 0.64, 1)"
const FADE_FULL_MS: number = 260
const FADE_REDUCED_MS: number = 150
const OPEN_MS: number = 360
const CLOSE_MS: number = 300
const MINIMIZE_MS: number = 260
const FOCUSABLE: string =
    "a[href], button:not([disabled]), input:not([disabled]):not([type='hidden']), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])"
const CONTROL_SELECTOR: string = "button, a, input, textarea, select, [role='button']"

type PillNode = HTMLElement & { restore?: () => Playback }
type Drag = { pointerId: number; x: number; y: number; box: PanelBox; moved: boolean }
type ResizeDrag = { pointerId: number; x: number; y: number; box: PanelBox }

function settled(ran: boolean): Playback {
    return {
        done: Promise.resolve(ran),
        cancel() {},
    }
}

function isArrow(key: string): key is PanelAxisKey {
    return key === "ArrowLeft" || key === "ArrowRight" || key === "ArrowUp" || key === "ArrowDown"
}

function firstFocusable(root: HTMLElement): HTMLElement | null {
    let nodes = root.querySelectorAll<HTMLElement>(FOCUSABLE)
    for (let node of nodes) {
        if (node.tabIndex < 0) continue
        return node
    }
    return null
}

function blockedControl(target: EventTarget | null, handle: HTMLElement): boolean {
    if (!(target instanceof Element)) return false
    let control = target.closest(CONTROL_SELECTOR)
    if (!control) return false
    if (control.hasAttribute("data-yorozu-floating-panel-grip")) return false
    return control !== handle
}

function isEditable(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false
    return target.isContentEditable || target.closest("input, textarea, select") != null
}

function capture(node: HTMLElement, pointerId: number): void {
    try {
        node.setPointerCapture(pointerId)
    } catch {
        return
    }
}

export function createFloatingPanel(config: FloatingPanelConfig): FloatingPanel {
    let el = config.el
    let handle = config.handle
    let resizeHandle = config.resizeHandle
    let margin = config.margin ?? DEFAULT_MARGIN
    let snapEdges = config.snap?.edges !== false
    let snapThreshold = config.snap?.threshold ?? DEFAULT_SNAP_THRESHOLD
    let minSize = config.minSize ?? DEFAULT_MIN_SIZE
    let resizable = config.resizable !== false
    let narrowBelow = config.narrow?.below ?? DEFAULT_NARROW_BELOW
    let narrowHeight = config.narrow?.height ?? DEFAULT_NARROW_HEIGHT
    let memoryKey = config.memory?.key
    let moveStep = config.keyboard?.moveStep ?? 24
    let fastStep = config.keyboard?.fastStep ?? 96
    let resizeWithAlt = config.keyboard?.resizeWithAlt !== false
    let focusKey = config.focusCycle ? (config.focusCycle.key ?? "F6") : null
    let escapeInside = config.closeOn?.escapeInside !== false
    let closeOutside = config.closeOn?.outside === true
    let level = config.level ?? defaultLevel
    let historyOn = config.history !== false
    let onClose = config.onClose
    let onMinimize = config.onMinimize
    let onSnap = config.onSnap

    let phase: FloatingPanelPhase = "closed"
    let layout: "free" | "narrow" = "free"
    let currentBox: PanelBox = { x: 0, y: 0, w: DEFAULT_SIZE.w, h: DEFAULT_SIZE.h }
    let freeBox: PanelBox | null = null
    let current: Playback | null = null
    let historyLayer: HistoryLayer | null = null
    let closeReason: FloatingPanelCloseReason = "api"
    let destroyed = false
    let drag: Drag | null = null
    let resizing: ResizeDrag | null = null
    let pill: PillNode | null = null

    el.setAttribute("data-yorozu-floating-panel", "")
    if (!el.hasAttribute("role")) el.setAttribute("role", "dialog")
    if (!el.hasAttribute("aria-modal")) el.setAttribute("aria-modal", "false")
    if (!el.hasAttribute("aria-label") && !el.hasAttribute("aria-labelledby")) {
        el.setAttribute("aria-label", config.label)
    }
    el.dataset.phase = "closed"
    el.dataset.layout = "free"
    handle.setAttribute("data-yorozu-floating-panel-handle", "")
    let handleTouchAction = handle.style.touchAction
    let resizeTouchAction = resizeHandle?.style.touchAction ?? ""
    handle.style.touchAction = "none"
    if (resizeHandle) resizeHandle.style.touchAction = "none"
    conceal()

    /** Closed or minimized: not painted, not hit-testable, not focusable. */
    function conceal(): void {
        el.inert = true
        el.style.visibility = "hidden"
    }

    function reveal(): void {
        el.inert = false
        el.style.visibility = ""
    }

    function focusIsInside(): boolean {
        let active = document.activeElement
        return active instanceof Node && el.contains(active)
    }

    function returnFocusTo(to: HTMLElement | DOMRect | undefined): void {
        let target = config.returnFocus?.() ?? null
        if (!target && to instanceof HTMLElement && to.isConnected) target = to
        if (!target) target = (config.focusCycle?.targets() ?? []).find((node) => node.isConnected) ?? null
        if (target) target.focus({ preventScroll: true })
        else if (focusIsInside() && document.activeElement instanceof HTMLElement) document.activeElement.blur()
    }

    function readContainer(): BoxContainer {
        let rect = config.container ? config.container() : new DOMRect(0, 0, window.innerWidth, window.innerHeight)
        return { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
    }

    function directionOf(): "ltr" | "rtl" {
        return getComputedStyle(el).direction === "rtl" ? "rtl" : "ltr"
    }

    function writeBox(box: PanelBox): void {
        el.style.left = `${box.x}px`
        el.style.top = `${box.y}px`
        el.style.width = `${box.w}px`
        el.style.height = `${box.h}px`
    }

    function writeSnap(edges: readonly SnapEdge[]): void {
        if (edges.length === 0) el.removeAttribute("data-snap")
        else el.setAttribute("data-snap", edges.join(" "))
    }

    function readMemory(): PanelBox | null {
        if (!memoryKey) return null
        try {
            return parsePanelBox(sessionStorage.getItem(memoryKey))
        } catch {
            return null
        }
    }

    function writeMemory(box: PanelBox): void {
        if (!memoryKey) return
        try {
            sessionStorage.setItem(memoryKey, JSON.stringify({ x: box.x, y: box.y, w: box.w, h: box.h }))
        } catch {
            return
        }
    }

    function dockedBox(): PanelBox {
        let stored = readMemory()
        return (
            stored ??
            initialBox({
                container: readContainer(),
                dock: config.initial?.dock,
                explicitDock: config.initial?.dock != null,
                direction: directionOf(),
                inset: config.initial?.inset,
                size: config.initial?.size,
            })
        )
    }

    function applyLayout(container: BoxContainer, entering: boolean): void {
        if (container.width < narrowBelow) {
            if (entering) freeBox = readMemory()
            else if (layout !== "narrow" && freeBox == null) freeBox = currentBox
            currentBox = narrowBox(container, margin, narrowHeight)
            layout = "narrow"
            writeSnap([])
        } else {
            // freeBox is the intended box. A free resize paints the clamp and leaves it, so a later widen restores it.
            let source = freeBox ?? (!entering && layout !== "narrow" ? currentBox : dockedBox())
            if (freeBox == null) freeBox = source
            currentBox = clampBox(source, container, margin, minSize)
            layout = "free"
        }
        writeBox(currentBox)
        el.dataset.layout = layout
    }

    function placeOpen(): void {
        applyLayout(readContainer(), true)
    }

    function placeCurrent(): void {
        applyLayout(readContainer(), false)
    }

    function enter(next: FloatingPanelPhase): void {
        if (next === phase) return
        phase = next
        el.dataset.phase = next
    }

    function focusInside(): void {
        let preferred = config.initialFocus?.() ?? null
        let next =
            preferred && preferred.isConnected && el.contains(preferred) ? preferred : (firstFocusable(el) ?? handle)
        next.focus({ preventScroll: true })
    }

    function armHistory(): void {
        if (!historyOn || historyLayer) return
        historyLayer = bindHistoryLayer({
            onBack: () => {
                historyLayer = null
                close({ reason: "history" })
            },
            state: HISTORY_STATE,
        })
    }

    function releaseHistory(): void {
        let layer = historyLayer
        historyLayer = null
        if (!layer || closeReason === "history") return
        layer.release()
    }

    function forgetPill(): void {
        if (pill) delete pill.restore
        pill = null
    }

    function rectOf(from: HTMLElement | DOMRect | undefined): DOMRect | null {
        if (!from) return null
        if (from instanceof HTMLElement) {
            if (!from.isConnected) return null
            return from.getBoundingClientRect()
        }
        return from
    }

    function watch(playback: Playback, done: () => void): Playback {
        current?.cancel()
        current = playback
        void playback.done.then((ran) => {
            if (!ran || destroyed || current !== playback) return
            done()
        })
        return playback
    }

    function fadeTo(opacity: "0" | "1"): Playback {
        let now = level()
        let durationMs = now === "high" ? FADE_FULL_MS : now === "med" ? FADE_REDUCED_MS : 0
        return createPropertyTrack(el).to("opacity", opacity, {
            durationMs,
            easing: "cubic-bezier(0.2, 0, 0, 1)",
        })
    }

    function finishOpen(): void {
        if (phase !== "opening") return
        enter(nextIslandPhase("opening", "settled"))
    }

    function finishClose(): void {
        if (phase !== "closing") return
        enter("closed")
        conceal()
        writeSnap([])
        releaseHistory()
        onClose?.(closeReason)
    }

    function endPointer(): void {
        drag = null
        resizing = null
    }

    function commitSnap(from: PanelBox, to: PanelBox, edges: readonly SnapEdge[]): void {
        currentBox = to
        if (level() === "high" && (from.x !== to.x || from.y !== to.y)) {
            let track = createPropertyTrack(el)
            if (from.x !== to.x) {
                track.to("left", `${to.x}px`, { durationMs: SNAP_MS, easing: SNAP_EASE, from: `${from.x}px` })
            } else {
                el.style.left = `${to.x}px`
            }
            if (from.y !== to.y) {
                track.to("top", `${to.y}px`, { durationMs: SNAP_MS, easing: SNAP_EASE, from: `${from.y}px` })
            } else {
                el.style.top = `${to.y}px`
            }
            el.style.width = `${to.w}px`
            el.style.height = `${to.h}px`
        } else {
            writeBox(to)
        }
        writeSnap(edges)
        if (layout !== "narrow") {
            freeBox = to
            writeMemory(to)
        }
        onSnap?.(edges)
    }

    function finishMove(moved: boolean): void {
        if (!moved) return
        if (!snapEdges) {
            writeBox(currentBox)
            if (layout !== "narrow") {
                freeBox = currentBox
                writeMemory(currentBox)
            }
            return
        }
        let from = currentBox
        let result = snapBox(from, readContainer(), margin, snapThreshold, minSize)
        commitSnap(from, result.box, result.edges)
    }

    function open(opts?: { from?: HTMLElement | DOMRect }): Playback {
        if (destroyed) return settled(false)
        if (phase === "opening" || phase === "open") {
            focusInside()
            return current ?? settled(true)
        }
        let prev = phase
        reveal()
        placeOpen()
        closeReason = "api"
        if (prev === "minimized") enter("opening")
        else enter(nextIslandPhase(prev, "open"))
        if (prev === "closed" || prev === "minimized") armHistory()
        focusInside()
        let from = rectOf(opts?.from)
        let playback = from
            ? growFromRect(el, { from, radiusFrom: 12, radiusTo: 20, level, durationMs: OPEN_MS })
            : fadeTo("1")
        return watch(playback, finishOpen)
    }

    function close(opts?: { to?: HTMLElement | DOMRect; reason?: FloatingPanelCloseReason }): Playback {
        if (destroyed) return settled(false)
        if (phase === "closing" || phase === "closed") return current ?? settled(true)
        if (freeBox) writeMemory(freeBox)
        else if (layout !== "narrow") writeMemory(currentBox)
        closeReason = opts?.reason ?? "api"
        endPointer()
        forgetPill()
        if (focusIsInside()) returnFocusTo(opts?.to)
        el.inert = true
        if (phase === "minimized") enter("closing")
        else enter(nextIslandPhase(phase, "close"))
        let to = rectOf(opts?.to)
        let playback = to ? shrinkToRect(el, { to, durationMs: CLOSE_MS, radiusTo: 12, level }) : fadeTo("0")
        return watch(playback, finishClose)
    }

    function minimize(opts: { pill: HTMLElement }): Playback {
        if (destroyed) return settled(false)
        if (phase !== "open" && phase !== "opening") return current ?? settled(false)
        endPointer()
        forgetPill()
        let node = opts.pill as PillNode
        pill = node
        node.restore = () => {
            let run = restore()
            delete node.restore
            return run
        }
        enter("minimized")
        onMinimize?.()
        node.focus()
        el.inert = true
        let playback = shrinkToRect(el, { to: node.getBoundingClientRect(), durationMs: MINIMIZE_MS, level })
        return watch(playback, () => {
            if (phase === "minimized") conceal()
        })
    }

    function restore(): Playback {
        if (destroyed) return settled(false)
        if (phase !== "minimized") return current ?? settled(false)
        let from = pill != null && pill.isConnected ? pill.getBoundingClientRect() : undefined
        forgetPill()
        reveal()
        placeCurrent()
        enter("opening")
        armHistory()
        focusInside()
        let playback = from
            ? growFromRect(el, { from, radiusFrom: 12, radiusTo: 20, level, durationMs: OPEN_MS })
            : fadeTo("1")
        return watch(playback, finishOpen)
    }

    function moveTo(x: number, y: number): void {
        if (destroyed || layout === "narrow") return
        currentBox = clampBox({ x, y, w: currentBox.w, h: currentBox.h }, readContainer(), margin, minSize)
        freeBox = currentBox
        writeBox(currentBox)
        writeMemory(currentBox)
    }

    function snap(): readonly SnapEdge[] {
        let from = currentBox
        let result = snapBox(from, readContainer(), margin, snapThreshold, minSize)
        commitSnap(from, result.box, result.edges)
        return result.edges
    }

    function clamp(): void {
        if (destroyed) return
        placeCurrent()
    }

    function onHandlePointerDown(event: PointerEvent): void {
        if (destroyed || event.button !== 0) return
        if (phase !== "opening" && phase !== "open") return
        if (layout === "narrow" || resizing) return
        if (blockedControl(event.target, handle)) return
        capture(handle, event.pointerId)
        drag = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, box: currentBox, moved: false }
    }

    function onHandlePointerMove(event: PointerEvent): void {
        if (!drag || event.pointerId !== drag.pointerId) return
        let dx = event.clientX - drag.x
        let dy = event.clientY - drag.y
        if (dx !== 0 || dy !== 0) drag.moved = true
        currentBox = clampBox(
            { x: drag.box.x + dx, y: drag.box.y + dy, w: drag.box.w, h: drag.box.h },
            readContainer(),
            margin,
            minSize,
        )
        writeBox(currentBox)
    }

    function onHandlePointerUp(event: PointerEvent): void {
        if (!drag || event.pointerId !== drag.pointerId) return
        let moved = drag.moved
        drag = null
        finishMove(moved)
    }

    function onHandlePointerCancel(event: PointerEvent): void {
        if (!drag || event.pointerId !== drag.pointerId) return
        drag = null
    }

    function onHandleKeyDown(event: KeyboardEvent): void {
        if (!isArrow(event.key)) return
        if (event.defaultPrevented || isEditable(event.target)) return
        if (phase !== "opening" && phase !== "open") return
        let resize = event.altKey && resizeWithAlt && resizable
        if (!resize && layout === "narrow") return
        event.preventDefault()
        let step = event.shiftKey ? fastStep : moveStep
        let container = readContainer()
        if (resize) currentBox = clampBox(resizeBox(currentBox, event.key, step, minSize), container, margin, minSize)
        else currentBox = clampBox(moveBox(currentBox, event.key, step), container, margin, minSize)
        // No snap on keys: a step smaller than the threshold would pull the panel back to the edge it is leaving.
        writeBox(currentBox)
        let edges = edgesAt(currentBox, container, margin)
        let had = el.getAttribute("data-snap") ?? ""
        writeSnap(edges)
        if (layout !== "narrow") {
            freeBox = currentBox
            writeMemory(currentBox)
        }
        if (edges.length > 0 && edges.join(" ") !== had) onSnap?.(edges)
    }

    function onResizePointerDown(event: PointerEvent): void {
        if (!resizeHandle || !resizable || event.button !== 0) return
        if (drag || (phase !== "opening" && phase !== "open")) return
        capture(resizeHandle, event.pointerId)
        resizing = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, box: currentBox }
    }

    function onResizePointerMove(event: PointerEvent): void {
        if (!resizing || event.pointerId !== resizing.pointerId) return
        currentBox = clampBox(
            {
                x: resizing.box.x,
                y: resizing.box.y,
                w: resizing.box.w + (event.clientX - resizing.x),
                h: resizing.box.h + (event.clientY - resizing.y),
            },
            readContainer(),
            margin,
            minSize,
        )
        writeBox(currentBox)
    }

    function onResizePointerUp(event: PointerEvent): void {
        if (!resizing || event.pointerId !== resizing.pointerId) return
        resizing = null
        if (layout === "narrow") return
        freeBox = currentBox
        writeMemory(currentBox)
    }

    function onResizePointerCancel(event: PointerEvent): void {
        if (!resizing || event.pointerId !== resizing.pointerId) return
        resizing = null
    }

    function cycleFocus(shift: boolean): void {
        let active = document.activeElement
        if (active instanceof Node && el.contains(active)) {
            let targets = (config.focusCycle?.targets() ?? []).filter((node) => node.isConnected)
            let next = shift ? targets[targets.length - 1] : targets[0]
            next?.focus()
            return
        }
        focusInside()
    }

    function onDocumentKeyDown(event: KeyboardEvent): void {
        if (destroyed) return
        if (focusKey && event.key === focusKey && (phase === "opening" || phase === "open")) {
            event.preventDefault()
            cycleFocus(event.shiftKey)
            return
        }
        if (event.key !== "Escape") return
        if (!escapeInside) return
        if (phase !== "opening" && phase !== "open") return
        if (event.isComposing || event.keyCode === 229) return
        if (event.defaultPrevented) return
        if (!(document.activeElement instanceof Node) || !el.contains(document.activeElement)) return
        event.preventDefault()
        event.stopPropagation()
        close({ reason: "escape" })
    }

    function onDocumentPointerDown(event: PointerEvent): void {
        if (!closeOutside || destroyed) return
        if (phase !== "opening" && phase !== "open") return
        let target = event.target
        if (target instanceof Node && el.contains(target)) return
        close({ reason: "outside" })
    }

    function onWindowResize(): void {
        if (destroyed) return
        if (phase === "closed" || phase === "closing") return
        placeCurrent()
    }

    function destroy(): void {
        if (destroyed) return
        destroyed = true
        endPointer()
        current?.cancel()
        current = null
        forgetPill()
        document.removeEventListener("keydown", onDocumentKeyDown)
        document.removeEventListener("pointerdown", onDocumentPointerDown)
        window.removeEventListener("resize", onWindowResize)
        handle.removeEventListener("pointerdown", onHandlePointerDown)
        handle.removeEventListener("pointermove", onHandlePointerMove)
        handle.removeEventListener("pointerup", onHandlePointerUp)
        handle.removeEventListener("pointercancel", onHandlePointerCancel)
        handle.removeEventListener("keydown", onHandleKeyDown)
        resizeHandle?.removeEventListener("pointerdown", onResizePointerDown)
        resizeHandle?.removeEventListener("pointermove", onResizePointerMove)
        resizeHandle?.removeEventListener("pointerup", onResizePointerUp)
        resizeHandle?.removeEventListener("pointercancel", onResizePointerCancel)
        handle.style.touchAction = handleTouchAction
        if (resizeHandle) resizeHandle.style.touchAction = resizeTouchAction
        handle.removeAttribute("data-yorozu-floating-panel-handle")
        if (historyLayer && closeReason !== "history") historyLayer.release()
        historyLayer = null
        phase = "closed"
        el.dataset.phase = "closed"
    }

    document.addEventListener("keydown", onDocumentKeyDown)
    document.addEventListener("pointerdown", onDocumentPointerDown)
    window.addEventListener("resize", onWindowResize)
    handle.addEventListener("pointerdown", onHandlePointerDown)
    handle.addEventListener("pointermove", onHandlePointerMove)
    handle.addEventListener("pointerup", onHandlePointerUp)
    handle.addEventListener("pointercancel", onHandlePointerCancel)
    handle.addEventListener("keydown", onHandleKeyDown)
    if (resizeHandle) {
        resizeHandle.addEventListener("pointerdown", onResizePointerDown)
        resizeHandle.addEventListener("pointermove", onResizePointerMove)
        resizeHandle.addEventListener("pointerup", onResizePointerUp)
        resizeHandle.addEventListener("pointercancel", onResizePointerCancel)
    }

    return {
        get phase(): FloatingPanelPhase {
            return phase
        },
        box(): PanelBox {
            return { x: currentBox.x, y: currentBox.y, w: currentBox.w, h: currentBox.h }
        },
        open,
        close,
        minimize,
        restore,
        moveTo,
        snap,
        clamp,
        destroy,
    }
}
