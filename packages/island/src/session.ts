import {
    createAnchoredExpand,
    defaultLevel,
    type AnchoredExpandTiming,
    type AnchoredExpandTimingInput,
    type AnimationLevel,
    type HeavyAnimationLock,
    type Playback,
    type SpringEasing,
} from "@yorozu/animations"
import { bindHistoryLayer, type HistoryLayer } from "@yorozu/context-menu"
import { trapTab } from "./focus"
import { moveIslandActive } from "./keyboard"
import { ISLAND_HISTORY_STATE, nextIslandPhase, type IslandPhase } from "./phase"
import { settledPlayback } from "./settled-playback"
import { computeIslandWidth, ISLAND_REST_PX } from "./width"

export type IslandTiming = AnchoredExpandTiming
export type IslandCloseReason = "escape" | "backdrop" | "outside" | "button" | "history" | "select" | "api"

export type IslandConfig = {
    root: HTMLElement
    trigger: HTMLElement
    shell: HTMLElement
    input: HTMLInputElement
    panel?: HTMLElement
    backdrop?: HTMLElement
    /**
     * The backdrop only dims: it never takes pointer events. Clicks reach the page; closing
     * on a press outside the island still goes through `closeOnOutside`. Default `false`.
     */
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
    modal?: boolean
    inertTarget?: HTMLElement
    timing?: AnchoredExpandTimingInput
    springs?: { open?: SpringEasing; panel?: SpringEasing; close?: SpringEasing }
    lock?: HeavyAnimationLock
    label?: string
    labelledBy?: string
    onPhaseChange?: (phase: IslandPhase, prev: IslandPhase) => void
    onClose?: (reason: IslandCloseReason) => void
}

export type Island = {
    readonly phase: IslandPhase
    open(options?: { focus?: boolean }): Playback
    close(reason?: IslandCloseReason): Playback
    toggle(): Playback
    relayout(): void
    destroy(): void
}

const DEFAULT_MAX_WIDTH: number = 560
const DEFAULT_SHORTCUT: { key: string; meta: boolean; ctrl: boolean } = { key: "k", meta: true, ctrl: true }

function isNodeIn(el: HTMLElement, node: EventTarget | Node | null): boolean {
    return node instanceof Node && el.contains(node)
}

function matchesShortcut(event: KeyboardEvent, shortcut: { key: string; meta?: boolean; ctrl?: boolean }): boolean {
    let keyHit = event.key.toLowerCase() === shortcut.key.toLowerCase()
    let codeHit = !/^[a-z]$/i.test(event.key) && event.code === "Key" + shortcut.key.toUpperCase()
    if (!keyHit && !codeHit) return false
    let wantMeta = shortcut.meta === true
    let wantCtrl = shortcut.ctrl === true
    if (wantMeta && wantCtrl) return event.metaKey || event.ctrlKey
    if (wantMeta) return event.metaKey
    if (wantCtrl) return event.ctrlKey
    return !event.metaKey && !event.ctrlKey
}

