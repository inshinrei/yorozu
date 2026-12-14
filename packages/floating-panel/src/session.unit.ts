// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { Playback } from "@yorozu/animations"
import { createFakeAnimate } from "../../animations/src/_test/fake-animate"
import { resetHistoryStack } from "../../context-menu/src/history"
import {
    createFloatingPanel,
    type FloatingPanel,
    type FloatingPanelCloseReason,
    type FloatingPanelConfig,
    type SnapEdge,
} from "./session"

function key(name: string, init?: KeyboardEventInit): KeyboardEvent {
    return new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true, ...init })
}

function pointer(type: string, x: number, y: number): PointerEvent {
    return new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        button: 0,
        pointerId: 1,
        clientX: x,
        clientY: y,
    })
}

type Pill = HTMLButtonElement & { restore?: () => Playback }

describe("createFloatingPanel", () => {
    let el: HTMLElement
    let handle: HTMLElement
    let button: HTMLButtonElement
    let outside: HTMLElement
    let panel: FloatingPanel | undefined
    let onClose: ReturnType<typeof vi.fn<(reason: FloatingPanelCloseReason) => void>>
    let onSnap: ReturnType<typeof vi.fn<(edges: readonly SnapEdge[]) => void>>
    let onMinimize: ReturnType<typeof vi.fn<() => void>>

    function mount(extra: Partial<FloatingPanelConfig> = {}): FloatingPanel {
        panel = createFloatingPanel({
            el,
            handle,
            label: "Panel",
            level: () => "low",
            onClose,
            onSnap,
            onMinimize,
            ...extra,
        })
        return panel
    }

    beforeEach(() => {
        onClose = vi.fn()
        onSnap = vi.fn()
        onMinimize = vi.fn()
        Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: 1200 })
        Object.defineProperty(window, "innerHeight", { configurable: true, writable: true, value: 800 })
        vi.spyOn(history, "pushState").mockImplementation(() => {})
        vi.spyOn(history, "go").mockImplementation(() => {})
        sessionStorage.clear()

        el = document.createElement("div")
        handle = document.createElement("div")
        handle.tabIndex = 0
        button = document.createElement("button")
        button.textContent = "More"
        handle.append(button)
        outside = document.createElement("div")
        el.append(handle)
        document.body.append(el, outside)
    })

    afterEach(() => {
        panel?.destroy()
        resetHistoryStack()
        panel = undefined
        el.remove()
        outside.remove()
        sessionStorage.clear()
        vi.restoreAllMocks()
        Reflect.deleteProperty(history, "state")
    })

    it("open places the default top-right box", async () => {
        panel = mount()
        await panel.open().done
        expect(panel.phase).toBe("open")
        expect(panel.box()).toEqual({ x: 776, y: 76, w: 400, h: 640 })
        expect(el.style.left).toBe("776px")
        expect(el.style.top).toBe("76px")
        expect(el.style.width).toBe("400px")
        expect(el.style.height).toBe("640px")
        expect(el.getAttribute("role")).toBe("dialog")
        expect(el.getAttribute("aria-modal")).toBe("false")
        expect(el.getAttribute("aria-label")).toBe("Panel")
        expect(el.dataset.layout).toBe("free")
    })

    it("outside pointerdown stays open", async () => {
        panel = mount()
        await panel.open().done
        outside.dispatchEvent(pointer("pointerdown", 0, 0))
        expect(panel.phase).toBe("open")
        expect(onClose).not.toHaveBeenCalled()
    })

    it("Tab is not default-prevented", async () => {
        panel = mount()
        await panel.open().done
        let event = key("Tab")
        handle.dispatchEvent(event)
        expect(event.defaultPrevented).toBe(false)
    })

    it("Escape outside does nothing", async () => {
        panel = mount()
        await panel.open().done
        outside.tabIndex = 0
        outside.focus()
        let event = key("Escape")
        document.dispatchEvent(event)
        expect(event.defaultPrevented).toBe(false)
        expect(panel.phase).toBe("open")
        expect(onClose).not.toHaveBeenCalled()
    })

    it("Escape inside closes with escape", async () => {
        panel = mount()
        await panel.open().done
        handle.focus()
        document.dispatchEvent(key("Escape"))
        expect(panel.phase).toBe("closing")
        await Promise.resolve()
        expect(onClose).toHaveBeenCalledWith("escape")
        expect(panel.phase).toBe("closed")
    })

    it("ignores Escape while composing", async () => {
        panel = mount()
        await panel.open().done
        handle.focus()
        document.dispatchEvent(key("Escape", { isComposing: true }))
        expect(panel.phase).toBe("open")
        expect(onClose).not.toHaveBeenCalled()
    })

    it("F6 moves focus to the target and back", async () => {
        let target = document.createElement("button")
        document.body.append(target)
        panel = mount({ focusCycle: { targets: () => [target] } })
        await panel.open().done
        handle.focus()
        document.dispatchEvent(key("F6"))
        expect(document.activeElement).toBe(target)
        document.dispatchEvent(key("F6"))
        expect(document.activeElement).toBe(handle)
        target.remove()
    })

    it("arrow keys move, Shift uses 96, and Alt+arrow resizes", async () => {
        panel = mount()
        await panel.open().done
        panel.moveTo(300, 76)
        handle.dispatchEvent(key("ArrowLeft"))
        expect(panel.box().x).toBe(276)
        handle.dispatchEvent(key("ArrowRight", { shiftKey: true }))
        expect(panel.box().x).toBe(372)
        handle.dispatchEvent(key("ArrowRight", { altKey: true }))
        expect(panel.box().w).toBe(424)
        expect(panel.box().x).toBe(372)
    })

    it("drag on the handle moves", async () => {
        panel = mount()
        await panel.open().done
        handle.dispatchEvent(pointer("pointerdown", 100, 100))
        handle.dispatchEvent(pointer("pointermove", 20, 100))
        expect(panel.box().x).toBe(696)
        expect(panel.box().y).toBe(76)
    })

    it("drag on a button inside the handle does not move", async () => {
        panel = mount()
        await panel.open().done
        button.dispatchEvent(pointer("pointerdown", 100, 100))
        button.dispatchEvent(pointer("pointermove", 20, 100))
        button.dispatchEvent(pointer("pointerup", 20, 100))
        expect(panel.box()).toEqual({ x: 776, y: 76, w: 400, h: 640 })
        expect(onSnap).not.toHaveBeenCalled()
    })

    it("release near the edge sets data-snap and calls onSnap", async () => {
        panel = mount()
        await panel.open().done
        handle.dispatchEvent(pointer("pointerdown", 100, 100))
        handle.dispatchEvent(pointer("pointermove", 80, 100))
        handle.dispatchEvent(pointer("pointerup", 80, 100))
        expect(panel.box().x).toBe(784)
        expect(el.getAttribute("data-snap")).toBe("right")
        expect(onSnap).toHaveBeenCalledWith(["right"])
    })

    it("width under 900 uses the bottom layout and a handle drag does not move it", async () => {
        window.innerWidth = 800
        window.innerHeight = 1000
        panel = mount()
        await panel.open().done
        expect(el.dataset.layout).toBe("narrow")
        expect(panel.box()).toEqual({ x: 16, y: 264, w: 768, h: 720 })
        handle.dispatchEvent(pointer("pointerdown", 10, 10))
        handle.dispatchEvent(pointer("pointermove", 80, 40))
        handle.dispatchEvent(pointer("pointerup", 80, 40))
        expect(panel.box()).toEqual({ x: 16, y: 264, w: 768, h: 720 })
        handle.dispatchEvent(key("ArrowRight"))
        expect(panel.box().x).toBe(16)
    })

    it("direction rtl mirrors the default dock and ArrowLeft still decreases x", async () => {
        el.style.direction = "rtl"
        panel = mount()
        await panel.open().done
        expect(panel.box()).toEqual({ x: 24, y: 76, w: 400, h: 640 })
        handle.dispatchEvent(key("ArrowLeft"))
        expect(panel.box().x).toBeLessThan(24)
    })

    it("opening narrow then widening uses the dock for the wide container", async () => {
        window.innerWidth = 800
        window.innerHeight = 1000
        panel = mount()
        await panel.open().done
        expect(el.dataset.layout).toBe("narrow")
        window.innerWidth = 1200
        window.innerHeight = 800
        window.dispatchEvent(new Event("resize"))
        expect(panel.box()).toEqual({ x: 776, y: 76, w: 400, h: 640 })
    })

    it("keeps the free box when a free layout shrinks and comes back", async () => {
        window.innerWidth = 1440
        window.innerHeight = 900
        panel = mount()
        await panel.open().done
        panel.moveTo(900, 200)
        expect(panel.box()).toEqual({ x: 900, y: 200, w: 400, h: 640 })
        window.innerWidth = 1000
        window.innerHeight = 700
        window.dispatchEvent(new Event("resize"))
        expect(el.dataset.layout).toBe("free")
        expect(panel.box()).toEqual({ x: 584, y: 44, w: 400, h: 640 })
        window.innerWidth = 1440
        window.innerHeight = 900
        window.dispatchEvent(new Event("resize"))
        expect(panel.box()).toEqual({ x: 900, y: 200, w: 400, h: 640 })
    })

    it("keeps the free box when the window goes narrow and comes back", async () => {
        panel = mount({ memory: { key: "panel-box" } })
        await panel.open().done
        panel.moveTo(120, 140)
        window.innerWidth = 800
        window.innerHeight = 1000
        window.dispatchEvent(new Event("resize"))
        expect(el.dataset.layout).toBe("narrow")
        expect(panel.box()).toEqual({ x: 16, y: 264, w: 768, h: 720 })
        window.innerWidth = 1200
        window.innerHeight = 800
        window.dispatchEvent(new Event("resize"))
        expect(el.dataset.layout).toBe("free")
        expect(panel.box()).toEqual({ x: 120, y: 140, w: 400, h: 640 })
    })

    it("close while narrow keeps the free box in sessionStorage", async () => {
        panel = mount({ memory: { key: "panel-box" } })
        await panel.open().done
        panel.moveTo(120, 140)
        window.innerWidth = 800
        window.innerHeight = 1000
        window.dispatchEvent(new Event("resize"))
        await panel.close().done
        expect(sessionStorage.getItem("panel-box")).toBe(JSON.stringify({ x: 120, y: 140, w: 400, h: 640 }))
        window.innerWidth = 1200
        window.innerHeight = 800
        panel.destroy()
        panel = mount({ memory: { key: "panel-box" } })
        await panel.open().done
        expect(panel.box()).toEqual({ x: 120, y: 140, w: 400, h: 640 })
    })

    it("destroy sets the phase to closed", async () => {
        panel = mount()
        await panel.open().done
        panel.destroy()
        expect(panel.phase).toBe("closed")
        expect(el.dataset.phase).toBe("closed")
        panel = undefined
    })

    it("memory round-trips through sessionStorage", async () => {
        panel = mount({ memory: { key: "panel-box" } })
        await panel.open().done
        panel.moveTo(120, 140)
        expect(panel.box()).toEqual({ x: 120, y: 140, w: 400, h: 640 })
        panel.destroy()
        panel = mount({ memory: { key: "panel-box" } })
        await panel.open().done
        expect(panel.box()).toEqual({ x: 120, y: 140, w: 400, h: 640 })
    })

    it("minimize sets phase minimized and pill.restore reopens", async () => {
        let pill = document.createElement("button") as Pill
        document.body.append(pill)
        panel = mount()
        await panel.open().done
        await panel.minimize({ pill }).done
        expect(panel.phase).toBe("minimized")
        expect(onMinimize).toHaveBeenCalledOnce()
        expect(document.activeElement).toBe(pill)
        await pill.restore?.().done
        expect(panel.phase).toBe("open")
        expect(pill.restore).toBeUndefined()
        pill.remove()
    })

    it("a high level snap starts an animation", async () => {
        let animate = createFakeAnimate()
        let original = HTMLElement.prototype.animate
        HTMLElement.prototype.animate = animate as unknown as typeof HTMLElement.prototype.animate
        try {
            panel = mount({ level: () => "high" })
            await panel.open().done
            animate.mockClear()
            handle.dispatchEvent(pointer("pointerdown", 100, 100))
            handle.dispatchEvent(pointer("pointermove", 80, 100))
            handle.dispatchEvent(pointer("pointerup", 80, 100))
            expect(animate).toHaveBeenCalled()
            let options = animate.mock.calls.map((call) => call[1] as KeyframeAnimationOptions)
            expect(
                options.some((item) => item.duration === 240 && item.easing === "cubic-bezier(0.34, 1.3, 0.64, 1)"),
            ).toBe(true)
        } finally {
            if (original) HTMLElement.prototype.animate = original
            else Reflect.deleteProperty(HTMLElement.prototype, "animate")
        }
    })

    it("a low level snap does not animate", async () => {
        let animate = createFakeAnimate()
        let original = HTMLElement.prototype.animate
        HTMLElement.prototype.animate = animate as unknown as typeof HTMLElement.prototype.animate
        try {
            panel = mount({ level: () => "low" })
            await panel.open().done
            animate.mockClear()
            handle.dispatchEvent(pointer("pointerdown", 100, 100))
            handle.dispatchEvent(pointer("pointermove", 80, 100))
            handle.dispatchEvent(pointer("pointerup", 80, 100))
            expect(animate).not.toHaveBeenCalled()
            expect(el.getAttribute("data-snap")).toBe("right")
            expect(panel.box().x).toBe(784)
        } finally {
            if (original) HTMLElement.prototype.animate = original
            else Reflect.deleteProperty(HTMLElement.prototype, "animate")
        }
    })
    it("arrow keys leave a snapped edge instead of snapping back", async () => {
        panel = mount()
        await panel.open().done
        panel.moveTo(784, 76)
        expect(panel.snap()).toContain("right")
        handle.dispatchEvent(key("ArrowLeft"))
        expect(panel.box().x).toBe(760)
        expect(el.getAttribute("data-snap")).toBe(null)
        handle.dispatchEvent(key("ArrowRight"))
        expect(panel.box().x).toBe(784)
        expect(el.getAttribute("data-snap")).toBe("right")
    })

    it("Alt+ArrowLeft at the right edge resizes from the bottom-right", async () => {
        panel = mount()
        await panel.open().done
        panel.moveTo(784, 76)
        handle.dispatchEvent(key("ArrowLeft", { altKey: true }))
        expect(panel.box()).toEqual({ x: 784, y: 76, w: 376, h: 640 })
    })

    it("arrow keys in a field inside the handle do not move the panel", async () => {
        let field = document.createElement("input")
        handle.append(field)
        panel = mount()
        await panel.open().done
        panel.moveTo(300, 76)
        let event = key("ArrowDown")
        field.dispatchEvent(event)
        expect(panel.box().y).toBe(76)
        expect(event.defaultPrevented).toBe(false)
    })

    it("a grip button inside the handle starts a drag", async () => {
        let grip = document.createElement("button")
        grip.setAttribute("data-yorozu-floating-panel-grip", "")
        handle.append(grip)
        panel = mount({ snap: { edges: false } })
        await panel.open().done
        panel.moveTo(300, 60)
        grip.dispatchEvent(pointer("pointerdown", 100, 100))
        grip.dispatchEvent(pointer("pointermove", 60, 140))
        grip.dispatchEvent(pointer("pointerup", 60, 140))
        expect(panel.box()).toEqual({ x: 260, y: 100, w: 400, h: 640 })
    })

    it("closed is hidden and inert, open reveals it", async () => {
        panel = mount()
        expect(el.style.visibility).toBe("hidden")
        expect(el.inert).toBe(true)
        await panel.open().done
        expect(el.style.visibility).toBe("")
        expect(el.inert).toBe(false)
        await panel.close().done
        expect(el.style.visibility).toBe("hidden")
        expect(el.inert).toBe(true)
    })

    it("minimized is hidden and inert after the shrink, restore reveals it", async () => {
        let pill = document.createElement("button") as Pill
        document.body.append(pill)
        panel = mount()
        await panel.open().done
        await panel.minimize({ pill }).done
        expect(el.style.visibility).toBe("hidden")
        expect(el.inert).toBe(true)
        await pill.restore?.().done
        expect(el.style.visibility).toBe("")
        expect(el.inert).toBe(false)
        pill.remove()
    })

    it("Escape inside moves focus to returnFocus", async () => {
        let back = document.createElement("button")
        document.body.append(back)
        panel = mount({ returnFocus: () => back })
        await panel.open().done
        button.focus()
        document.dispatchEvent(key("Escape"))
        await panel.close().done
        expect(document.activeElement).toBe(back)
        back.remove()
    })

    it("close with focus inside falls back to the to element", async () => {
        let chip = document.createElement("button")
        document.body.append(chip)
        panel = mount()
        await panel.open().done
        button.focus()
        await panel.close({ to: chip }).done
        expect(document.activeElement).toBe(chip)
        chip.remove()
    })

    it("close leaves focus outside the panel alone", async () => {
        panel = mount()
        await panel.open().done
        outside.tabIndex = 0
        outside.focus()
        await panel.close().done
        expect(document.activeElement).toBe(outside)
    })

    it("an Escape already handled inside does not close", async () => {
        panel = mount()
        await panel.open().done
        button.focus()
        let event = key("Escape")
        button.addEventListener("keydown", (e) => e.preventDefault(), { once: true })
        button.dispatchEvent(event)
        expect(panel.phase).toBe("open")
    })

    it("initialFocus takes focus on open", async () => {
        let input = document.createElement("textarea")
        el.append(input)
        panel = mount({ initialFocus: () => input })
        await panel.open().done
        expect(document.activeElement).toBe(input)
    })

    it("the handle gets touch-action none and destroy restores it", () => {
        handle.style.touchAction = "pan-y"
        panel = mount()
        expect(handle.style.touchAction).toBe("none")
        expect(handle.hasAttribute("data-yorozu-floating-panel-handle")).toBe(true)
        panel.destroy()
        expect(handle.style.touchAction).toBe("pan-y")
    })

    it("history false does not push a history entry", async () => {
        panel = mount({ history: false })
        await panel.open().done
        expect(history.pushState).not.toHaveBeenCalled()
    })

    it("closeOn.outside closes with the outside reason", async () => {
        panel = mount({ closeOn: { outside: true } })
        await panel.open().done
        outside.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }))
        await Promise.resolve()
        await new Promise((resolve) => setTimeout(resolve, 0))
        expect(onClose).toHaveBeenCalledWith("outside")
    })
})
