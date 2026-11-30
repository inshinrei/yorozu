// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { createFakeAnimate } from "../_test/fake-animate"
import type { AnimationLevel } from "../core/level"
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

type Frame = Record<string, string>

function tweenFor(prop: string): { frames: Frame[]; opts: KeyframeAnimationOptions } | undefined {
    let call = animate.mock.calls.find((entry) => {
        let first = (entry[0] as Frame[] | undefined)?.[0]
        return first != null && prop in first
    })
    if (!call) return undefined
    return { frames: call[0] as Frame[], opts: call[1] as KeyframeAnimationOptions }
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

    it("calls a duration function on each play with the level and direction", async () => {
        let level: AnimationLevel = "high"
        let durationMs = vi.fn((next: AnimationLevel, direction: "in" | "out") => {
            if (next !== "high") return 80
            return direction === "in" ? 160 : 120
        })
        let node = createFakeEl()
        let fade = createFade(node as unknown as HTMLElement, {
            durationMs,
            easing: "linear",
            level: () => level,
            offset: { x: -6, y: 0 },
        })
        expect(durationMs).not.toHaveBeenCalled()
        let show = fade.setVisible(true)
        expect(durationMs).toHaveBeenCalledTimes(1)
        expect(durationMs).toHaveBeenCalledWith("high", "in")
        expect(fade.setVisible(true)).toBe(show)
        expect(durationMs).toHaveBeenCalledTimes(1)
        expect(tweenFor("opacity")!.opts).toMatchObject({ duration: 160, easing: "linear" })
        expect(tweenFor("translate")!.opts).toMatchObject({ duration: 160, easing: "linear" })
        expect(await show.done).toBe(true)
        animate.mockClear()
        level = "med"
        let hide = fade.setVisible(false)
        expect(durationMs).toHaveBeenLastCalledWith("med", "out")
        expect(tweenFor("opacity")!.opts.duration).toBe(80)
        expect(tweenFor("translate")).toBeUndefined()
        expect(await hide.done).toBe(true)
    })

    it("uses separate in and out durations from the function", async () => {
        let node = createFakeEl()
        let fade = createFade(node as unknown as HTMLElement, {
            durationMs: (_level, direction) => (direction === "in" ? 160 : 120),
            offset: { x: -6, y: 0 },
        })
        expect(await fade.setVisible(true).done).toBe(true)
        expect(tweenFor("opacity")!.frames).toEqual([{ opacity: "0" }, { opacity: "1" }])
        expect(tweenFor("opacity")!.opts.duration).toBe(160)
        expect(tweenFor("translate")!.frames).toEqual([{ translate: "-6px 0px" }, { translate: "0px 0px" }])
        expect(tweenFor("translate")!.opts.duration).toBe(160)
        animate.mockClear()
        expect(await fade.setVisible(false).done).toBe(true)
        expect(tweenFor("opacity")!.frames).toEqual([{ opacity: "1" }, { opacity: "0" }])
        expect(tweenFor("opacity")!.opts.duration).toBe(120)
        expect(tweenFor("translate")!.frames).toEqual([{ translate: "0px 0px" }, { translate: "-6px 0px" }])
        expect(tweenFor("translate")!.opts.duration).toBe(120)
    })

    it("level low snaps opacity and does not slide", async () => {
        let node = createFakeEl()
        node.style.setProperty("transform", "scale(1.2)")
        node.style.setProperty("translate", "4px 1px")
        let fade = createFade(node as unknown as HTMLElement, {
            durationMs: () => 160,
            offset: { x: -6, y: 4 },
            level: () => "low",
        })
        expect(await fade.setVisible(true).done).toBe(true)
        expect(animate).not.toHaveBeenCalled()
        expect(node.style.getPropertyValue("opacity")).toBe("1")
        expect(node.style.getPropertyValue("translate")).toBe("4px 1px")
        expect(node.style.getPropertyValue("transform")).toBe("scale(1.2)")
        expect(await fade.setVisible(false).done).toBe(true)
        expect(node.style.getPropertyValue("opacity")).toBe("0")
        expect(node.style.getPropertyValue("translate")).toBe("4px 1px")
        expect(animate).not.toHaveBeenCalled()
    })

    it("level med fades opacity and leaves translate alone", async () => {
        let node = createFakeEl()
        node.style.setProperty("transform", "rotate(4deg)")
        node.style.setProperty("translate", "4px 1px")
        let fade = createFade(node as unknown as HTMLElement, {
            durationMs: 90,
            offset: { x: -6, y: 0 },
            level: () => "med",
        })
        let playback = fade.setVisible(true)
        expect(node.style.getPropertyValue("will-change")).toBe("opacity")
        expect(tweenFor("opacity")!.frames).toEqual([{ opacity: "0" }, { opacity: "1" }])
        expect(tweenFor("opacity")!.opts.duration).toBe(90)
        expect(tweenFor("translate")).toBeUndefined()
        expect(await playback.done).toBe(true)
        expect(node.style.getPropertyValue("opacity")).toBe("1")
        expect(node.style.getPropertyValue("translate")).toBe("4px 1px")
        expect(node.style.getPropertyValue("transform")).toBe("rotate(4deg)")
        expect(node.style.getPropertyValue("will-change")).toBe("")
    })

    it("level high slides from the physical offset and clears that translate at rest", async () => {
        let node = createFakeEl()
        node.style.setProperty("transform", "scale(1.2)")
        node.style.setProperty("translate", "4px 1px")
        let fade = createFade(node as unknown as HTMLElement, {
            durationMs: 160,
            offset: { x: -6, y: 2 },
            level: () => "high",
        })
        let show = fade.setVisible(true)
        expect(node.style.getPropertyValue("will-change")).toBe("opacity, translate")
        expect(tweenFor("translate")!.frames).toEqual([{ translate: "-6px 2px" }, { translate: "0px 0px" }])
        expect(tweenFor("translate")!.opts.duration).toBe(160)
        expect(node.style.getPropertyValue("transform")).toBe("scale(1.2)")
        expect(await show.done).toBe(true)
        expect(node.style.getPropertyValue("opacity")).toBe("1")
        expect(node.style.getPropertyValue("translate")).toBe("4px 1px")
        expect(node.style.getPropertyValue("transform")).toBe("scale(1.2)")
        expect(node.style.getPropertyValue("will-change")).toBe("")
        animate.mockClear()
        expect(await fade.setVisible(false).done).toBe(true)
        expect(tweenFor("translate")!.frames).toEqual([{ translate: "0px 0px" }, { translate: "-6px 2px" }])
        expect(node.style.getPropertyValue("opacity")).toBe("0")
        expect(node.style.getPropertyValue("translate")).toBe("4px 1px")
        expect(node.style.getPropertyValue("transform")).toBe("scale(1.2)")
    })

    it("a zero offset does not slide", () => {
        let node = createFakeEl()
        let fade = createFade(node as unknown as HTMLElement, {
            offset: { x: 0, y: 0 },
            level: () => "high",
        })
        fade.setVisible(true)
        expect(animate).toHaveBeenCalledOnce()
        expect(tweenFor("translate")).toBeUndefined()
        expect(tweenFor("opacity")!.frames).toEqual([{ opacity: "0" }, { opacity: "1" }])
    })

    it("reverse mid-slide continues from the current opacity and translate", () => {
        let node = createFakeEl()
        let fade = createFade(node as unknown as HTMLElement, {
            durationMs: 200,
            offset: { x: -6, y: 0 },
            level: () => "high",
        })
        fade.setVisible(true)
        computed.opacity = "0.4"
        computed.translate = "-2px 0px"
        animate.mockClear()
        fade.setVisible(false)
        expect(tweenFor("opacity")!.frames).toEqual([{ opacity: "0.4" }, { opacity: "0" }])
        expect(tweenFor("opacity")!.opts.duration).toBe(80)
        expect(tweenFor("translate")!.frames).toEqual([{ translate: "-2px 0px" }, { translate: "-6px 0px" }])
        expect(tweenFor("translate")!.opts.duration).toBe(80)
    })

    it("dropping to med mid-slide removes the slide and keeps a prior translate", () => {
        let level: AnimationLevel = "high"
        let node = createFakeEl()
        node.style.setProperty("translate", "4px 1px")
        node.style.setProperty("transform", "scale(1.2)")
        let fade = createFade(node as unknown as HTMLElement, {
            durationMs: 200,
            offset: { x: -6, y: 0 },
            level: () => level,
        })
        fade.setVisible(true)
        computed.opacity = "0.4"
        computed.translate = "-2px 0px"
        level = "med"
        animate.mockClear()
        fade.setVisible(false)
        expect(node.style.getPropertyValue("translate")).toBe("4px 1px")
        expect(node.style.getPropertyValue("transform")).toBe("scale(1.2)")
        expect(tweenFor("translate")).toBeUndefined()
        expect(tweenFor("opacity")!.frames).toEqual([{ opacity: "0.4" }, { opacity: "0" }])
        expect(tweenFor("opacity")!.opts.duration).toBe(80)
        expect(node.style.getPropertyValue("will-change")).toBe("opacity")
    })

    it("destroy restores a prior translate", async () => {
        let cancel = vi.fn()
        animate = createFakeAnimate(() => ({
            finished: new Promise<void>(() => undefined),
            cancel,
        }))
        let node = createFakeEl()
        node.style.setProperty("translate", "4px 1px")
        node.style.setProperty("transform", "scale(1.2)")
        let fade = createFade(node as unknown as HTMLElement, {
            offset: { x: -6, y: 0 },
            level: () => "high",
        })
        let playback = fade.setVisible(true)
        computed.translate = "-2px 0px"
        expect(node.style.getPropertyValue("will-change")).toBe("opacity, translate")
        fade.destroy()
        expect(cancel).toHaveBeenCalled()
        expect(await playback.done).toBe(false)
        expect(node.style.getPropertyValue("translate")).toBe("4px 1px")
        expect(node.style.getPropertyValue("transform")).toBe("scale(1.2)")
        expect(node.style.getPropertyValue("will-change")).toBe("")
        expect(() => fade.destroy()).not.toThrow()
    })

    it("destroy removes a translate it wrote when the element had none", async () => {
        animate = createFakeAnimate(() => ({
            finished: new Promise<void>(() => undefined),
            cancel: vi.fn(),
        }))
        let node = createFakeEl()
        let fade = createFade(node as unknown as HTMLElement, {
            offset: { x: -6, y: 0 },
            level: () => "high",
        })
        let playback = fade.setVisible(false)
        computed.translate = "-3px 0px"
        fade.destroy()
        expect(await playback.done).toBe(false)
        expect(node.style.getPropertyValue("translate")).toBe("")
        expect(node.style.getPropertyValue("will-change")).toBe("")
    })
})
