import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { MENU_SUBMENU_DELAY_MS, createSubmenuHover, createSubmenuOpenRegistry, type SubmenuAnchor } from "./submenu"
import { createSubmenuAim, type SubmenuAim } from "./submenu-aim"

describe("createSubmenuHover", () => {
    beforeEach(() => {
        vi.useFakeTimers()
    })

    afterEach(() => {
        vi.useRealTimers()
    })

    it("opens at rect.right - 16, rect.top", () => {
        let open: SubmenuAnchor | null = null
        let hover = createSubmenuHover({
            getRect: () => ({ right: 200, top: 40 }),
            isOpen: () => open != null,
            setOpen: (next) => {
                open = next
            },
        })
        hover.open()
        expect(open).toEqual({ x: 200 - 16, y: 40 })
    })

    it("scheduleOpen + leave before delay never opens", () => {
        let open: SubmenuAnchor | null = null
        let hover = createSubmenuHover({
            getRect: () => ({ right: 100, top: 10 }),
            isOpen: () => open != null,
            setOpen: (next) => {
                open = next
            },
        })
        hover.scheduleOpen()
        vi.advanceTimersByTime(MENU_SUBMENU_DELAY_MS - 1)
        hover.scheduleClose()
        vi.advanceTimersByTime(MENU_SUBMENU_DELAY_MS)
        expect(open).toBeNull()
    })

    it("open is a no-op when getRect is undefined", () => {
        let setOpen = vi.fn()
        let hover = createSubmenuHover({
            getRect: () => undefined,
            isOpen: () => false,
            setOpen,
        })
        hover.open()
        expect(setOpen).not.toHaveBeenCalled()
    })

    it("openFromClick ignores scheduleClose until cancelClose", () => {
        let open: SubmenuAnchor | null = null
        let hover = createSubmenuHover({
            getRect: () => ({ right: 80, top: 20 }),
            isOpen: () => open != null,
            setOpen: (next) => {
                open = next
            },
        })
        hover.openFromClick()
        expect(open).toEqual({ x: 64, y: 20 })
        hover.scheduleClose()
        vi.advanceTimersByTime(MENU_SUBMENU_DELAY_MS)
        expect(open).toEqual({ x: 64, y: 20 })
        hover.cancelClose()
        hover.scheduleClose()
        vi.advanceTimersByTime(MENU_SUBMENU_DELAY_MS)
        expect(open).toBeNull()
    })

    it("does not schedule an open while aim.shouldDefer is true", () => {
        let defer = true
        let aim: SubmenuAim = {
            track: () => {},
            shouldDefer: () => defer,
            setSubmenuRect: () => {},
            setSide: () => {},
            destroy: () => {},
        }
        let open: SubmenuAnchor | null = null
        let hover = createSubmenuHover({
            getRect: () => ({ right: 100, top: 10 }),
            isOpen: () => open != null,
            setOpen: (next) => {
                open = next
            },
            aim,
        })
        hover.scheduleOpen()
        vi.advanceTimersByTime(MENU_SUBMENU_DELAY_MS)
        expect(open).toBeNull()
        defer = false
        vi.advanceTimersByTime(MENU_SUBMENU_DELAY_MS)
        expect(open).toEqual({ x: 84, y: 10 })
    })

    it("does not schedule a close while aim.shouldDefer is true", () => {
        let defer = true
        let aim: SubmenuAim = {
            track: () => {},
            shouldDefer: () => defer,
            setSubmenuRect: () => {},
            setSide: () => {},
            destroy: () => {},
        }
        let open: SubmenuAnchor | null = { x: 64, y: 20 }
        let hover = createSubmenuHover({
            getRect: () => ({ right: 80, top: 20 }),
            isOpen: () => open != null,
            setOpen: (next) => {
                open = next
            },
            aim,
        })
        hover.scheduleClose()
        vi.advanceTimersByTime(MENU_SUBMENU_DELAY_MS)
        expect(open).toEqual({ x: 64, y: 20 })
        defer = false
        vi.advanceTimersByTime(MENU_SUBMENU_DELAY_MS)
        expect(open).toBeNull()
    })

    it("uses the 150ms intent delay once a live aim stops deferring", () => {
        let aim = createSubmenuAim({ graceMs: 300 })
        aim.setSubmenuRect({
            x: 200,
            y: 100,
            left: 200,
            top: 100,
            width: 160,
            height: 200,
            right: 360,
            bottom: 300,
            toJSON: () => ({}),
        } as DOMRect)
        aim.setSide("right")
        aim.track(50, 200)
        aim.track(80, 200)
        expect(aim.shouldDefer()).toBe(true)

        let open: SubmenuAnchor | null = null
        let hover = createSubmenuHover({
            getRect: () => ({ right: 100, top: 10 }),
            isOpen: () => open != null,
            setOpen: (next) => {
                open = next
            },
            aim,
        })
        hover.scheduleOpen()
        vi.advanceTimersByTime(MENU_SUBMENU_DELAY_MS)
        expect(open).toBeNull()
        aim.track(80, 10)
        expect(aim.shouldDefer()).toBe(false)
        hover.scheduleOpen()
        vi.advanceTimersByTime(MENU_SUBMENU_DELAY_MS - 1)
        expect(open).toBeNull()
        vi.advanceTimersByTime(1)
        expect(open).toEqual({ x: 84, y: 10 })
    })
})

describe("createSubmenuOpenRegistry", () => {
    it("registerOpen closes the previous; repeat of current is a no-op", () => {
        let registry = createSubmenuOpenRegistry()
        let closeA = vi.fn()
        let closeB = vi.fn()
        registry.registerOpen(closeA)
        expect(closeA).not.toHaveBeenCalled()
        registry.registerOpen(closeB)
        expect(closeA).toHaveBeenCalledTimes(1)
        registry.registerOpen(closeB)
        expect(closeB).not.toHaveBeenCalled()
        expect(closeA).toHaveBeenCalledTimes(1)
    })

    it("unregister of a stale closer does not clear current", () => {
        let registry = createSubmenuOpenRegistry()
        let closeA = vi.fn()
        let closeB = vi.fn()
        registry.registerOpen(closeA)
        registry.unregister(closeB)
        registry.registerOpen(closeB)
        expect(closeA).toHaveBeenCalledTimes(1)
    })
})
