// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { attachMediaViewer, type MediaPaneStateEvent } from "./index"
import { createMediaViewer } from "../session"
import { thumbLabel } from "./filmstrip-dom"
import { img } from "./test-helpers"

function setup(opts: Parameters<typeof attachMediaViewer>[2]): {
    viewer: ReturnType<typeof createMediaViewer>
    root: HTMLElement
    stop: () => void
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
    let viewer = createMediaViewer({})
    let root = document.createElement("div")
    document.body.append(root)
    let stop = attachMediaViewer(viewer, root, opts)
    return { viewer, root, stop }
}

describe("host hooks", () => {
    let mount: ReturnType<typeof setup> | null = null
    beforeEach(() => {
        mount = null
    })
    afterEach(() => {
        mount?.viewer.close()
        mount?.stop()
        mount?.root.remove()
    })

    it("nativeVideoControls:false renders a video without native controls", () => {
        mount = setup({ nativeVideoControls: false })
        mount.viewer.open({ items: [{ id: "v", kind: "video", src: "v.mp4" }] })
        let video = mount.root.querySelector("video[data-yorozu-media-stage]") as HTMLVideoElement
        expect(video).toBeTruthy()
        expect(video.controls).toBe(false)
    })

    it("keeps native controls by default", () => {
        mount = setup(undefined)
        mount.viewer.open({ items: [{ id: "v", kind: "video", src: "v.mp4" }] })
        let video = mount.root.querySelector("video[data-yorozu-media-stage]") as HTMLVideoElement
        expect(video.controls).toBe(true)
    })

    it("reports loading → error and marks the active pane", () => {
        let events: MediaPaneStateEvent[] = []
        mount = setup({ onPaneState: (e) => events.push(e) })
        mount.viewer.open({ items: [img("a")] })
        let stage = mount.root.querySelector("img[data-yorozu-media-stage]") as HTMLImageElement
        expect(events.at(-1)).toEqual({ id: "a", state: "loading" })
        stage.onerror?.(new Event("error"))
        let pane = mount.root.querySelector('[data-yorozu-media-pane][data-side="active"]') as HTMLElement
        expect(pane.hasAttribute("data-yorozu-media-error")).toBe(true)
        expect(events.at(-1)).toEqual({ id: "a", state: "error" })
    })

    it("reports ready on load and setItems clears a previous error", () => {
        let events: MediaPaneStateEvent[] = []
        mount = setup({ onPaneState: (e) => events.push(e) })
        mount.viewer.open({ items: [img("a")] })
        ;(mount.root.querySelector("img[data-yorozu-media-stage]") as HTMLImageElement).onerror?.(new Event("error"))
        mount.viewer.setItems([img("a")], 0)
        let stage = mount.root.querySelector("img[data-yorozu-media-stage]") as HTMLImageElement
        let pane = mount.root.querySelector('[data-yorozu-media-pane][data-side="active"]') as HTMLElement
        expect(stage).toBeTruthy()
        stage.dispatchEvent(new Event("load"))
        expect(events.at(-1)?.state).toBe("ready")
        expect(pane.hasAttribute("data-yorozu-media-error")).toBe(false)
    })

    it("after an error, setCanNav and setFilmstrip keep the pane and fire no new loading", () => {
        let events: MediaPaneStateEvent[] = []
        mount = setup({ onPaneState: (e) => events.push(e) })
        mount.viewer.open({ items: [img("a")] })
        let pane = mount.root.querySelector('[data-yorozu-media-pane][data-side="active"]') as HTMLElement
        ;(mount.root.querySelector("img[data-yorozu-media-stage]") as HTMLImageElement).onerror?.(new Event("error"))
        expect(events.at(-1)?.state).toBe("error")
        let afterError = events.length
        mount.viewer.setCanNav({ older: true })
        mount.viewer.setFilmstrip(false)
        expect(mount.root.querySelector('[data-yorozu-media-pane][data-side="active"]')).toBe(pane)
        expect(events.slice(afterError).some((e) => e.state === "loading")).toBe(false)
        expect(pane.hasAttribute("data-yorozu-media-error")).toBe(true)
    })

    it("open again on a failed item retries the pane", () => {
        let events: MediaPaneStateEvent[] = []
        mount = setup({ onPaneState: (e) => events.push(e) })
        mount.viewer.open({ items: [img("a")] })
        ;(mount.root.querySelector("img[data-yorozu-media-stage]") as HTMLImageElement).onerror?.(new Event("error"))
        expect(events.at(-1)?.state).toBe("error")
        let afterError = events.length
        mount.viewer.open({ items: [img("a")] })
        expect(events.slice(afterError).some((e) => e.state === "loading")).toBe(true)
    })
})

describe("thumbLabel (G7)", () => {
    it("prefers alt, else kind + position", () => {
        expect(thumbLabel({ alt: "Sunrise" }, 0, 3)).toBe("Sunrise")
        expect(thumbLabel({ kind: "video" }, 2, 10)).toBe("Video 3 of 10")
        expect(thumbLabel({ kind: "image" }, 0, 2)).toBe("Photo 1 of 2")
        expect(thumbLabel({ kind: "gif" }, 1, 2)).toBe("GIF 2 of 2")
    })
})
