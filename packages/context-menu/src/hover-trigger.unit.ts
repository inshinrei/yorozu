// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
    MENU_HOVER_CLOSE_GRACE_MS,
    MENU_HOVER_OPEN_DELAY_MS,
    MENU_HOVER_PINNED_GRACE_MS,
    bindMenuHoverTrigger,
    bridgeBox,
    inHoverCorridor,
    type MenuHoverTrigger,
} from "./hover-trigger"

type R = { left: number; top: number; right: number; bottom: number }
let TRIGGER: R = { left: 10, top: 500, right: 46, bottom: 536 }
let MENU: R = { left: 10, top: 300, right: 230, bottom: 492 }

function rect(r: R): DOMRect {
    return { ...r, x: r.left, y: r.top, width: r.right - r.left, height: r.bottom - r.top, toJSON: () => r } as DOMRect
}

function pe(type: string, x: number, y: number, pointerType = "mouse"): PointerEvent {
    return new PointerEvent(type, { bubbles: true, clientX: x, clientY: y, pointerType })
}

describe("inHoverCorridor", () => {
    it("covers trigger, menu, the gap and the safe triangle", () => {
        expect(inHoverCorridor({ x: 20, y: 520 }, TRIGGER, MENU, null)).toBe(true)
        expect(inHoverCorridor({ x: 100, y: 400 }, TRIGGER, MENU, null)).toBe(true)
        expect(inHoverCorridor({ x: 30, y: 496 }, TRIGGER, MENU, null)).toBe(true)
        expect(inHoverCorridor({ x: 120, y: 498 }, TRIGGER, MENU, null)).toBe(false)
        expect(inHoverCorridor({ x: 120, y: 498 }, TRIGGER, MENU, { x: 40, y: 500 })).toBe(false)
        expect(inHoverCorridor({ x: 60, y: 498 }, TRIGGER, MENU, { x: 40, y: 500 })).toBe(true)
        expect(inHoverCorridor({ x: 300, y: 520 }, TRIGGER, MENU, { x: 40, y: 500 })).toBe(false)
        expect(inHoverCorridor({ x: 20, y: 520 }, TRIGGER, null, null)).toBe(true)
        expect(inHoverCorridor({ x: 100, y: 400 }, TRIGGER, null, null)).toBe(false)
    })

    it("bridges the gap on the separating axis", () => {
        expect(bridgeBox(TRIGGER, MENU)).toEqual({ left: 10, right: 46, top: 492, bottom: 500 })
        expect(bridgeBox(TRIGGER, { left: 60, top: 500, right: 200, bottom: 600 })).toEqual({
            left: 46,
            right: 60,
            top: 500,
            bottom: 536,
        })
    })
})

