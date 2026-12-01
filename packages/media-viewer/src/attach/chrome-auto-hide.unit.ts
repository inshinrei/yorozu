// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { attachMediaViewer } from "./index"
import { createMediaViewer } from "../session"
import type { MediaViewerChromeApi, MediaViewerSessionOpts } from "../types"
import { img } from "./test-helpers"

function setup(sessionOpts: MediaViewerSessionOpts): {
    viewer: ReturnType<typeof createMediaViewer>
    root: HTMLElement
    stop: () => void
    api: () => MediaViewerChromeApi
} {
    HTMLElement.prototype.animate = vi.fn(() => ({
        finished: Promise.resolve(),
        cancel: vi.fn(),
    })) as unknown as typeof HTMLElement.prototype.animate
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
    })) as unknown as typeof window.matchMedia
    let viewer = createMediaViewer(sessionOpts)
    let root = document.createElement("div")
    document.body.append(root)
    let stop = attachMediaViewer(viewer, root)
    let captured: MediaViewerChromeApi | null = null
    viewer.open({
        items: [img("a"), img("b")],
        chrome: {
            header: (el, api): void => {
                captured = api
                let b = document.createElement("button")
                b.id = "hdr"
                el.append(b)
            },
        },
    })
    return { viewer, root, stop, api: (): MediaViewerChromeApi => captured! }
}

function overlay(root: HTMLElement): HTMLElement {
    return root.querySelector("[data-yorozu-media-viewer]") as HTMLElement
}

function fire(el: Element, type: "pointermove" | "pointerdown", pointerType = "mouse"): void {
    let e = new MouseEvent(type, { bubbles: true, clientX: 200, clientY: 200 })
    Object.defineProperty(e, "pointerType", { value: pointerType })
    el.dispatchEvent(e)
}

function move(el: Element, pointerType = "mouse"): void {
    fire(el, "pointermove", pointerType)
}

describe("chromeAutoHideMs", () => {
    let mount: ReturnType<typeof setup> | null = null
    beforeEach(() => {
        vi.useFakeTimers()
        mount = null
    })
    afterEach(() => {
        mount?.viewer.close()
        mount?.stop()
        mount?.root.remove()
        vi.useRealTimers()
    })

    it("hides the chrome after the delay without pointer input, and pointer input shows it", () => {
        mount = setup({ chromeAutoHideMs: 2600 })
        let ov = overlay(mount.root)
        expect(ov.getAttribute("data-phase")).toBe("open")
        vi.advanceTimersByTime(2599)
        expect(ov.hasAttribute("data-chrome")).toBe(false)
        vi.advanceTimersByTime(1)
        expect(ov.getAttribute("data-chrome")).toBe("hidden")
        expect(mount.root.querySelector("[data-yorozu-media-header]")!.getAttribute("aria-hidden")).toBe("true")
        move(mount.root.querySelector("[data-yorozu-media-viewport]")!)
        expect(ov.hasAttribute("data-chrome")).toBe(false)
        vi.advanceTimersByTime(2600)
        expect(ov.getAttribute("data-chrome")).toBe("hidden")
    })

    it("is off by default (0 / unset): chrome only hides on tap", () => {
        mount = setup({})
        vi.advanceTimersByTime(60_000)
        expect(overlay(mount.root).hasAttribute("data-chrome")).toBe(false)
        expect(mount.viewer.chromeAutoHideMs()).toBe(0)
    })

    it("keyboard input keeps the chrome until the next pointer input", () => {
        mount = setup({ chromeAutoHideMs: 1000 })
        let ov = overlay(mount.root)
        ov.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }))
        vi.advanceTimersByTime(5000)
        expect(ov.hasAttribute("data-chrome")).toBe(false)
        move(mount.root.querySelector("[data-yorozu-media-viewport]")!)
        vi.advanceTimersByTime(1000)
        expect(ov.getAttribute("data-chrome")).toBe("hidden")
    })

    it("hovering a chrome slot pins it", () => {
        mount = setup({ chromeAutoHideMs: 1000 })
        let ov = overlay(mount.root)
        move(mount.root.querySelector("#hdr")!)
        vi.advanceTimersByTime(5000)
        expect(ov.hasAttribute("data-chrome")).toBe(false)
        move(mount.root.querySelector("[data-yorozu-media-viewport]")!)
        vi.advanceTimersByTime(1000)
        expect(ov.getAttribute("data-chrome")).toBe("hidden")
    })

    it("host pins (menus, scrubbing) keep the chrome; unpin restarts the timer", () => {
        mount = setup({ chromeAutoHideMs: 1000 })
        let ov = overlay(mount.root)
        let api = mount.api()
        api.pinChrome("menu")
        vi.advanceTimersByTime(5000)
        expect(ov.hasAttribute("data-chrome")).toBe(false)
        api.unpinChrome("menu")
        vi.advanceTimersByTime(999)
        expect(ov.hasAttribute("data-chrome")).toBe(false)
        vi.advanceTimersByTime(1)
        expect(ov.getAttribute("data-chrome")).toBe("hidden")
    })

    it("setChromeHidden + onChromeChange + chromeHidden()", () => {
        mount = setup({ chromeAutoHideMs: 1000 })
        let api = mount.api()
        let seen: boolean[] = []
        let off = api.onChromeChange((h) => seen.push(h))
        api.setChromeHidden(true)
        expect(api.chromeHidden()).toBe(true)
        api.setChromeHidden(false)
        off()
        api.setChromeHidden(true)
        expect(seen).toEqual([true, false])
    })

    it("touch moves never re-show hidden chrome (taps toggle instead)", () => {
        mount = setup({ chromeAutoHideMs: 1000 })
        let ov = overlay(mount.root)
        vi.advanceTimersByTime(1000)
        expect(ov.getAttribute("data-chrome")).toBe("hidden")
        move(mount.root.querySelector("[data-yorozu-media-viewport]")!, "touch")
        expect(ov.getAttribute("data-chrome")).toBe("hidden")
    })

    it("pointerdown while hidden does not re-show", () => {
        mount = setup({ chromeAutoHideMs: 1000 })
        let ov = overlay(mount.root)
        vi.advanceTimersByTime(1000)
        expect(ov.getAttribute("data-chrome")).toBe("hidden")
        fire(mount.root.querySelector("[data-yorozu-media-viewport]")!, "pointerdown")
        expect(ov.getAttribute("data-chrome")).toBe("hidden")
    })

    it("negative or NaN delays disable it", () => {
        expect(createMediaViewer({ chromeAutoHideMs: -5 }).chromeAutoHideMs()).toBe(0)
        expect(createMediaViewer({ chromeAutoHideMs: Number.NaN }).chromeAutoHideMs()).toBe(0)
    })
})
