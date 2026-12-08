// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { MENU_HISTORY_STATE, resetHistoryStack } from "./history"
import { MENU_LONG_PRESS_SWALLOW_MS } from "./long-press"
import { MENU_VIEW_MARGIN_PX } from "./place-fixed"
import { createMenuSession, type MenuSession } from "./session"

function installSize(el: HTMLElement, box: { width: number; height: number }): void {
    Object.defineProperty(el, "offsetWidth", { configurable: true, get: () => box.width })
    Object.defineProperty(el, "offsetHeight", { configurable: true, get: () => box.height })
}

async function flush(): Promise<void> {
    await Promise.resolve()
    await Promise.resolve()
    await Promise.resolve()
}

function escKey(init?: KeyboardEventInit): KeyboardEvent {
    return new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true, ...init })
}

describe("createMenuSession", () => {
    let el: HTMLElement
    let innerEl: HTMLElement | undefined
    let invoker: HTMLElement | undefined
    let size: { width: number; height: number }
    let session: MenuSession | undefined
    let inner: MenuSession | undefined
    let animate = vi.fn(() => ({
        finished: Promise.resolve(),
        cancel: vi.fn(),
    }))
    let onClose = vi.fn()

    beforeEach(() => {
        onClose = vi.fn()
        animate = vi.fn(() => ({
            finished: Promise.resolve(),
            cancel: vi.fn(),
        }))
        HTMLElement.prototype.animate = animate as unknown as typeof HTMLElement.prototype.animate

        Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: 2000 })
        Object.defineProperty(window, "innerHeight", { configurable: true, writable: true, value: 2000 })

        vi.spyOn(history, "pushState").mockImplementation(() => {})
        vi.spyOn(history, "go").mockImplementation(() => {})

        el = document.createElement("div")
        el.setAttribute("data-yorozu-menu", "")
        el.tabIndex = -1
        size = { width: 160, height: 100 }
        installSize(el, size)
        document.body.append(el)
    })

    afterEach(() => {
        inner?.destroy()
        inner = undefined
        session?.destroy()
        session = undefined
        innerEl?.remove()
        innerEl = undefined
        invoker?.remove()
        invoker = undefined
        el.remove()
        vi.useRealTimers()
        vi.unstubAllGlobals()
        vi.restoreAllMocks()
        resetHistoryStack()
        Reflect.deleteProperty(HTMLElement.prototype, "animate")
    })

    it("placePointer writes left/top and focuses without scroll", () => {
        let focus = vi.spyOn(el, "focus")
        session = createMenuSession({ onClose })
        session.attach(el)
        session.placePointer({ x: 120, y: 80 })
        expect(el.style.left).toBe("123px")
        expect(el.style.top).toBe("80px")
        expect(focus).toHaveBeenCalledWith({ preventScroll: true })
    })

    it("retries placePointer on rAF when the first measure is 0", () => {
        vi.useFakeTimers()
        vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback): number => {
            return setTimeout(() => cb(0), 0) as unknown as number
        })
        vi.stubGlobal("cancelAnimationFrame", (id: number): void => {
            clearTimeout(id)
        })

        size.width = 0
        size.height = 0
        session = createMenuSession({ onClose })
        session.attach(el)
        session.placePointer({ x: 120, y: 80 })
        expect(el.style.left).toBe("")
        expect(el.style.top).toBe("")

        size.width = 160
        size.height = 100
        vi.advanceTimersToNextTimer()
        expect(el.style.left).toBe("123px")
        expect(el.style.top).toBe("80px")
    })

    it("outside pointerdown closes after the close animation; inside the menu does not", async () => {
        session = createMenuSession({ onClose })
        session.attach(el)
        session.placePointer({ x: 120, y: 80 })

        el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }))
        await flush()
        expect(onClose).not.toHaveBeenCalled()

        document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }))
        expect(onClose).not.toHaveBeenCalled()
        await flush()
        expect(onClose).toHaveBeenCalledTimes(1)
    })

    it("nested sessions do not push history", () => {
        session = createMenuSession({ onClose, nested: true })
        session.attach(el)
        expect(history.pushState).not.toHaveBeenCalled()
    })

    it("non-nested pushState uses { yorozuMenu: 1 } or historyState when passed", () => {
        session = createMenuSession({ onClose })
        session.attach(el)
        expect(history.pushState).toHaveBeenCalledWith(MENU_HISTORY_STATE, "")
        expect(MENU_HISTORY_STATE).toEqual({ yorozuMenu: 1 })
        session.destroy()

        session = createMenuSession({ onClose, historyState: { hostMenu: 1 } })
        session.attach(el)
        expect(history.pushState).toHaveBeenCalledWith({ hostMenu: 1 }, "")
    })

    it("getDurationMs 0 skips animate on open", () => {
        session = createMenuSession({ onClose, getDurationMs: () => 0 })
        session.attach(el)
        session.placePointer({ x: 120, y: 80 })
        expect(animate).not.toHaveBeenCalled()
    })

    it("listenEsc false ignores Escape; default listens", async () => {
        session = createMenuSession({ onClose, listenEsc: false })
        session.attach(el)
        session.placePointer({ x: 120, y: 80 })
        animate.mockClear()
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))
        await flush()
        expect(onClose).not.toHaveBeenCalled()
        expect(animate).not.toHaveBeenCalled()
        session.destroy()

        session = createMenuSession({ onClose })
        session.attach(el)
        session.placePointer({ x: 120, y: 80 })
        animate.mockClear()
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))
        expect(onClose).not.toHaveBeenCalled()
        await flush()
        expect(onClose).toHaveBeenCalledTimes(1)
    })

    it("applyMaxHeightStyle false still sets the CSS variable, not style.maxHeight", () => {
        session = createMenuSession({ onClose })
        session.attach(el)
        session.placePointer({ x: 120, y: 80 }, { withMaxHeight: true, applyMaxHeightStyle: false })
        expect(el.style.getPropertyValue("--yorozu-menu-max-height")).toBe(`${2000 - 2 * MENU_VIEW_MARGIN_PX}px`)
        expect(el.style.maxHeight).toBe("")
        expect(el.style.overflow).toBe("")
    })

    it("placeAbove writes bottom/left and unsets top", () => {
        session = createMenuSession({ onClose })
        session.attach(el)
        session.placePointer({ x: 120, y: 80 })
        session.placeAbove({ bottom: 108, left: 40, right: undefined, origin: "bottom left" })
        expect(el.style.bottom).toBe("108px")
        expect(el.style.left).toBe("40px")
        expect(el.style.right).toBe("unset")
        expect(el.style.top).toBe("unset")
    })

    it("destroy does not call onClose", () => {
        session = createMenuSession({ onClose })
        session.attach(el)
        session.placePointer({ x: 120, y: 80 })
        session.destroy()
        expect(onClose).not.toHaveBeenCalled()
    })

    it("placePointer after close cancels close and opens again", async () => {
        session = createMenuSession({ onClose })
        session.attach(el)
        session.placePointer({ x: 120, y: 80 })
        session.close()
        session.placePointer({ x: 200, y: 90 })
        expect(el.style.left).toBe("203px")
        expect(el.style.top).toBe("90px")
        expect(onClose).not.toHaveBeenCalled()
        document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }))
        await flush()
        expect(onClose).toHaveBeenCalledTimes(1)
    })

    it("close then placeAbove same turn skips onClose", async () => {
        session = createMenuSession({ onClose })
        session.attach(el)
        session.placePointer({ x: 120, y: 80 })
        session.close()
        session.placeAbove({ bottom: 108, left: 40, right: undefined, origin: "bottom left" })
        await flush()
        expect(onClose).not.toHaveBeenCalled()
        expect(el.style.bottom).toBe("108px")
        expect(el.style.left).toBe("40px")
        document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }))
        await flush()
        expect(onClose).toHaveBeenCalledTimes(1)
    })

    it("duration-0 close then placeAbove same turn skips onClose", async () => {
        session = createMenuSession({ onClose, getDurationMs: () => 0 })
        session.attach(el)
        session.placePointer({ x: 120, y: 80 })
        session.close()
        session.placeAbove({ bottom: 108, left: 40, right: undefined, origin: "bottom left" })
        await flush()
        expect(onClose).not.toHaveBeenCalled()
        expect(el.style.bottom).toBe("108px")
        expect(el.style.left).toBe("40px")
        document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }))
        await flush()
        expect(onClose).toHaveBeenCalledTimes(1)
    })

    it("placePointer without withMaxHeight clears leftover max-height", () => {
        session = createMenuSession({ onClose })
        session.attach(el)
        session.placePointer({ x: 120, y: 80 }, { withMaxHeight: true })
        let maxHeight = `${2000 - 2 * MENU_VIEW_MARGIN_PX}px`
        expect(el.style.getPropertyValue("--yorozu-menu-max-height")).toBe(maxHeight)
        expect(el.style.maxHeight).toBe(maxHeight)
        expect(el.style.overflow).toBe("auto")
        session.placePointer({ x: 200, y: 90 })
        expect(el.style.getPropertyValue("--yorozu-menu-max-height")).toBe("")
        expect(el.style.maxHeight).toBe("")
        expect(el.style.overflow).toBe("")
    })

    it("placeAbove clears leftover max-height", () => {
        session = createMenuSession({ onClose })
        session.attach(el)
        session.placePointer({ x: 120, y: 80 }, { withMaxHeight: true })
        session.placeAbove({ bottom: 108, left: 40, right: undefined, origin: "bottom left" })
        expect(el.style.getPropertyValue("--yorozu-menu-max-height")).toBe("")
        expect(el.style.maxHeight).toBe("")
        expect(el.style.overflow).toBe("")
    })

    it("attach same node is idempotent; other node rebinds history", () => {
        session = createMenuSession({ onClose })
        session.attach(el)
        expect(history.pushState).toHaveBeenCalledTimes(1)
        session.attach(el)
        expect(history.pushState).toHaveBeenCalledTimes(1)
        expect(history.go).not.toHaveBeenCalled()

        Object.defineProperty(history, "state", {
            configurable: true,
            get: () => MENU_HISTORY_STATE,
        })
        let other = document.createElement("div")
        other.setAttribute("data-yorozu-menu", "")
        other.tabIndex = -1
        installSize(other, size)
        document.body.append(other)
        try {
            session.attach(other)
            expect(history.go).toHaveBeenCalledWith(-1)
            expect(history.pushState).toHaveBeenCalledTimes(2)
        } finally {
            other.remove()
            Reflect.deleteProperty(history, "state")
        }
    })

    it("duration-0 close then placePointer same turn skips onClose", async () => {
        session = createMenuSession({ onClose, getDurationMs: () => 0 })
        session.attach(el)
        session.placePointer({ x: 120, y: 80 })
        session.close()
        session.placePointer({ x: 200, y: 90 })
        await flush()
        expect(onClose).not.toHaveBeenCalled()
        expect(history.go).not.toHaveBeenCalled()
        expect(el.style.left).toBe("203px")
        expect(el.style.top).toBe("90px")
        document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }))
        await flush()
        expect(onClose).toHaveBeenCalledTimes(1)
    })

    it("duration-0 close then destroy same turn skips onClose", async () => {
        session = createMenuSession({ onClose, getDurationMs: () => 0 })
        session.attach(el)
        session.placePointer({ x: 120, y: 80 })
        session.close()
        session.destroy()
        await flush()
        expect(onClose).not.toHaveBeenCalled()
    })

    it("one Escape closes only the innermost session", async () => {
        let innerClose = vi.fn()
        innerEl = document.createElement("div")
        innerEl.setAttribute("data-yorozu-menu", "")
        innerEl.tabIndex = -1
        installSize(innerEl, size)
        document.body.append(innerEl)

        session = createMenuSession({ onClose, nested: true, getDurationMs: () => 0 })
        inner = createMenuSession({ onClose: innerClose, nested: true, getDurationMs: () => 0 })
        session.attach(el)
        inner.attach(innerEl)
        session.placePointer({ x: 120, y: 80 })
        inner.placePointer({ x: 280, y: 80 })

        let islandClose = vi.fn()
        let onIsland = (event: KeyboardEvent): void => {
            if (event.key === "Escape" && !event.defaultPrevented) islandClose()
        }
        document.addEventListener("keydown", onIsland)
        try {
            let event = escKey()
            innerEl.dispatchEvent(event)
            await flush()
            expect(onClose).not.toHaveBeenCalled()
            expect(event.defaultPrevented).toBe(true)
            expect(islandClose).not.toHaveBeenCalled()
            expect(innerClose).toHaveBeenCalledTimes(1)
            expect(innerClose).toHaveBeenCalledWith("escape")
        } finally {
            document.removeEventListener("keydown", onIsland)
        }
    })

    it("ignores composing Escape and keyCode 229", async () => {
        session = createMenuSession({ onClose, getDurationMs: () => 0 })
        session.attach(el)
        session.placePointer({ x: 120, y: 80 })

        el.dispatchEvent(escKey({ isComposing: true }))
        await flush()
        expect(onClose).not.toHaveBeenCalled()

        let process = escKey()
        Object.defineProperty(process, "keyCode", { configurable: true, value: 229 })
        el.dispatchEvent(process)
        await flush()
        expect(onClose).not.toHaveBeenCalled()
    })

    it("restores the invoker on Escape and skips restore on select", async () => {
        invoker = document.createElement("button")
        invoker.textContent = "Open"
        document.body.append(invoker)
        invoker.focus()

        session = createMenuSession({ onClose, getDurationMs: () => 0 })
        session.attach(el)
        session.placePointer({ x: 120, y: 80 })
        expect(document.activeElement).toBe(el)

        el.dispatchEvent(escKey())
        await flush()
        expect(document.activeElement).toBe(invoker)
        expect(onClose).toHaveBeenCalledWith("escape")

        onClose.mockClear()
        session.destroy()
        invoker.focus()
        session = createMenuSession({ onClose, getDurationMs: () => 0, invoker })
        session.attach(el)
        session.placePointer({ x: 120, y: 80 })
        session.close("select")
        await flush()
        expect(onClose).toHaveBeenCalledWith("select")
        expect(document.activeElement).toBe(el)
    })

    it("a nested session restores focus to its parent item", async () => {
        let innerClose = vi.fn()
        let parentItem = document.createElement("div")
        parentItem.setAttribute("role", "menuitem")
        parentItem.tabIndex = 0
        el.append(parentItem)
        innerEl = document.createElement("div")
        innerEl.setAttribute("data-yorozu-menu", "")
        innerEl.tabIndex = -1
        installSize(innerEl, size)
        document.body.append(innerEl)

        session = createMenuSession({ onClose, nested: true, getDurationMs: () => 0 })
        inner = createMenuSession({
            onClose: innerClose,
            nested: true,
            getDurationMs: () => 0,
            invoker: parentItem,
        })
        session.attach(el)
        session.placePointer({ x: 120, y: 80 })
        parentItem.focus()
        inner.attach(innerEl)
        inner.placePointer({ x: 280, y: 80 })
        expect(document.activeElement).toBe(innerEl)

        innerEl.dispatchEvent(escKey())
        await flush()
        expect(onClose).not.toHaveBeenCalled()
        expect(document.activeElement).toBe(parentItem)
        expect(innerClose).toHaveBeenCalledWith("escape")
    })

    it("swallows the click that completes an outside pointerdown", async () => {
        let hits = vi.fn()
        document.body.addEventListener("click", hits)
        try {
            session = createMenuSession({ onClose, getDurationMs: () => 0 })
            session.attach(el)
            session.placePointer({ x: 120, y: 80 })
            document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }))
            await flush()
            expect(onClose).toHaveBeenCalledTimes(1)
            let click = new MouseEvent("click", { bubbles: true, cancelable: true })
            document.body.dispatchEvent(click)
            expect(click.defaultPrevented).toBe(true)
            expect(hits).not.toHaveBeenCalled()
            expect(onClose).toHaveBeenCalledWith("outside")
        } finally {
            document.body.removeEventListener("click", hits)
        }
    })

    it("a second Escape closes the parent after the inner session is gone", async () => {
        let innerClose = vi.fn()
        innerEl = document.createElement("div")
        innerEl.setAttribute("data-yorozu-menu", "")
        innerEl.tabIndex = -1
        installSize(innerEl, size)
        document.body.append(innerEl)

        session = createMenuSession({ onClose, nested: true, getDurationMs: () => 0 })
        inner = createMenuSession({ onClose: innerClose, nested: true, getDurationMs: () => 0 })
        session.attach(el)
        inner.attach(innerEl)
        session.placePointer({ x: 120, y: 80 })
        inner.placePointer({ x: 280, y: 80 })
        innerEl.dispatchEvent(escKey())
        await flush()
        expect(innerClose).toHaveBeenCalledTimes(1)
        expect(onClose).not.toHaveBeenCalled()
        el.dispatchEvent(escKey())
        await flush()
        expect(onClose).toHaveBeenCalledWith("escape")
    })

    it("close() reports api", async () => {
        session = createMenuSession({ onClose, getDurationMs: () => 0 })
        session.attach(el)
        session.placePointer({ x: 120, y: 80 })
        session.close()
        await flush()
        expect(onClose).toHaveBeenCalledWith("api")
    })

    it("level low skips animate on open", () => {
        session = createMenuSession({ onClose, level: () => "low" })
        session.attach(el)
        session.placePointer({ x: 120, y: 80 })
        expect(animate).not.toHaveBeenCalled()
    })

    it("does not swallow a later click after an outside right-click", async () => {
        let hits = vi.fn()
        document.body.addEventListener("click", hits)
        try {
            session = createMenuSession({ onClose, getDurationMs: () => 0 })
            session.attach(el)
            session.placePointer({ x: 120, y: 80 })
            document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 2 }))
            document.body.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2 }))
            await flush()
            expect(onClose).toHaveBeenCalledWith("outside")
            let click = new MouseEvent("click", { bubbles: true, cancelable: true })
            document.body.dispatchEvent(click)
            expect(click.defaultPrevented).toBe(false)
            expect(hits).toHaveBeenCalledTimes(1)
        } finally {
            document.body.removeEventListener("click", hits)
        }
    })

    it("does not swallow a click after the outside pointer gesture is cancelled", async () => {
        let hits = vi.fn()
        document.body.addEventListener("click", hits)
        try {
            session = createMenuSession({ onClose, getDurationMs: () => 0 })
            session.attach(el)
            session.placePointer({ x: 120, y: 80 })
            document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 }))
            document.body.dispatchEvent(new PointerEvent("pointercancel", { bubbles: true }))
            await flush()
            let click = new MouseEvent("click", { bubbles: true, cancelable: true })
            document.body.dispatchEvent(click)
            expect(click.defaultPrevented).toBe(false)
            expect(hits).toHaveBeenCalledTimes(1)
        } finally {
            document.body.removeEventListener("click", hits)
        }
    })

    it("does not swallow the click of a later pointer gesture", async () => {
        let hits = vi.fn()
        document.body.addEventListener("click", hits)
        try {
            session = createMenuSession({ onClose, getDurationMs: () => 0 })
            session.attach(el)
            session.placePointer({ x: 120, y: 80 })
            document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 }))
            document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 }))
            let click = new MouseEvent("click", { bubbles: true, cancelable: true })
            document.body.dispatchEvent(click)
            expect(click.defaultPrevented).toBe(false)
            expect(hits).toHaveBeenCalledTimes(1)
        } finally {
            document.body.removeEventListener("click", hits)
        }
    })

    it("drops the outside-click swallow when the swallow window elapses", async () => {
        vi.useFakeTimers()
        let hits = vi.fn()
        document.body.addEventListener("click", hits)
        try {
            session = createMenuSession({ onClose, getDurationMs: () => 0 })
            session.attach(el)
            session.placePointer({ x: 120, y: 80 })
            document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 }))
            await flush()
            await vi.advanceTimersByTimeAsync(MENU_LONG_PRESS_SWALLOW_MS)
            let click = new MouseEvent("click", { bubbles: true, cancelable: true })
            document.body.dispatchEvent(click)
            expect(click.defaultPrevented).toBe(false)
            expect(hits).toHaveBeenCalledTimes(1)
        } finally {
            document.body.removeEventListener("click", hits)
            vi.useRealTimers()
        }
    })

    it("does not swallow the outside click when swallowOutsideClick is false", async () => {
        let hits = vi.fn()
        document.body.addEventListener("click", hits)
        try {
            session = createMenuSession({ onClose, getDurationMs: () => 0, swallowOutsideClick: false })
            session.attach(el)
            session.placePointer({ x: 120, y: 80 })
            document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }))
            await flush()
            expect(onClose).toHaveBeenCalledWith("outside")
            let click = new MouseEvent("click", { bubbles: true, cancelable: true })
            document.body.dispatchEvent(click)
            expect(click.defaultPrevented).toBe(false)
            expect(hits).toHaveBeenCalledTimes(1)
        } finally {
            document.body.removeEventListener("click", hits)
        }
    })

    it("focusOnOpen false places the menu without moving focus and skips the invoker on close", async () => {
        invoker = document.createElement("button")
        document.body.append(invoker)
        invoker.focus()
        let focus = vi.spyOn(el, "focus")
        session = createMenuSession({ onClose, focusOnOpen: false, history: false, invoker })
        session.attach(el)
        session.placeAbove({ bottom: 80, left: 12, right: undefined, origin: "bottom left" })
        expect(focus).not.toHaveBeenCalled()
        expect(document.activeElement).toBe(invoker)
        expect(history.pushState).not.toHaveBeenCalled()
        let other = document.createElement("textarea")
        document.body.append(other)
        other.focus()
        session.close("escape")
        await flush()
        expect(onClose).toHaveBeenCalledWith("escape")
        expect(document.activeElement).toBe(other)
        other.remove()
    })

    it("focusOnOpen false still restores the invoker when focus had moved into the menu", async () => {
        invoker = document.createElement("button")
        document.body.append(invoker)
        invoker.focus()
        let item = document.createElement("button")
        item.setAttribute("role", "menuitem")
        el.append(item)
        session = createMenuSession({ onClose, focusOnOpen: () => false, history: false })
        session.attach(el)
        session.placeAbove({ bottom: 80, left: 12, right: undefined, origin: "bottom left" })
        item.focus()
        session.close("escape")
        await flush()
        expect(document.activeElement).toBe(invoker)
    })
})