describe("bindMenuHoverTrigger", () => {
    let trigger: HTMLButtonElement
    let menu: HTMLElement | null
    let open: boolean
    let onOpen = vi.fn()
    let onClose = vi.fn()
    let h: MenuHoverTrigger

    beforeEach(() => {
        vi.useFakeTimers()
        trigger = document.createElement("button")
        document.body.append(trigger)
        trigger.getBoundingClientRect = () => rect(TRIGGER)
        open = false
        menu = null
        onOpen = vi.fn(() => {
            open = true
            menu = document.createElement("div")
            menu.getBoundingClientRect = () => rect(MENU)
        })
        onClose = vi.fn(() => {
            open = false
            menu = null
        })
        h = bindMenuHoverTrigger(trigger, { getMenu: () => menu, isOpen: () => open, onOpen, onClose })
    })

    afterEach(() => {
        h.destroy()
        trigger.remove()
        vi.useRealTimers()
    })

    it("opens on hover after the delay and never moves focus", () => {
        trigger.dispatchEvent(pe("pointerenter", 20, 520))
        vi.advanceTimersByTime(MENU_HOVER_OPEN_DELAY_MS - 1)
        expect(onOpen).not.toHaveBeenCalled()
        vi.advanceTimersByTime(1)
        expect(onOpen).toHaveBeenCalledWith("hover", "none")
        expect(h.source).toBe("hover")
    })

    it("a quick pass over the trigger does not open", () => {
        trigger.dispatchEvent(pe("pointerenter", 20, 520))
        vi.advanceTimersByTime(80)
        trigger.dispatchEvent(pe("pointerleave", 60, 520))
        vi.advanceTimersByTime(500)
        expect(onOpen).not.toHaveBeenCalled()
    })

    it("moving up through the gap into the menu keeps it open", () => {
        trigger.dispatchEvent(pe("pointerenter", 20, 520))
        vi.advanceTimersByTime(MENU_HOVER_OPEN_DELAY_MS)
        trigger.dispatchEvent(pe("pointerleave", 30, 499))
        document.dispatchEvent(pe("pointermove", 30, 496))
        vi.advanceTimersByTime(MENU_HOVER_CLOSE_GRACE_MS + 50)
        document.dispatchEvent(pe("pointermove", 120, 420))
        vi.advanceTimersByTime(1000)
        expect(onClose).not.toHaveBeenCalled()
    })

    it("a diagonal move inside the safe triangle keeps it open", () => {
        trigger.dispatchEvent(pe("pointerenter", 40, 510))
        vi.advanceTimersByTime(MENU_HOVER_OPEN_DELAY_MS)
        trigger.dispatchEvent(pe("pointerleave", 46, 501))
        document.dispatchEvent(pe("pointermove", 110, 496))
        vi.advanceTimersByTime(MENU_HOVER_CLOSE_GRACE_MS + 50)
        expect(onClose).not.toHaveBeenCalled()
    })

    it("leaving the viewport starts the close grace", () => {
        trigger.dispatchEvent(pe("pointerenter", 20, 520))
        vi.advanceTimersByTime(MENU_HOVER_OPEN_DELAY_MS)
        trigger.dispatchEvent(pe("pointerleave", 30, 499))
        document.documentElement.dispatchEvent(pe("pointerleave", 0, 0, "mouse"))
        vi.advanceTimersByTime(MENU_HOVER_CLOSE_GRACE_MS - 1)
        expect(onClose).not.toHaveBeenCalled()
        vi.advanceTimersByTime(1)
        expect(onClose).toHaveBeenCalledWith("leave")
    })

    it("leaving closes after the grace, re-entering cancels it", () => {
        trigger.dispatchEvent(pe("pointerenter", 20, 520))
        vi.advanceTimersByTime(MENU_HOVER_OPEN_DELAY_MS)
        trigger.dispatchEvent(pe("pointerleave", 46, 520))
        document.dispatchEvent(pe("pointermove", 300, 600))
        vi.advanceTimersByTime(MENU_HOVER_CLOSE_GRACE_MS - 10)
        document.dispatchEvent(pe("pointermove", 100, 400))
        vi.advanceTimersByTime(500)
        expect(onClose).not.toHaveBeenCalled()
        document.dispatchEvent(pe("pointermove", 400, 700))
        vi.advanceTimersByTime(MENU_HOVER_CLOSE_GRACE_MS)
        expect(onClose).toHaveBeenCalledWith("leave")
    })

    it("a jump far away still closes: the triangle apex is clamped to the trigger", () => {
        trigger.dispatchEvent(pe("pointerenter", 20, 520))
        vi.advanceTimersByTime(MENU_HOVER_OPEN_DELAY_MS)
        trigger.dispatchEvent(pe("pointerleave", 420, 220))
        document.dispatchEvent(pe("pointermove", 420, 220))
        vi.advanceTimersByTime(MENU_HOVER_CLOSE_GRACE_MS)
        expect(onClose).toHaveBeenCalledWith("leave")
    })

    it("a click opens at once, pins a hover menu, and a second click closes", () => {
        trigger.dispatchEvent(pe("pointerdown", 20, 520))
        trigger.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }))
        expect(onOpen).toHaveBeenCalledWith("click", "none")
        document.dispatchEvent(pe("pointermove", 400, 700))
        vi.advanceTimersByTime(MENU_HOVER_CLOSE_GRACE_MS + 10)
        expect(onClose).not.toHaveBeenCalled()
        vi.advanceTimersByTime(MENU_HOVER_PINNED_GRACE_MS)
        expect(onClose).toHaveBeenCalledWith("leave")

        trigger.dispatchEvent(pe("pointerenter", 20, 520))
        vi.advanceTimersByTime(MENU_HOVER_OPEN_DELAY_MS)
        trigger.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }))
        expect(h.source).toBe("click")
        trigger.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }))
        expect(onClose).toHaveBeenLastCalledWith("toggle")
    })

    it("a synthetic click on a closed trigger opens", () => {
        trigger.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 0 }))
        expect(onOpen).toHaveBeenCalledWith("keyboard", "first")
    })

    it("a synthetic click still opens after ArrowDown without notifyClosed", () => {
        trigger.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true }))
        expect(onOpen).toHaveBeenCalledWith("keyboard", "first")
        open = false
        menu = null
        trigger.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 0 }))
        expect(onOpen).toHaveBeenCalledTimes(2)
        expect(onOpen).toHaveBeenLastCalledWith("keyboard", "first")
    })

    it("a synthetic click still opens after Enter without notifyClosed", () => {
        trigger.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }))
        expect(onOpen).toHaveBeenCalledWith("keyboard", "first")
        open = false
        menu = null
        trigger.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 0 }))
        expect(onOpen).toHaveBeenCalledTimes(2)
        expect(onOpen).toHaveBeenLastCalledWith("keyboard", "first")
    })

    it("pinnedGraceMs null keeps a clicked menu open on leave", () => {
        h.destroy()
        h = bindMenuHoverTrigger(trigger, {
            getMenu: () => menu,
            isOpen: () => open,
            onOpen,
            onClose,
            pinnedGraceMs: null,
        })
        trigger.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }))
        document.dispatchEvent(pe("pointermove", 400, 700))
        vi.advanceTimersByTime(5000)
        expect(onClose).not.toHaveBeenCalled()
    })

    it("keyboard opens with first or last focus and ignores pointer leave", () => {
        trigger.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }))
        expect(onOpen).toHaveBeenCalledWith("keyboard", "first")
        trigger.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true, cancelable: true }))
        expect(onOpen).toHaveBeenLastCalledWith("keyboard", "last")
        trigger.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 0 }))
        document.dispatchEvent(pe("pointermove", 400, 700))
        vi.advanceTimersByTime(5000)
        expect(onClose).not.toHaveBeenCalled()
    })

    it("touch never opens on hover and a tap toggles", () => {
        trigger.dispatchEvent(pe("pointerenter", 20, 520, "touch"))
        vi.advanceTimersByTime(500)
        expect(onOpen).not.toHaveBeenCalled()
        trigger.dispatchEvent(pe("pointerdown", 20, 520, "touch"))
        trigger.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }))
        expect(onOpen).toHaveBeenCalledWith("touch", "none")
        trigger.dispatchEvent(pe("pointerdown", 20, 520, "touch"))
        trigger.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }))
        expect(onClose).toHaveBeenCalledWith("toggle")
    })

    it("a synthetic click still opens as keyboard after a touch tap without notifyClosed", () => {
        trigger.dispatchEvent(pe("pointerdown", 20, 520, "touch"))
        trigger.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }))
        expect(onOpen).toHaveBeenCalledWith("touch", "none")
        open = false
        menu = null
        trigger.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 0 }))
        expect(onOpen).toHaveBeenCalledTimes(2)
        expect(onOpen).toHaveBeenLastCalledWith("keyboard", "first")
    })

    it("enabled false and notifyClosed reset timers", () => {
        h.update({ enabled: false })
        trigger.dispatchEvent(pe("pointerenter", 20, 520))
        vi.advanceTimersByTime(500)
        expect(onOpen).not.toHaveBeenCalled()
        h.update({ enabled: true })
        trigger.dispatchEvent(pe("pointerenter", 20, 520))
        vi.advanceTimersByTime(MENU_HOVER_OPEN_DELAY_MS)
        open = false
        h.notifyClosed()
        expect(h.source).toBe(null)
        document.dispatchEvent(pe("pointermove", 400, 700))
        vi.advanceTimersByTime(1000)
        expect(onClose).not.toHaveBeenCalled()
    })
})
