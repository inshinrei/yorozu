export const MENU_LONG_PRESS_MS: number = 200
export const MENU_LONG_PRESS_SWALLOW_MS: number = 400

export type LongPressPointerType = "touch" | "pen" | "mouse"

export type BindLongPressOpts = {
    enabled?: boolean
    durationMs?: number
    slopPx?: number
    pointerTypes?: LongPressPointerType[]
    onPressStart?: () => void
    onPressCancel?: () => void
}

export type LongPressBinding = {
    update: (o?: { enabled?: boolean }) => void
    destroy: () => void
}

export function bindLongPress(node: HTMLElement, opts?: BindLongPressOpts): LongPressBinding {
    let enabled = opts?.enabled !== false
    let durationMs = opts?.durationMs ?? MENU_LONG_PRESS_MS
    let slopPx = opts?.slopPx ?? 0
    let pointerTypes = opts?.pointerTypes ?? ["touch"]
    let onPressStart = opts?.onPressStart
    let onPressCancel = opts?.onPressCancel
    let pressTimer: ReturnType<typeof setTimeout> | undefined
    let swallowTimer: ReturnType<typeof setTimeout> | undefined
    let attached = false
    let startX = 0
    let startY = 0

    function allows(type: string): boolean {
        return pointerTypes.some((t) => t === type)
    }

    function clearPressTimer(): void {
        if (pressTimer != null) {
            clearTimeout(pressTimer)
            pressTimer = undefined
        }
    }

    function cancelPress(): void {
        if (pressTimer == null) return
        clearPressTimer()
        onPressCancel?.()
    }

    function removeSwallow(): void {
        if (swallowTimer != null) {
            clearTimeout(swallowTimer)
            swallowTimer = undefined
        }
        node.removeEventListener("touchend", swallow, true)
        node.removeEventListener("click", swallow, true)
    }

    function swallow(event: Event): void {
        event.preventDefault()
        event.stopPropagation()
    }

    function armSwallow(): void {
        removeSwallow()
        node.addEventListener("touchend", swallow, true)
        node.addEventListener("click", swallow, true)
        swallowTimer = setTimeout(() => {
            swallowTimer = undefined
            removeSwallow()
        }, MENU_LONG_PRESS_SWALLOW_MS)
    }

    function startPress(clientX: number, clientY: number): void {
        if (pressTimer != null) {
            clearPressTimer()
            onPressCancel?.()
        }
        startX = clientX
        startY = clientY
        onPressStart?.()
        pressTimer = setTimeout(() => {
            pressTimer = undefined
            node.dispatchEvent(
                new MouseEvent("contextmenu", {
                    bubbles: true,
                    cancelable: true,
                    clientX,
                    clientY,
                }),
            )
            armSwallow()
        }, durationMs)
    }

    function movedPastSlop(x: number, y: number): boolean {
        if (slopPx <= 0) return true
        let dx = x - startX
        let dy = y - startY
        return dx * dx + dy * dy > slopPx * slopPx
    }

    function onTouchStart(event: TouchEvent): void {
        if (!enabled || !allows("touch")) return
        let touch = event.changedTouches[0] ?? event.touches[0]
        if (touch == null) return
        startPress(touch.clientX, touch.clientY)
    }

    function onTouchMove(event: TouchEvent): void {
        if (pressTimer == null) return
        if (slopPx <= 0) {
            cancelPress()
            return
        }
        let touch = event.changedTouches[0] ?? event.touches[0]
        if (touch == null) return
        if (movedPastSlop(touch.clientX, touch.clientY)) cancelPress()
    }

    function onPointerDown(event: PointerEvent): void {
        if (!enabled) return
        if (event.pointerType === "touch") return
        if (allows(event.pointerType)) {
            startPress(event.clientX, event.clientY)
            return
        }
        if (event.pointerType === "mouse") cancelPress()
    }

    function onPointerMove(event: PointerEvent): void {
        if (pressTimer == null) return
        if (event.pointerType === "touch") return
        if (!allows(event.pointerType)) return
        if (movedPastSlop(event.clientX, event.clientY)) cancelPress()
    }

    function attach(): void {
        if (attached) return
        attached = true
        node.addEventListener("touchstart", onTouchStart, { passive: true })
        node.addEventListener("touchmove", onTouchMove)
        node.addEventListener("touchend", cancelPress)
        node.addEventListener("touchcancel", cancelPress)
        node.addEventListener("pointerdown", onPointerDown)
        node.addEventListener("pointermove", onPointerMove)
        node.addEventListener("pointerup", cancelPress)
        node.addEventListener("pointercancel", cancelPress)
    }

    function detach(): void {
        if (!attached) return
        attached = false
        cancelPress()
        removeSwallow()
        node.removeEventListener("touchstart", onTouchStart)
        node.removeEventListener("touchmove", onTouchMove)
        node.removeEventListener("touchend", cancelPress)
        node.removeEventListener("touchcancel", cancelPress)
        node.removeEventListener("pointerdown", onPointerDown)
        node.removeEventListener("pointermove", onPointerMove)
        node.removeEventListener("pointerup", cancelPress)
        node.removeEventListener("pointercancel", cancelPress)
    }

    if (enabled) attach()

    return {
        update(o?: { enabled?: boolean }): void {
            let next = o?.enabled !== false
            if (next === enabled) return
            enabled = next
            if (enabled) attach()
            else detach()
        },
        destroy(): void {
            enabled = false
            detach()
        },
    }
}
