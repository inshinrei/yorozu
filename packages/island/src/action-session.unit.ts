// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { resetHistoryStack } from "../../context-menu/src/history"
import { createFakeAnimate } from "../../animations/src/_test/fake-animate"
import { ISLAND_HISTORY_STATE } from "./phase"
import {
    createActionIsland,
    type ActionIsland,
    type ActionIslandCloseReason,
    type ActionIslandConfig,
} from "./action-session"

function key(name: string, init?: KeyboardEventInit): KeyboardEvent {
    return new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true, ...init })
}

function pointerdown(): PointerEvent {
    return new PointerEvent("pointerdown", { bubbles: true, cancelable: true })
}

describe("createActionIsland", () => {
    let el: HTMLElement
    let field: HTMLInputElement
    let cancelBtn: HTMLButtonElement
    let invoker: HTMLButtonElement
    let below: HTMLButtonElement
    let island: ActionIsland | undefined
    let onClose: ReturnType<typeof vi.fn<(reason: ActionIslandCloseReason) => void>>
    let onDiscardPrompt: ReturnType<typeof vi.fn<() => void>>
    let previousCheckVisibility: typeof HTMLElement.prototype.checkVisibility
    let heightPx: number

    function mount(extra: Partial<ActionIslandConfig> = {}): ActionIsland {
        island = createActionIsland({
            el,
            point: extra.point ?? { x: 400, y: 100 },
            width: extra.width ?? 360,
            height: extra.height ?? ((): number => heightPx),
            label: extra.label ?? "Confirm",
            invoker: extra.invoker === undefined ? invoker : extra.invoker,
            level: extra.level ?? ((): "low" => "low"),
            onClose,
            onDiscardPrompt,
            ...extra,
        })
        return island
    }

    async function opened(extra: Partial<ActionIslandConfig> = {}): Promise<ActionIsland> {
        island = mount(extra)
        await Promise.resolve()
        expect(island.phase).toBe("open")
        return island
    }

    function catcherOf(): HTMLElement | null {
        return document.querySelector("[data-yorozu-island-catcher]")
    }

    beforeEach(() => {
        onClose = vi.fn()
        onDiscardPrompt = vi.fn()
        heightPx = 200
        previousCheckVisibility = HTMLElement.prototype.checkVisibility
        HTMLElement.prototype.checkVisibility = (): boolean => true
        vi.spyOn(history, "pushState").mockImplementation(() => {})
        vi.spyOn(history, "go").mockImplementation(() => {})
        Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: 1280 })
        Object.defineProperty(window, "innerHeight", { configurable: true, writable: true, value: 800 })

        invoker = document.createElement("button")
        invoker.textContent = "open"
        below = document.createElement("button")
        below.textContent = "under"

        el = document.createElement("div")
        el.style.position = "fixed"
        el.style.zIndex = "1100"
        field = document.createElement("input")
        field.setAttribute("aria-label", "Name")
        cancelBtn = document.createElement("button")
        cancelBtn.textContent = "Cancel"
        el.append(field, cancelBtn)

        document.body.append(invoker, below, el)
        invoker.focus()
    })

    afterEach(() => {
        island?.destroy()
        resetHistoryStack()
        island = undefined
        el.remove()
        invoker.remove()
        below.remove()
        catcherOf()?.remove()
        vi.restoreAllMocks()
        Reflect.deleteProperty(history, "state")
        if (previousCheckVisibility) {
            HTMLElement.prototype.checkVisibility = previousCheckVisibility
        } else {
            Reflect.deleteProperty(HTMLElement.prototype, "checkVisibility")
        }
        Reflect.deleteProperty(window, "matchMedia")
    })

    it("places a short height near the bottom as docked", async () => {
        island = await opened({
            point: { x: 400, y: 600 },
            height: () => 160,
        })
        expect(island.mode).toBe("docked")
        expect(el.style.top).toBe("auto")
        expect(el.style.bottom).toBe("16px")
        expect(el.style.height).toBe("280px")
        expect(el.style.left).toBe("380px")
    })

    it("does not move or resize when height() changes until relayout", async () => {
        island = await opened({ minHeight: 200 })
        expect(el.style.top).toBe("108px")
        expect(el.style.height).toBe("200px")
        heightPx = 400
        expect(el.style.height).toBe("200px")
        island.relayout()
        expect(el.style.height).toBe("400px")
        expect(el.style.top).toBe("108px")
    })

    it("dirty Esc and outside prompt and stay open", async () => {
        island = await opened({ isDirty: () => true })
        let esc = key("Escape")
        document.dispatchEvent(esc)
        expect(esc.defaultPrevented).toBe(true)
        expect(onDiscardPrompt).toHaveBeenCalledTimes(1)
        expect(island.phase).toBe("open")
        expect(onClose).not.toHaveBeenCalled()

        let event = pointerdown()
        catcherOf()?.dispatchEvent(event)
        expect(event.defaultPrevented).toBe(true)
        expect(onDiscardPrompt).toHaveBeenCalledTimes(2)
        expect(island.phase).toBe("open")
        expect(onClose).not.toHaveBeenCalled()
        expect(catcherOf()).not.toBeNull()
    })

    it("outside click does not activate the element below", async () => {
        let clicks = 0
        below.addEventListener("click", () => {
            clicks += 1
        })
        island = await opened()
        catcherOf()?.dispatchEvent(pointerdown())
        await Promise.resolve()
        expect(onClose).toHaveBeenCalledWith("outside")
        expect(catcherOf()).toBeNull()
        below.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }))
        expect(clicks).toBe(0)
    })

    it("focus returns to the invoker", async () => {
        island = await opened()
        expect(document.activeElement).toBe(field)
        await island.close("api").done
        expect(document.activeElement).toBe(invoker)
        expect(onClose).toHaveBeenCalledWith("api")
    })

    it("close submit does not restore the invoker", async () => {
        island = await opened()
        expect(document.activeElement).toBe(field)
        await island.close("submit").done
        expect(document.activeElement).toBe(field)
        expect(onClose).toHaveBeenCalledWith("submit")
    })

    it("destroy removes listeners and the catcher", async () => {
        island = await opened()
        expect(catcherOf()).not.toBeNull()
        island.destroy()
        expect(catcherOf()).toBeNull()
        expect(el.style.left).toBe("")
        expect(el.style.opacity).toBe("")
        expect(island.phase).toBe("closed")
        document.dispatchEvent(key("Escape"))
        below.dispatchEvent(pointerdown())
        expect(onClose).not.toHaveBeenCalled()
        expect(island.phase).toBe("closed")
    })

    it("ignores Esc while composing", async () => {
        island = await opened()
        document.dispatchEvent(key("Escape", { isComposing: true }))
        expect(island.phase).toBe("open")
        expect(onClose).not.toHaveBeenCalled()
        expect(onDiscardPrompt).not.toHaveBeenCalled()
    })

    it("ignores Esc when keyCode is 229", async () => {
        island = await opened()
        let event = key("Escape")
        Object.defineProperty(event, "keyCode", { value: 229 })
        document.dispatchEvent(event)
        expect(island.phase).toBe("open")
        expect(onClose).not.toHaveBeenCalled()
    })

    it("ignores Esc when defaultPrevented", async () => {
        island = await opened()
        let event = key("Escape")
        event.preventDefault()
        document.dispatchEvent(event)
        expect(island.phase).toBe("open")
        expect(onClose).not.toHaveBeenCalled()
    })

    it("omitted level uses defaultLevel", () => {
        window.matchMedia = (query: string) =>
            ({
                matches: query.includes("prefers-reduced-motion"),
                media: query,
                addEventListener() {},
                removeEventListener() {},
            }) as unknown as MediaQueryList
        let originalAnimate = HTMLElement.prototype.animate
        let animate = createFakeAnimate()
        HTMLElement.prototype.animate = animate as unknown as typeof HTMLElement.prototype.animate
        try {
            island = createActionIsland({
                el,
                point: { x: 400, y: 100 },
                width: 360,
                height: () => 200,
                label: "Confirm",
                invoker,
                onClose,
            })
            let durations = animate.mock.calls.map(
                (call) => (call[1] as KeyframeAnimationOptions | undefined)?.duration,
            )
            expect(durations).toContain(150)
            expect(durations).not.toContain(360)
        } finally {
            HTMLElement.prototype.animate = originalAnimate
            Reflect.deleteProperty(window, "matchMedia")
        }
    })

    it("force skips the dirty prompt", async () => {
        island = await opened({ isDirty: () => true })
        await island.close("escape", { force: true }).done
        expect(onDiscardPrompt).not.toHaveBeenCalled()
        expect(onClose).toHaveBeenCalledWith("escape")
    })

    it("does not overwrite a host-provided role", async () => {
        el.setAttribute("role", "alertdialog")
        island = await opened()
        expect(el.getAttribute("role")).toBe("alertdialog")
        expect(el.getAttribute("aria-modal")).toBeNull()
        expect(el.getAttribute("aria-label")).toBe("Confirm")
    })

    it("does not set aria-label when the host already set aria-labelledby", async () => {
        el.setAttribute("aria-labelledby", "island-title")
        island = await opened()
        expect(el.getAttribute("aria-labelledby")).toBe("island-title")
        expect(el.hasAttribute("aria-label")).toBe(false)
    })

    it("sets aria-labelledby from labelledBy and does not set aria-label", async () => {
        el.setAttribute("aria-label", "Old")
        island = await opened({ labelledBy: "island-title" })
        expect(el.getAttribute("aria-labelledby")).toBe("island-title")
        expect(el.hasAttribute("aria-label")).toBe(false)
    })

    it("leaves a host aria-label in place when label is omitted", async () => {
        el.setAttribute("aria-label", "Host name")
        island = await opened({ label: undefined })
        expect(el.getAttribute("aria-label")).toBe("Host name")
        expect(el.hasAttribute("aria-labelledby")).toBe(false)
    })

    it("binds history on open and releases it on closed", async () => {
        island = await opened()
        expect(history.pushState).toHaveBeenCalledWith(ISLAND_HISTORY_STATE, "")
        Object.defineProperty(history, "state", {
            configurable: true,
            get: () => ISLAND_HISTORY_STATE,
        })
        await island.close("api").done
        expect(history.go).toHaveBeenCalledWith(-1)
    })

    it("reopen during closing returns to open without a close notification", async () => {
        let originalAnimate = HTMLElement.prototype.animate
        let animate = vi.fn()
        HTMLElement.prototype.animate = animate as unknown as typeof HTMLElement.prototype.animate
        try {
            island = await opened()
            island.close("api")
            expect(island.phase).toBe("closing")
            expect(el.style.pointerEvents).toBe("none")
            let playback = island.reopen()
            expect(island.phase).toBe("opening")
            expect(el.style.pointerEvents).toBe("")
            expect(el.style.opacity).toBe("1")
            expect(animate).not.toHaveBeenCalled()
            await playback.done
            expect(island.phase).toBe("open")
            expect(onClose).not.toHaveBeenCalled()
            expect(document.activeElement).toBe(field)
        } finally {
            HTMLElement.prototype.animate = originalAnimate
        }
    })

    it("reopen during a full close reverses from the current opacity", async () => {
        let originalAnimate = HTMLElement.prototype.animate
        let animate = createFakeAnimate()
        HTMLElement.prototype.animate = animate as unknown as typeof HTMLElement.prototype.animate
        let nativeComputed = window.getComputedStyle.bind(window)
        vi.spyOn(window, "getComputedStyle").mockImplementation((node: Element) => {
            let style = nativeComputed(node)
            return new Proxy(style, {
                get(target, prop, receiver) {
                    if (prop === "opacity") return "0.55"
                    let value: unknown = Reflect.get(target, prop, receiver)
                    return typeof value === "function" ? value.bind(target) : value
                },
            })
        })
        try {
            island = mount({ level: () => "high" })
            island.close("api")
            expect(island.phase).toBe("closing")
            let before = animate.mock.calls.length
            let playback = island.reopen()
            expect(island.phase).toBe("opening")
            let opacity = animate.mock.calls.slice(before).find((call) => {
                let frames = call[0] as Keyframe[]
                return frames[0] != null && "opacity" in frames[0]
            })
            expect(opacity?.[0]).toEqual([{ opacity: "0.55" }, { opacity: "1" }])
            await playback.done
            expect(island.phase).toBe("open")
            expect(onClose).not.toHaveBeenCalled()
        } finally {
            HTMLElement.prototype.animate = originalAnimate
            vi.restoreAllMocks()
        }
    })

    it("default invoker is the focused element outside the island", async () => {
        invoker.focus()
        island = createActionIsland({
            el,
            point: { x: 400, y: 100 },
            width: 360,
            height: () => heightPx,
            label: "Confirm",
            level: () => "low",
            onClose,
        })
        await Promise.resolve()
        expect(document.activeElement).toBe(field)
        await island.close("api").done
        expect(document.activeElement).toBe(invoker)
    })

    it("does not keep an element inside the island as the invoker", async () => {
        field.focus()
        island = createActionIsland({
            el,
            point: { x: 400, y: 100 },
            width: 360,
            height: () => heightPx,
            label: "Confirm",
            level: () => "low",
            onClose,
        })
        await Promise.resolve()
        field.blur()
        await island.close("api").done
        expect(document.activeElement).toBe(document.body)
    })

    it("replacement inherits the previous invoker when focus is inside the island", async () => {
        island = await opened()
        expect(document.activeElement).toBe(field)
        let next = createActionIsland({
            el,
            point: { x: 400, y: 160 },
            width: 360,
            height: () => heightPx,
            label: "Next",
            level: () => "low",
            onClose,
        })
        island = next
        await Promise.resolve()
        expect(next.phase).toBe("open")
        expect(onClose).not.toHaveBeenCalled()
        await next.close("button").done
        expect(document.activeElement).toBe(invoker)
        expect(onClose).toHaveBeenCalledWith("button")
    })

    it("a new session on the same element does not let the closing one finish", async () => {
        island = await opened()
        island.close("api")
        expect(island.phase).toBe("closing")
        let nextClose = vi.fn<(reason: ActionIslandCloseReason) => void>()
        let next = createActionIsland({
            el,
            point: { x: 400, y: 100 },
            width: 360,
            height: () => heightPx,
            label: "Next",
            invoker,
            level: () => "low",
            onClose: nextClose,
        })
        island = next
        await Promise.resolve()
        await Promise.resolve()
        expect(onClose).not.toHaveBeenCalled()
        expect(next.phase).toBe("open")
        expect(document.activeElement).toBe(field)
        expect(document.querySelectorAll("[data-yorozu-island-catcher]")).toHaveLength(1)
        expect(el.style.left).not.toBe("")
    })

    it("dirty history back prompts and pushes a new layer", async () => {
        island = await opened({ isDirty: () => true })
        expect(history.pushState).toHaveBeenCalledTimes(1)
        window.dispatchEvent(new PopStateEvent("popstate"))
        expect(onDiscardPrompt).toHaveBeenCalledTimes(1)
        expect(island.phase).toBe("open")
        expect(onClose).not.toHaveBeenCalled()
        expect(history.pushState).toHaveBeenCalledTimes(2)
        expect(catcherOf()).not.toBeNull()
    })
})
