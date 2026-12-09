export const MENU_HOVER_OPEN_DELAY_MS: number = 150
export const MENU_HOVER_CLOSE_GRACE_MS: number = 300
export const MENU_HOVER_PINNED_GRACE_MS: number = 600
export const MENU_HOVER_SLACK_PX: number = 4

export type MenuOpenSource = "hover" | "click" | "keyboard" | "touch"

export type MenuFocusTarget = "first" | "last" | "none"

export type HoverTriggerCloseReason = "leave" | "toggle"

export type BindMenuHoverTriggerOpts = {
    getMenu: () => HTMLElement | null
    isOpen: () => boolean
    onOpen: (source: MenuOpenSource, focus: MenuFocusTarget) => void
    onClose: (reason: HoverTriggerCloseReason) => void
    openDelayMs?: number
    closeGraceMs?: number
    pinnedGraceMs?: number | null
    slackPx?: number
    enabled?: boolean
}

export type MenuHoverTrigger = {
    readonly source: MenuOpenSource | null
    readonly inside: boolean
    notifyClosed: () => void
    update: (o: { enabled?: boolean }) => void
    destroy: () => void
}

type Pt = { x: number; y: number }
type Box = { left: number; top: number; right: number; bottom: number }

function inBox(p: Pt, r: Box, slack: number): boolean {
    return p.x >= r.left - slack && p.x <= r.right + slack && p.y >= r.top - slack && p.y <= r.bottom + slack
}

function orient(a: Pt, b: Pt, c: Pt): number {
    return (a.x - c.x) * (b.y - c.y) - (b.x - c.x) * (a.y - c.y)
}

function inTriangle(p: Pt, a: Pt, b: Pt, c: Pt): boolean {
    let d1 = orient(p, a, b)
    let d2 = orient(p, b, c)
    let d3 = orient(p, c, a)
    let neg = d1 < 0 || d2 < 0 || d3 < 0
    let pos = d1 > 0 || d2 > 0 || d3 > 0
    return !(neg && pos)
}

export function bridgeBox(trigger: Box, menu: Box): Box | null {
    if (menu.bottom <= trigger.top) {
        return {
            left: Math.max(menu.left, trigger.left),
            right: Math.min(menu.right, trigger.right),
            top: menu.bottom,
            bottom: trigger.top,
        }
    }
    if (menu.top >= trigger.bottom) {
        return {
            left: Math.max(menu.left, trigger.left),
            right: Math.min(menu.right, trigger.right),
            top: trigger.bottom,
            bottom: menu.top,
        }
    }
    if (menu.right <= trigger.left) {
        return {
            left: menu.right,
            right: trigger.left,
            top: Math.max(menu.top, trigger.top),
            bottom: Math.min(menu.bottom, trigger.bottom),
        }
    }
    if (menu.left >= trigger.right) {
        return {
            left: trigger.right,
            right: menu.left,
            top: Math.max(menu.top, trigger.top),
            bottom: Math.min(menu.bottom, trigger.bottom),
        }
    }
    return null
}

export function nearEdge(trigger: Box, menu: Box, slack: number): [Pt, Pt] {
    if (menu.bottom <= trigger.top)
        return [
            { x: menu.left - slack, y: menu.bottom },
            { x: menu.right + slack, y: menu.bottom },
        ]
    if (menu.top >= trigger.bottom)
        return [
            { x: menu.left - slack, y: menu.top },
            { x: menu.right + slack, y: menu.top },
        ]
    if (menu.right <= trigger.left)
        return [
            { x: menu.right, y: menu.top - slack },
            { x: menu.right, y: menu.bottom + slack },
        ]
    return [
        { x: menu.left, y: menu.top - slack },
        { x: menu.left, y: menu.bottom + slack },
    ]
}

export function inHoverCorridor(
    p: Pt,
    trigger: Box,
    menu: Box | null,
    exit: Pt | null,
    slack: number = MENU_HOVER_SLACK_PX,
): boolean {
    if (inBox(p, trigger, 0)) return true
    if (menu == null) return false
    if (inBox(p, menu, slack)) return true
    let bridge = bridgeBox(trigger, menu)
    if (bridge != null && bridge.right > bridge.left && inBox(p, bridge, 0)) return true
    if (exit == null) return false
    let [a, b] = nearEdge(trigger, menu, slack)
    return inTriangle(p, exit, a, b)
}