export function createIsland(config: IslandConfig): Island {
    let root = config.root
    let trigger = config.trigger
    let shell = config.shell
    let input = config.input
    let panel = config.panel
    let backdrop = config.backdrop
    let backdropPassive = config.backdropPassive === true
    let inertTarget = config.inertTarget
    let escapeMode = config.escape ?? "clear-then-close"
    let closeOnOutside = config.closeOnOutside !== false
    let restoreFocus = config.restoreFocus !== false
    let modal = config.modal !== false
    let historyOpt = config.history ?? true
    let shortcut: { key: string; meta?: boolean; ctrl?: boolean } | false =
        config.shortcut === false ? false : (config.shortcut ?? DEFAULT_SHORTCUT)
    let onClose = config.onClose
    let onPhaseChange = config.onPhaseChange
    let level = config.level ?? defaultLevel

    if (!modal) {
        if (!root.getAttribute("role")) {
            root.setAttribute("role", "dialog")
        }
        root.setAttribute("aria-modal", "false")
    } else if (!root.getAttribute("role")) {
        root.setAttribute("role", "dialog")
        root.setAttribute("aria-modal", "true")
    }
    if (config.labelledBy) {
        root.setAttribute("aria-labelledby", config.labelledBy)
        root.removeAttribute("aria-label")
    } else if (!root.hasAttribute("aria-labelledby") && config.label != null) {
        root.setAttribute("aria-label", config.label)
    }
    if (!trigger.hasAttribute("aria-controls") && root.id) {
        trigger.setAttribute("aria-controls", root.id)
    }

    let getTargetWidth =
        config.getTargetWidth ??
        ((): number => {
            return computeIslandWidth({
                anchor: trigger.getBoundingClientRect(),
                maxWidth: DEFAULT_MAX_WIDTH,
                viewportWidth: window.innerWidth,
            })
        })

    let expand = createAnchoredExpand({
        shell,
        panel,
        backdrop: modal ? backdrop : undefined,
        content: config.content,
        panelContent: config.panelContent,
        getTargetWidth,
        restPx: ISLAND_REST_PX,
        timing: config.timing,
        springs: config.springs,
        level,
        lock: config.lock,
    })

    let phase: IslandPhase = "closed"
    let closeReason: IslandCloseReason = "api"
    let current: Playback | null = null
    let historyLayer: HistoryLayer | null = null
    let destroyed = false

    root.dataset.phase = "closed"
    trigger.setAttribute("aria-expanded", "false")
    if (modal && backdrop) backdrop.style.pointerEvents = "none"

    /** Non-modal: the page stays usable, so focus restore only runs when focus is still in the island or was dropped. */
    function focusIsInsideOrLost(): boolean {
        let active = document.activeElement
        return active == null || active === document.body || isNodeIn(root, active)
    }

    function focusInput(): void {
        input.focus({ preventScroll: true })
    }

    function armHistory(): void {
        if (historyOpt === false || historyLayer) return
        let state = historyOpt === true ? ISLAND_HISTORY_STATE : historyOpt
        historyLayer = bindHistoryLayer({
            onBack: () => {
                historyLayer = null
                close("history")
            },
            state,
        })
    }

    function releaseHistory(): void {
        let layer = historyLayer
        historyLayer = null
        if (!layer || closeReason === "history") return
        layer.release()
    }

    function enter(next: IslandPhase, opts?: { focus?: boolean }): void {
        let prev = phase
        if (next === prev) return
        phase = next
        root.dataset.phase = next

        if (next === "opening" || next === "open") {
            trigger.setAttribute("aria-expanded", "true")
            if (modal && backdrop) backdrop.style.pointerEvents = backdropPassive ? "none" : "auto"
            if (modal && inertTarget) inertTarget.inert = true
        } else {
            trigger.setAttribute("aria-expanded", "false")
            if (modal && backdrop) backdrop.style.pointerEvents = "none"
        }

        if (next === "opening") {
            armHistory()
            if (opts?.focus !== false) focusInput()
        }

        if (next === "closed") {
            if (modal && inertTarget) inertTarget.inert = false
            releaseHistory()
            if (restoreFocus && closeReason !== "select" && (modal || focusIsInsideOrLost())) {
                trigger.focus({ preventScroll: true })
            }
            onClose?.(closeReason)
        }

        onPhaseChange?.(next, prev)
    }

    function watch(playback: Playback): Playback {
        current = playback
        void playback.done.then((ran) => {
            if (!ran || destroyed || current !== playback) return
            enter(nextIslandPhase(phase, "settled"))
        })
        return playback
    }

    function open(options?: { focus?: boolean }): Playback {
        if (destroyed) return settledPlayback(false)
        closeReason = "api"
        let focus = options?.focus
        if (phase === "opening" || phase === "open") {
            if (focus !== false) focusInput()
            return current ?? settledPlayback(true)
        }
        enter(nextIslandPhase(phase, "open"), { focus })
        return watch(expand.open())
    }

    function close(reason: IslandCloseReason = "api"): Playback {
        if (destroyed) return settledPlayback(false)
        if (phase === "closing" || phase === "closed") {
            return current ?? settledPlayback(true)
        }
        closeReason = reason
        enter(nextIslandPhase(phase, "close"))
        return watch(expand.close())
    }

    function toggle(): Playback {
        if (phase === "opening" || phase === "open") return close("api")
        return open()
    }

    function relayout(): void {
        if (destroyed || phase === "closed") return
        expand.retarget()
    }

    function onKeyDown(event: KeyboardEvent): void {
        if (destroyed) return
        if (shortcut && matchesShortcut(event, shortcut)) {
            if (event.defaultPrevented) return
            event.preventDefault()
            if (phase === "opening" || phase === "open") {
                focusInput()
                return
            }
            open()
            return
        }
        if (phase !== "opening" && phase !== "open") return
        if (event.key === "Escape") {
            if (event.isComposing || event.keyCode === 229) return
            if (!modal && !isNodeIn(root, document.activeElement)) return
            if (event.defaultPrevented) return
            event.preventDefault()
            if (escapeMode === "clear-then-close" && input.value !== "") {
                input.value = ""
                input.dispatchEvent(new Event("input", { bubbles: true }))
                return
            }
            close("escape")
            return
        }
        if (event.key === "Tab") {
            if (modal && (isNodeIn(root, event.target) || isNodeIn(root, document.activeElement))) {
                trapTab(root, event)
            }
            return
        }
        if (!panel) return
        if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return
        if (!isNodeIn(root, event.target) && !isNodeIn(root, document.activeElement)) return
        event.preventDefault()
        moveIslandActive(panel, input, event.key === "ArrowDown" ? 1 : -1)
    }

    function onPointerDown(event: PointerEvent): void {
        if (!modal || destroyed) return
        if (phase === "closing") return
        if (phase !== "opening" && phase !== "open") return
        let target = event.target
        if (backdrop && isNodeIn(backdrop, target)) {
            close("backdrop")
            return
        }
        if (isNodeIn(root, target) || isNodeIn(trigger, target)) return
        if (!closeOnOutside) return
        close("outside")
    }

    function onShellPointerDown(): void {
        if (destroyed) return
        if (phase === "closing") open()
    }

    function onTriggerClick(): void {
        if (destroyed) return
        open()
    }

    function destroy(): void {
        if (destroyed) return
        destroyed = true
        expand.destroy()
        document.removeEventListener("keydown", onKeyDown)
        document.removeEventListener("pointerdown", onPointerDown)
        shell.removeEventListener("pointerdown", onShellPointerDown)
        trigger.removeEventListener("click", onTriggerClick)
        if (historyLayer && closeReason !== "history") historyLayer.release()
        historyLayer = null
        current = null
        if (modal && inertTarget) inertTarget.inert = false
        let prev = phase
        phase = "closed"
        root.dataset.phase = "closed"
        trigger.setAttribute("aria-expanded", "false")
        if (modal && backdrop) backdrop.style.pointerEvents = "none"
        if (prev !== "closed") onPhaseChange?.("closed", prev)
    }

    document.addEventListener("keydown", onKeyDown)
    document.addEventListener("pointerdown", onPointerDown)
    shell.addEventListener("pointerdown", onShellPointerDown)
    trigger.addEventListener("click", onTriggerClick)

    return {
        get phase(): IslandPhase {
            return phase
        },
        open,
        close,
        toggle,
        relayout,
        destroy,
    }
}
