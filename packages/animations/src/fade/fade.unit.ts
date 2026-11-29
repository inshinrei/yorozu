// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { createFakeAnimate } from "../_test/fake-animate"
import { createFade, FADE_EASING, FADE_MS, type Fade } from "./fade"

type FakeNode = {
    style: CSSStyleDeclaration
    animate: ReturnType<typeof createFakeAnimate>
}

function createFakeStyle(): CSSStyleDeclaration {
    let store: Record<string, string> = {}
    return new Proxy(store, {
        get(target, prop) {
            if (prop === "setProperty") {
                return (key: string, value: string | null) => {
                    target[key] = value ?? ""
                }
            }
            if (prop === "removeProperty") {
                return (key: string) => {
                    delete target[key]
                }
            }
            if (prop === "getPropertyValue") {
                return (key: string) => target[key] ?? ""
            }
            return target[prop as string] ?? ""
        },
        set(target, prop, value) {
            target[prop as string] = String(value)
            return true
        },
    }) as unknown as CSSStyleDeclaration
}

function createFakeEl(): FakeNode {
    return {
        style: createFakeStyle(),
        animate,
    }
}

let computed: Record<string, string>
let animate = createFakeAnimate()
let el: HTMLElement
let fade: Fade
let originalAnimate: typeof HTMLElement.prototype.animate

describe("createFade", () => {
    beforeEach(() => {
        computed = { opacity: "" }
        animate = createFakeAnimate()
        originalAnimate = HTMLElement.prototype.animate
        HTMLElement.prototype.animate = animate as unknown as typeof HTMLElement.prototype.animate
        vi.spyOn(globalThis, "getComputedStyle").mockImplementation(() => computed as unknown as CSSStyleDeclaration)
        el = document.createElement("div")
        document.body.append(el)
        fade = createFade(el)
    })

    afterEach(() => {
        el.remove()
        HTMLElement.prototype.animate = originalAnimate
        vi.restoreAllMocks()
        vi.useRealTimers()
        vi.unstubAllGlobals()
    })

    it("defaults to 200ms control-scale ease", async () => {
        expect(FADE_MS).toBe(200)
        expect(FADE_EASING).toBe("cubic-bezier(0.25, 0.1, 0.25, 1)")
        let el = createFakeEl()
        let fade = createFade(el as unknown as HTMLElement)
        let playback = fade.setVisible(true)
        expect(animate).toHaveBeenCalledOnce()
        let frames = animate.mock.calls[0]![0]
        let opts = animate.mock.calls[0]![1]!
        expect(frames).toEqual([{ opacity: "0" }, { opacity: "1" }])
        expect(opts.duration).toBe(200)
        expect(opts.easing).toBe("cubic-bezier(0.25, 0.1, 0.25, 1)")
        expect(await playback.done).toBe(true)
    })

    it("setVisible(false) animates opacity 1 → 0", async () => {
        let el = createFakeEl()
        let fade = createFade(el as unknown as HTMLElement)
        await fade.setVisible(true).done
        animate.mockClear()
        let playback = fade.setVisible(false)
        let frames = animate.mock.calls[0]![0]
        expect(frames).toEqual([{ opacity: "1" }, { opacity: "0" }])
        expect(await playback.done).toBe(true)
        expect(el.style.getPropertyValue("opacity")).toBe("0")
    })

    it("duration 0 snaps instantly and does not call animate", async () => {
        let el = createFakeEl()
        let fade = createFade(el as unknown as HTMLElement, { durationMs: 0 })
        expect(await fade.setVisible(true).done).toBe(true)
        expect(el.style.getPropertyValue("opacity")).toBe("1")
        expect(await fade.setVisible(false).done).toBe(true)
        expect(el.style.getPropertyValue("opacity")).toBe("0")
        expect(animate).not.toHaveBeenCalled()
    })

    it("honors durationMs and easing overrides", () => {
        let el = createFakeEl()
        let fade = createFade(el as unknown as HTMLElement, { durationMs: 40, easing: "linear" })
        fade.setVisible(true)
        let opts = animate.mock.calls[0]![1]!
        expect(opts.duration).toBe(40)
        expect(opts.easing).toBe("linear")
    })

    it("resolves false when cancelled mid-run", async () => {
        let cancel = vi.fn()
        animate = createFakeAnimate(() => ({
            finished: new Promise<void>(() => undefined),
            cancel,
        }))
        let el = createFakeEl()
        let fade = createFade(el as unknown as HTMLElement)
        let playback = fade.setVisible(true)
        playback.cancel()
        expect(cancel).toHaveBeenCalled()
        expect(await playback.done).toBe(false)
    })

    it("a new setVisible cancels the in-flight playback", async () => {
        let cancel = vi.fn()
        animate = createFakeAnimate(() => ({
            finished: new Promise<void>(() => undefined),
            cancel,
        }))
        let el = createFakeEl()
        let fade = createFade(el as unknown as HTMLElement)
        let first = fade.setVisible(true)
        let second = fade.setVisible(false)
        expect(await first.done).toBe(false)
        expect(cancel).toHaveBeenCalled()
        let frames = animate.mock.calls[1]![0]
        expect(frames).toEqual([{ opacity: "1" }, { opacity: "0" }])
        second.cancel()
        expect(await second.done).toBe(false)
    })

    it("destroy cancels an in-flight fade", async () => {
        let cancel = vi.fn()
        animate = createFakeAnimate(() => ({
            finished: new Promise<void>(() => undefined),
            cancel,
        }))
        let el = createFakeEl()
        let fade = createFade(el as unknown as HTMLElement)
        let playback = fade.setVisible(true)
        expect(el.style.getPropertyValue("will-change")).toBe("opacity")
        fade.destroy()
        expect(cancel).toHaveBeenCalled()
        expect(await playback.done).toBe(false)
        expect(el.style.getPropertyValue("will-change")).toBe("")
        expect(() => fade.destroy()).not.toThrow()
    })

    it("same-direction while running returns the in-flight playback", async () => {
        let a = fade.setVisible(true)
        let b = fade.setVisible(true)
        expect(b).toBe(a)
        expect(animate).toHaveBeenCalledOnce()
    })

    it("reverse mid-fade starts from computed opacity", () => {
        fade.setVisible(true)
        computed.opacity = "0.4"
        animate.mockClear()
        fade.setVisible(false)
        expect(animate.mock.calls[0]![0]).toEqual([{ opacity: "0.4" }, { opacity: "0" }])
        expect(animate.mock.calls[0]![1]).toMatchObject({ duration: 80 })
    })

    it("level low snaps without animate", async () => {
        let fade = createFade(el, { level: () => "low" })
        expect(await fade.setVisible(true).done).toBe(true)
        expect(animate).not.toHaveBeenCalled()
        expect(el.style.opacity).toBe("1")
    })

    it("level med plays the fade", () => {
        let fade = createFade(el, { level: () => "med" })
        fade.setVisible(true)
        expect(animate).toHaveBeenCalledOnce()
        expect(animate.mock.calls[0]![0]).toEqual([{ opacity: "0" }, { opacity: "1" }])
    })
})
