import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { MENU_SUBMENU_AIM_GRACE_MS, MENU_SUBMENU_AIM_SLACK_PX, createSubmenuAim } from "./submenu-aim"

function box(left: number, top: number, width: number, height: number): DOMRect {
    return {
        x: left,
        y: top,
        left,
        top,
        width,
        height,
        right: left + width,
        bottom: top + height,
        toJSON: () => ({}),
    } as DOMRect
}

describe("createSubmenuAim", () => {
    beforeEach(() => {
        vi.useFakeTimers()
    })

    afterEach(() => {
        vi.useRealTimers()
    })

    it("does not defer until a submenu rect and a previous point exist", () => {
        let aim = createSubmenuAim()
        expect(MENU_SUBMENU_AIM_SLACK_PX).toBe(4)
        expect(MENU_SUBMENU_AIM_GRACE_MS).toBe(300)
        expect(aim.shouldDefer()).toBe(false)
        aim.track(40, 200)
        expect(aim.shouldDefer()).toBe(false)
        aim.setSubmenuRect(box(200, 100, 160, 200))
        expect(aim.shouldDefer()).toBe(false)
    })

    it("defers while the pointer moves inside the right-edge triangle", () => {
        let aim = createSubmenuAim()
        aim.setSubmenuRect(box(200, 100, 160, 200))
        aim.setSide("right")
        aim.track(50, 200)
        aim.track(80, 200)
        expect(aim.shouldDefer()).toBe(true)
    })

    it("stops deferring as soon as the pointer leaves the triangle", () => {
        let aim = createSubmenuAim()
        aim.setSubmenuRect(box(200, 100, 160, 200))
        aim.setSide("right")
        aim.track(50, 200)
        aim.track(80, 200)
        expect(aim.shouldDefer()).toBe(true)
        aim.track(80, 10)
        expect(aim.shouldDefer()).toBe(false)
    })

    it("stops deferring after graceMs if the pointer stops inside the triangle", () => {
        let aim = createSubmenuAim()
        aim.setSubmenuRect(box(200, 100, 160, 200))
        aim.setSide("right")
        aim.track(50, 200)
        aim.track(80, 200)
        expect(aim.shouldDefer()).toBe(true)
        vi.advanceTimersByTime(MENU_SUBMENU_AIM_GRACE_MS - 1)
        expect(aim.shouldDefer()).toBe(true)
        vi.advanceTimersByTime(1)
        expect(aim.shouldDefer()).toBe(false)
    })

    it("restarts grace when the pointer keeps moving inside the triangle", () => {
        let aim = createSubmenuAim()
        aim.setSubmenuRect(box(200, 100, 160, 200))
        aim.setSide("right")
        aim.track(50, 200)
        aim.track(80, 200)
        vi.advanceTimersByTime(MENU_SUBMENU_AIM_GRACE_MS - 50)
        aim.track(110, 200)
        vi.advanceTimersByTime(MENU_SUBMENU_AIM_GRACE_MS - 1)
        expect(aim.shouldDefer()).toBe(true)
        vi.advanceTimersByTime(1)
        expect(aim.shouldDefer()).toBe(false)
    })

    it("uses the right edge as the near side when the submenu opens left", () => {
        let aim = createSubmenuAim()
        aim.setSubmenuRect(box(40, 100, 160, 200))
        aim.setSide("left")
        aim.track(400, 200)
        aim.track(360, 200)
        expect(aim.shouldDefer()).toBe(true)
        aim.track(360, 10)
        expect(aim.shouldDefer()).toBe(false)
    })

    it("honors custom slackPx and graceMs", () => {
        let aim = createSubmenuAim({ slackPx: 0, graceMs: 40 })
        aim.setSubmenuRect(box(200, 100, 160, 200))
        aim.setSide("right")
        aim.track(50, 200)
        aim.track(80, 200)
        vi.advanceTimersByTime(39)
        expect(aim.shouldDefer()).toBe(true)
        vi.advanceTimersByTime(1)
        expect(aim.shouldDefer()).toBe(false)
    })

    it("clears deferral when the submenu rect is removed or destroyed", () => {
        let aim = createSubmenuAim()
        aim.setSubmenuRect(box(200, 100, 160, 200))
        aim.track(50, 200)
        aim.track(80, 200)
        expect(aim.shouldDefer()).toBe(true)
        aim.setSubmenuRect(null)
        expect(aim.shouldDefer()).toBe(false)
        aim.setSubmenuRect(box(200, 100, 160, 200))
        aim.track(50, 200)
        aim.track(80, 200)
        expect(aim.shouldDefer()).toBe(true)
        aim.destroy()
        expect(aim.shouldDefer()).toBe(false)
        vi.advanceTimersByTime(MENU_SUBMENU_AIM_GRACE_MS)
        expect(aim.shouldDefer()).toBe(false)
    })
})
