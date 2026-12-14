// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { resetHistoryStack } from "../../context-menu/src/history"
import { createFakeAnimate } from "../../animations/src/_test/fake-animate"
import { ISLAND_HISTORY_STATE, type IslandPhase } from "./phase"
import { createIsland, type Island, type IslandCloseReason, type IslandConfig } from "./session"

function key(name: string, init?: KeyboardEventInit): KeyboardEvent {
    return new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true, ...init })
}

function pointerdown(): PointerEvent {
    return new PointerEvent("pointerdown", { bubbles: true, cancelable: true })
}

describe("createIsland", () => {
    let root: HTMLElement
    let trigger: HTMLButtonElement
    let shell: HTMLElement
    let input: HTMLInputElement
    let panel: HTMLElement
    let backdrop: HTMLElement
    let option: HTMLElement
    let closeBtn: HTMLButtonElement
    let outside: HTMLElement
    let inertTarget: HTMLElement
    let island: Island | undefined
    let onClose: ReturnType<typeof vi.fn<(reason: IslandCloseReason) => void>>
    let phases: IslandPhase[]
    let previousCheckVisibility: typeof HTMLElement.prototype.checkVisibility
    let previousScrollIntoView: typeof HTMLElement.prototype.scrollIntoView

    function mount(extra: Omit<Partial<IslandConfig>, "root" | "trigger" | "shell" | "input"> = {}): Island {
        island = createIsland({
            root,
            trigger,
            shell,
            input,
            panel,
            backdrop,
            level: () => "low",
            onClose,
            onPhaseChange: (phase) => {
                phases.push(phase)
            },
            ...extra,
        })
        return island
    }

    beforeEach(() => {
        onClose = vi.fn()
        phases = []
        previousCheckVisibility = HTMLElement.prototype.checkVisibility
        previousScrollIntoView = HTMLElement.prototype.scrollIntoView
        HTMLElement.prototype.checkVisibility = (): boolean => true
        HTMLElement.prototype.scrollIntoView = vi.fn()
        vi.spyOn(history, "pushState").mockImplementation(() => {})
        vi.spyOn(history, "go").mockImplementation(() => {})
        Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: 1200 })

        trigger = document.createElement("button")
        trigger.setAttribute("data-yorozu-island-trigger", "")
        trigger.setAttribute("aria-expanded", "false")
        trigger.textContent = "Search"

        backdrop = document.createElement("div")
        backdrop.setAttribute("data-yorozu-island-backdrop", "")

        root = document.createElement("div")
        root.setAttribute("data-yorozu-island", "")
        root.dataset.phase = "closed"
        root.setAttribute("role", "dialog")
        root.setAttribute("aria-modal", "true")

        shell = document.createElement("div")
        shell.setAttribute("data-yorozu-island-shell", "")

        input = document.createElement("input")
        input.setAttribute("role", "combobox")

        closeBtn = document.createElement("button")
        closeBtn.textContent = "esc"

        panel = document.createElement("div")
        panel.setAttribute("data-yorozu-island-panel", "")
        panel.setAttribute("role", "listbox")

        option = document.createElement("div")
        option.setAttribute("role", "option")
        option.id = "opt-a"
        option.textContent = "A"
        panel.append(option)

        outside = document.createElement("div")
        inertTarget = document.createElement("div")

        shell.append(input, closeBtn)
        root.append(shell, panel)
        document.body.append(inertTarget, trigger, backdrop, root, outside)
    })

    afterEach(() => {
        island?.destroy()
        resetHistoryStack()
        island = undefined
        trigger.remove()
        backdrop.remove()
        root.remove()
        outside.remove()
        inertTarget.remove()
        vi.restoreAllMocks()
        Reflect.deleteProperty(history, "state")
        if (previousCheckVisibility) {
            HTMLElement.prototype.checkVisibility = previousCheckVisibility
        } else {
            Reflect.deleteProperty(HTMLElement.prototype, "checkVisibility")
        }
        if (previousScrollIntoView) {
            HTMLElement.prototype.scrollIntoView = previousScrollIntoView
        } else {
            Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView")
        }
        Reflect.deleteProperty(window, "matchMedia")
    })

    it("open from closed sets phase opening then open and focuses the input", async () => {
        island = mount()
        let playback = island.open()
        expect(phases).toEqual(["opening"])
        expect(document.activeElement).toBe(input)
        expect(trigger.getAttribute("aria-expanded")).toBe("true")
        await playback.done
        expect(root.dataset.phase).toBe("open")
        expect(island.phase).toBe("open")
        expect(phases).toEqual(["opening", "open"])
        expect(trigger.getAttribute("aria-expanded")).toBe("true")
        expect(document.activeElement).toBe(input)
    })

    it("open during opening or open focuses the input and does not restart", async () => {
        island = mount()
        let first = island.open()
        expect(island.phase).toBe("opening")
        closeBtn.focus()
        let again = island.open()
        expect(document.activeElement).toBe(input)
        expect(island.phase).toBe("opening")
        await first.done
        expect(island.phase).toBe("open")
        closeBtn.focus()
        island.open()
        expect(document.activeElement).toBe(input)
        expect(island.phase).toBe("open")
        expect(phases.filter((phase) => phase === "opening")).toHaveLength(1)
        expect(await again.done).toBe(true)
    })

    it("Esc with non-empty input clears and dispatches input without closing", () => {
        island = mount()
        island.open()
        input.value = "hi"
        let inputs = 0
        input.addEventListener("input", () => {
            inputs += 1
        })
        document.dispatchEvent(key("Escape"))
        expect(input.value).toBe("")
        expect(inputs).toBe(1)
        expect(island.phase).not.toBe("closing")
        expect(island.phase).not.toBe("closed")
    })

    it("second Esc closes with reason escape", async () => {
        island = mount()
        await island.open().done
        input.value = "hi"
        document.dispatchEvent(key("Escape"))
        expect(input.value).toBe("")
        expect(onClose).not.toHaveBeenCalled()
        document.dispatchEvent(key("Escape"))
        expect(island.phase).toBe("closing")
        await Promise.resolve()
        expect(island.phase).toBe("closed")
        expect(onClose).toHaveBeenCalledWith("escape")
    })

    it("Esc is ignored when defaultPrevented", async () => {
        island = mount()
        await island.open().done
        input.value = "hi"
        let event = key("Escape")
        event.preventDefault()
        document.dispatchEvent(event)
        expect(input.value).toBe("hi")
        expect(island.phase).toBe("open")
        expect(onClose).not.toHaveBeenCalled()
    })

    it("escape close always closes even with a non-empty input", async () => {
        island = mount({ escape: "close" })
        await island.open().done
        input.value = "hi"
        document.dispatchEvent(key("Escape"))
        expect(input.value).toBe("hi")
        expect(island.phase).toBe("closing")
        await Promise.resolve()
        expect(onClose).toHaveBeenCalledWith("escape")
    })

    it("outside pointerdown closes with outside; inside does not", async () => {
        island = mount()
        await island.open().done
        input.dispatchEvent(pointerdown())
        expect(island.phase).toBe("open")
        trigger.dispatchEvent(pointerdown())
        expect(island.phase).toBe("open")
        outside.dispatchEvent(pointerdown())
        expect(island.phase).toBe("closing")
        await Promise.resolve()
        expect(onClose).toHaveBeenCalledWith("outside")
    })

    it("backdrop pointerdown closes with backdrop", async () => {
        island = mount()
        await island.open().done
        backdrop.dispatchEvent(pointerdown())
        expect(island.phase).toBe("closing")
        await Promise.resolve()
        expect(onClose).toHaveBeenCalledWith("backdrop")
    })

    it("backdropPassive: the backdrop never takes pointer events, open or closed", async () => {
        island = mount({ backdropPassive: true })
        expect(backdrop.style.pointerEvents).toBe("none")
        await island.open().done
        expect(backdrop.style.pointerEvents).toBe("none")
        island.close("api")
        await Promise.resolve()
        expect(backdrop.style.pointerEvents).toBe("none")
    })

    it("backdropPassive: a press outside still closes through closeOnOutside", async () => {
        island = mount({ backdropPassive: true })
        await island.open().done
        outside.dispatchEvent(pointerdown())
        await Promise.resolve()
        expect(onClose).toHaveBeenCalledWith("outside")
    })

    it("backdropPassive with closeOnOutside: false leaves the island open on outside presses", async () => {
        island = mount({ backdropPassive: true, closeOnOutside: false })
        await island.open().done
        outside.dispatchEvent(pointerdown())
        expect(island.phase).toBe("open")
        expect(onClose).not.toHaveBeenCalled()
    })

    it("default: the backdrop takes pointer events while open and releases them on close", async () => {
        island = mount()
        expect(backdrop.style.pointerEvents).toBe("none")
        await island.open().done
        expect(backdrop.style.pointerEvents).toBe("auto")
        island.close("api")
        await Promise.resolve()
        expect(backdrop.style.pointerEvents).toBe("none")
    })

    it("pointerdown on the shell during closing reopens", async () => {
        island = mount()
        await island.open().done
        island.close("api")
        expect(island.phase).toBe("closing")
        shell.dispatchEvent(pointerdown())
        expect(island.phase).toBe("opening")
        await Promise.resolve()
        expect(island.phase).toBe("open")
        expect(onClose).not.toHaveBeenCalled()
    })

    it("close during closing or closed is a no-op", async () => {
        island = mount()
        await island.open().done
        island.close("api")
        expect(island.phase).toBe("closing")
        island.close("outside")
        await Promise.resolve()
        expect(onClose).toHaveBeenCalledTimes(1)
        expect(onClose).toHaveBeenCalledWith("api")
        island.close("escape")
        await Promise.resolve()
        expect(onClose).toHaveBeenCalledTimes(1)
        expect(island.phase).toBe("closed")
    })

    it("close reason select does not restore focus to the trigger", async () => {
        island = mount()
        await island.open().done
        input.focus()
        await island.close("select").done
        expect(document.activeElement).not.toBe(trigger)
        expect(onClose).toHaveBeenCalledWith("select")
    })

    it("close restores focus to the trigger for non-select reasons", async () => {
        island = mount()
        await island.open().done
        await island.close("api").done
        expect(document.activeElement).toBe(trigger)
    })

    it("open during closing reverses without snapping width to rest", async () => {
        island = mount()
        await island.open().done
        island.close("api")
        expect(island.phase).toBe("closing")
        let playback = island.open()
        expect(island.phase).toBe("opening")
        expect(shell.style.width).not.toBe("40px")
        await playback.done
        expect(island.phase).toBe("open")
        expect(root.dataset.phase).toBe("open")
    })

    it("binds history on first opening and releases it on closed", async () => {
        island = mount()
        await island.open().done
        expect(history.pushState).toHaveBeenCalledWith(ISLAND_HISTORY_STATE, "")
        Object.defineProperty(history, "state", {
            configurable: true,
            get: () => ISLAND_HISTORY_STATE,
        })
        await island.close("api").done
        expect(history.go).toHaveBeenCalledWith(-1)
    })

    it("history close does not pop another entry", async () => {
        island = mount()
        await island.open().done
        Object.defineProperty(history, "state", {
            configurable: true,
            get: () => ISLAND_HISTORY_STATE,
        })
        window.dispatchEvent(new PopStateEvent("popstate"))
        expect(island.phase).toBe("closing")
        await Promise.resolve()
        expect(onClose).toHaveBeenCalledWith("history")
        expect(history.go).not.toHaveBeenCalled()
    })

    it("pushes a new history entry when reopened during a history close", async () => {
        island = mount()
        await island.open().done
        expect(history.pushState).toHaveBeenCalledTimes(1)
        window.dispatchEvent(new PopStateEvent("popstate"))
        expect(island.phase).toBe("closing")
        island.open()
        expect(history.pushState).toHaveBeenCalledTimes(2)
    })

    it("releases the reopened history entry on destroy after back", async () => {
        island = mount()
        await island.open().done
        Object.defineProperty(history, "state", {
            configurable: true,
            get: () => ISLAND_HISTORY_STATE,
        })
        window.dispatchEvent(new PopStateEvent("popstate"))
        await Promise.resolve()
        expect(island.phase).toBe("closed")
        expect(history.go).not.toHaveBeenCalled()
        await island.open().done
        island.destroy()
        expect(history.go).toHaveBeenCalledTimes(1)
        expect(history.go).toHaveBeenCalledWith(-1)
    })

    it("marks inertTarget inert while opening or open", async () => {
        island = mount({ inertTarget })
        await island.open().done
        expect(inertTarget.inert).toBe(true)
        await island.close("api").done
        expect(inertTarget.inert).toBe(false)
    })

    it("relayout retargets width when not closed", async () => {
        let width = 200
        island = mount({ getTargetWidth: () => width })
        island.relayout()
        expect(shell.style.width).toBe("")
        await island.open().done
        expect(shell.style.width).toBe("200px")
        width = 360
        island.relayout()
        expect(shell.style.width).toBe("360px")
    })

    it("destroy cancels motion, unbinds, and clears inline styles", async () => {
        island = mount()
        await island.open().done
        expect(shell.style.width).not.toBe("")
        island.destroy()
        expect(island.phase).toBe("closed")
        expect(root.dataset.phase).toBe("closed")
        expect(shell.style.width).toBe("")
        expect(onClose).not.toHaveBeenCalled()
        document.dispatchEvent(key("Escape"))
        outside.dispatchEvent(pointerdown())
        expect(island.phase).toBe("closed")
    })

    it("⌘K or Ctrl+K opens from closed and focuses when already open", async () => {
        island = mount()
        document.dispatchEvent(key("k", { metaKey: true }))
        expect(island.phase).toBe("opening")
        await Promise.resolve()
        expect(island.phase).toBe("open")
        closeBtn.focus()
        document.dispatchEvent(key("k", { ctrlKey: true }))
        expect(document.activeElement).toBe(input)
        expect(island.phase).toBe("open")
    })

    it("⌘K matches event.code when event.key is a non-Latin letter", () => {
        island = mount()
        document.dispatchEvent(key("л", { metaKey: true, code: "KeyK" }))
        expect(island.phase).toBe("opening")
    })

    it("⌘K does not open on a different physical key with a non-Latin letter", () => {
        island = mount()
        document.dispatchEvent(key("л", { metaKey: true, code: "KeyL" }))
        expect(island.phase).toBe("closed")
    })

    it("⌘K does not use event.code when event.key is a different ASCII letter", () => {
        island = mount()
        document.dispatchEvent(key("t", { metaKey: true, code: "KeyK" }))
        expect(island.phase).toBe("closed")
    })

    it("⌘K still opens from event.key when the physical code is not KeyK", () => {
        island = mount()
        document.dispatchEvent(key("k", { metaKey: true, code: "KeyT" }))
        expect(island.phase).toBe("opening")
    })

    it("ignores Esc while composing", async () => {
        island = mount()
        await island.open().done
        input.value = "hi"
        document.dispatchEvent(key("Escape", { isComposing: true }))
        expect(input.value).toBe("hi")
        expect(island.phase).toBe("open")
        expect(onClose).not.toHaveBeenCalled()
    })

    it("ignores Esc when keyCode is 229", async () => {
        island = mount()
        await island.open().done
        input.value = "hi"
        let event = key("Escape")
        Object.defineProperty(event, "keyCode", { value: 229 })
        document.dispatchEvent(event)
        expect(input.value).toBe("hi")
        expect(island.phase).toBe("open")
        expect(onClose).not.toHaveBeenCalled()
    })

    it("sets dialog role and aria-modal when the root has no role", () => {
        root.removeAttribute("role")
        root.removeAttribute("aria-modal")
        island = mount()
        expect(root.getAttribute("role")).toBe("dialog")
        expect(root.getAttribute("aria-modal")).toBe("true")
    })

    it("sets aria-label from label when the root has no name", () => {
        root.removeAttribute("role")
        root.removeAttribute("aria-modal")
        island = mount({ label: "Commands" })
        expect(root.getAttribute("role")).toBe("dialog")
        expect(root.getAttribute("aria-label")).toBe("Commands")
        expect(root.hasAttribute("aria-labelledby")).toBe(false)
    })

    it("sets aria-labelledby from labelledBy and removes aria-label", () => {
        root.setAttribute("aria-label", "Old")
        island = mount({ labelledBy: "island-title" })
        expect(root.getAttribute("aria-labelledby")).toBe("island-title")
        expect(root.hasAttribute("aria-label")).toBe(false)
    })

    it("does not set aria-label when the host already set aria-labelledby", () => {
        root.setAttribute("aria-labelledby", "island-title")
        island = mount({ label: "Commands" })
        expect(root.getAttribute("aria-labelledby")).toBe("island-title")
        expect(root.hasAttribute("aria-label")).toBe(false)
    })

    it("leaves a host aria-label in place when label is omitted", () => {
        root.setAttribute("aria-label", "Host name")
        island = mount()
        expect(root.getAttribute("aria-label")).toBe("Host name")
        expect(root.hasAttribute("aria-labelledby")).toBe(false)
    })

    it("does not invent a dialog name", () => {
        root.removeAttribute("role")
        root.removeAttribute("aria-modal")
        island = mount()
        expect(root.getAttribute("role")).toBe("dialog")
        expect(root.hasAttribute("aria-label")).toBe(false)
        expect(root.hasAttribute("aria-labelledby")).toBe(false)
    })

    it("does not overwrite a host-provided role", () => {
        root.setAttribute("role", "search")
        root.removeAttribute("aria-modal")
        island = mount()
        expect(root.getAttribute("role")).toBe("search")
        expect(root.getAttribute("aria-modal")).toBeNull()
    })

    it("sets trigger aria-controls from the root id when missing", () => {
        root.id = "island-root"
        island = mount()
        expect(trigger.getAttribute("aria-controls")).toBe("island-root")
    })

    it("does not overwrite host aria-controls", () => {
        root.id = "island-root"
        trigger.setAttribute("aria-controls", "other")
        island = mount()
        expect(trigger.getAttribute("aria-controls")).toBe("other")
    })

    it("does not set aria-controls when the root has no id", () => {
        island = mount()
        expect(trigger.hasAttribute("aria-controls")).toBe(false)
    })

    it("omitted level follows OS reduce-motion", () => {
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
            island = createIsland({
                root,
                trigger,
                shell,
                input,
                panel,
                backdrop,
                onClose,
            })
            island.open()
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

    it("Tab in the dialog cycles focus", async () => {
        island = mount()
        await island.open().done
        closeBtn.focus()
        closeBtn.dispatchEvent(key("Tab"))
        expect(document.activeElement).toBe(input)
    })

    it("Arrow keys move the active option when a panel exists", async () => {
        island = mount()
        await island.open().done
        input.dispatchEvent(key("ArrowDown"))
        expect(input.getAttribute("aria-activedescendant")).toBe("opt-a")
    })

    describe("modal: false", () => {
        it("outside pointerdown leaves the island open", async () => {
            island = mount({ modal: false })
            await island.open().done
            outside.dispatchEvent(pointerdown())
            expect(island.phase).toBe("open")
            expect(onClose).not.toHaveBeenCalled()
        })

        it("backdrop pointerdown leaves the island open and does not paint the backdrop", async () => {
            island = mount({ modal: false })
            await island.open().done
            expect(backdrop.style.pointerEvents).toBe("")
            expect(backdrop.style.opacity).toBe("")
            backdrop.dispatchEvent(pointerdown())
            expect(island.phase).toBe("open")
            expect(onClose).not.toHaveBeenCalled()
        })

        it("Tab inside the root does not preventDefault", async () => {
            island = mount({ modal: false })
            await island.open().done
            closeBtn.focus()
            let event = key("Tab")
            closeBtn.dispatchEvent(event)
            expect(event.defaultPrevented).toBe(false)
        })

        it("Escape outside the root does not close", async () => {
            island = mount({ modal: false })
            await island.open().done
            outside.tabIndex = 0
            outside.focus()
            expect(document.activeElement).toBe(outside)
            let event = key("Escape")
            document.dispatchEvent(event)
            expect(event.defaultPrevented).toBe(false)
            expect(island.phase).toBe("open")
            expect(onClose).not.toHaveBeenCalled()
        })

        it("Escape inside the root closes with escape", async () => {
            island = mount({ modal: false })
            await island.open().done
            input.value = "hi"
            document.dispatchEvent(key("Escape"))
            expect(input.value).toBe("")
            expect(island.phase).toBe("open")
            document.dispatchEvent(key("Escape"))
            expect(island.phase).toBe("closing")
            await Promise.resolve()
            expect(onClose).toHaveBeenCalledWith("escape")
        })

        it("ignores Escape inside the root while composing", async () => {
            island = mount({ modal: false })
            await island.open().done
            document.dispatchEvent(key("Escape", { isComposing: true }))
            expect(island.phase).toBe("open")
            expect(onClose).not.toHaveBeenCalled()
        })

        it("leaves inertTarget inert false while open", async () => {
            inertTarget.inert = false
            island = mount({ modal: false, inertTarget })
            await island.open().done
            expect(inertTarget.inert).toBe(false)
        })

        it("sets dialog role and aria-modal false when the root has no role", () => {
            root.removeAttribute("role")
            root.removeAttribute("aria-modal")
            island = mount({ modal: false })
            expect(root.getAttribute("role")).toBe("dialog")
            expect(root.getAttribute("aria-modal")).toBe("false")
        })

        it("sets aria-modal false when the host set a role and no aria-modal", () => {
            root.setAttribute("role", "search")
            root.removeAttribute("aria-modal")
            island = mount({ modal: false })
            expect(root.getAttribute("role")).toBe("search")
            expect(root.getAttribute("aria-modal")).toBe("false")
        })

        it("sets aria-modal false when the host set true", () => {
            root.setAttribute("aria-modal", "true")
            island = mount({ modal: false })
            expect(root.getAttribute("role")).toBe("dialog")
            expect(root.getAttribute("aria-modal")).toBe("false")
        })

        it("close leaves focus where the user put it outside the island", async () => {
            island = mount({ modal: false })
            await island.open().done
            outside.tabIndex = 0
            outside.focus()
            await island.close("api").done
            expect(document.activeElement).toBe(outside)
        })

        it("close restores focus to the trigger when focus was inside", async () => {
            island = mount({ modal: false })
            await island.open().done
            input.focus()
            await island.close("button").done
            expect(document.activeElement).toBe(trigger)
        })

        it("close still accepts backdrop and outside", async () => {
            island = mount({ modal: false })
            await island.open().done
            await island.close("backdrop").done
            expect(onClose).toHaveBeenCalledWith("backdrop")
        })
    })
})