export function bindMenuHoverTrigger(trigger: HTMLElement, opts: BindMenuHoverTriggerOpts): MenuHoverTrigger {
    let openDelayMs = opts.openDelayMs ?? MENU_HOVER_OPEN_DELAY_MS
    let closeGraceMs = opts.closeGraceMs ?? MENU_HOVER_CLOSE_GRACE_MS
    let pinnedGraceMs = opts.pinnedGraceMs === undefined ? MENU_HOVER_PINNED_GRACE_MS : opts.pinnedGraceMs
    let slack = opts.slackPx ?? MENU_HOVER_SLACK_PX
    let enabled = opts.enabled !== false
    let source: MenuOpenSource | null = null
    let openT: ReturnType<typeof setTimeout> | undefined
    let closeT: ReturnType<typeof setTimeout> | undefined
    let exit: Pt | null = null
    let inside = false
    let tracking = false
    let swallowClick = false
    let lastPointerType = "mouse"

    function clearOpen(): void {
        if (openT != null) clearTimeout(openT)
        openT = undefined
    }

    function clearClose(): void {
        if (closeT != null) clearTimeout(closeT)
        closeT = undefined
    }

    function graceFor(s: MenuOpenSource | null): number | null {
        if (s === "hover") return closeGraceMs
        if (s === "click") return pinnedGraceMs
        return null
    }

    function armLeave(): void {
        let grace = graceFor(source)
        if (grace == null || closeT != null) return
        closeT = setTimeout(() => {
            closeT = undefined
            if (opts.isOpen() && !inside) close("leave")
        }, grace)
    }

    function onViewportLeave(e: PointerEvent): void {
        if (e.pointerType === "touch") return
        inside = false
        armLeave()
    }

    function track(on: boolean): void {
        if (on === tracking) return
        tracking = on
        if (on) {
            document.addEventListener("pointermove", onDocMove, true)
            document.documentElement.addEventListener("pointerleave", onViewportLeave)
        } else {
            document.removeEventListener("pointermove", onDocMove, true)
            document.documentElement.removeEventListener("pointerleave", onViewportLeave)
        }
    }

    function open(s: MenuOpenSource, focus: MenuFocusTarget): void {
        clearOpen()
        clearClose()
        source = s
        exit = null
        track(graceFor(s) != null)
        opts.onOpen(s, focus)
    }

    function close(reason: HoverTriggerCloseReason): void {
        clearOpen()
        clearClose()
        track(false)
        source = null
        exit = null
        swallowClick = false
        opts.onClose(reason)
    }

    function onDocMove(e: PointerEvent): void {
        if (e.pointerType === "touch") return
        if (!opts.isOpen()) {
            notifyClosed()
            return
        }
        let p = { x: e.clientX, y: e.clientY }
        let menu = opts.getMenu()
        let t = trigger.getBoundingClientRect()
        let m = menu?.getBoundingClientRect() ?? null
        if (inBox(p, t, 0)) exit = null
        inside = inHoverCorridor(p, t, m, exit, slack)
        if (m != null && inBox(p, m, 0)) exit = null
        if (inside) {
            clearClose()
            return
        }
        armLeave()
    }

    function onEnter(e: PointerEvent): void {
        if (!enabled || e.pointerType === "touch") return
        inside = true
        exit = null
        clearClose()
        if (opts.isOpen()) return
        clearOpen()
        openT = setTimeout(() => {
            openT = undefined
            if (!opts.isOpen()) open("hover", "none")
        }, openDelayMs)
    }

    function onLeave(e: PointerEvent): void {
        if (e.pointerType === "touch") return
        clearOpen()
        let t = trigger.getBoundingClientRect()
        exit = { x: Math.min(Math.max(e.clientX, t.left), t.right), y: Math.min(Math.max(e.clientY, t.top), t.bottom) }
    }

    function onDown(e: PointerEvent): void {
        lastPointerType = e.pointerType
    }

    function onClick(e: MouseEvent): void {
        if (!enabled) return
        if (swallowClick) {
            swallowClick = false
            if (e.detail === 0 && opts.isOpen()) return
        }
        let wasOpen = opts.isOpen()
        if (lastPointerType === "touch" && e.detail !== 0) {
            if (wasOpen) close("toggle")
            else open("touch", "none")
            return
        }
        if (!wasOpen) {
            let synthetic = e.detail === 0
            open(synthetic ? "keyboard" : "click", synthetic ? "first" : "none")
            return
        }
        if (source === "hover") {
            source = "click"
            clearClose()
            return
        }
        close("toggle")
    }

    function onKey(e: KeyboardEvent): void {
        if (!enabled || e.isComposing) return
        let k = e.key
        if (k !== "Enter" && k !== " " && k !== "ArrowDown" && k !== "ArrowUp") return
        e.preventDefault()
        if (k === "Enter" || k === " ") swallowClick = true
        open("keyboard", k === "ArrowUp" ? "last" : "first")
    }

    function notifyClosed(): void {
        clearOpen()
        clearClose()
        track(false)
        source = null
        exit = null
        swallowClick = false
    }

    trigger.addEventListener("pointerenter", onEnter)
    trigger.addEventListener("pointerleave", onLeave)
    trigger.addEventListener("pointerdown", onDown)
    trigger.addEventListener("click", onClick)
    trigger.addEventListener("keydown", onKey)

    return {
        get source() {
            return source
        },
        get inside() {
            return inside
        },
        notifyClosed,
        update(o) {
            if (o.enabled != null) enabled = o.enabled
            if (!enabled) clearOpen()
        },
        destroy() {
            notifyClosed()
            trigger.removeEventListener("pointerenter", onEnter)
            trigger.removeEventListener("pointerleave", onLeave)
            trigger.removeEventListener("pointerdown", onDown)
            trigger.removeEventListener("click", onClick)
            trigger.removeEventListener("keydown", onKey)
        },
    }
}
