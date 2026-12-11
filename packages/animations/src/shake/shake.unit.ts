// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { createFakeAnimate } from "../_test/fake-animate"
import { playShake, SHAKE_MS, SHAKE_OFFSETS, SHAKE_REDUCED_MS } from "./shake"

let animate = createFakeAnimate()
let originalAnimate: typeof HTMLElement.prototype.animate
let el: HTMLElement

describe("playShake", () => {
    beforeEach(() => {
        animate = createFakeAnimate()
        originalAnimate = HTMLElement.prototype.animate
        HTMLElement.prototype.animate = animate as unknown as typeof HTMLElement.prototype.animate
        el = document.createElement("div")
        document.body.append(el)
    })

    afterEach(() => {
        el.remove()
        HTMLElement.prototype.animate = originalAnimate
        vi.restoreAllMocks()
    })

    it("high: 0, -8, 8, -6, 6, -2.8, 0 px over 360 ms on translate, linear, no fill", async () => {
        let playback = playShake(el, { level: () => "high" })
        expect(animate).toHaveBeenCalledTimes(1)
        let frames = animate.mock.calls[0]![0] as Keyframe[]
        expect(frames.map((f) => f.translate)).toEqual([
            "0px 0px",
            "-8px 0px",
            "8px 0px",
            "-6px 0px",
            "6px 0px",
            "-2.8px 0px",
            "0px 0px",
        ])
        expect(frames.map((f) => f.offset)).toEqual([0, 1 / 6, 2 / 6, 3 / 6, 4 / 6, 5 / 6, 1])
        expect(animate.mock.calls[0]![1]).toEqual({ duration: SHAKE_MS, easing: "linear", fill: "none" })
        expect(SHAKE_OFFSETS).toEqual([0, -8, 8, -6, 6, -2.8, 0])
        expect(await playback.done).toBe(true)
    })

    it("high: axis y, custom offsets and duration", () => {
        playShake(el, { level: () => "high", axis: "y", offsets: [0, 4, 0], durationMs: 200, easing: "ease-out" })
        let frames = animate.mock.calls[0]![0] as Keyframe[]
        expect(frames.map((f) => f.translate)).toEqual(["0px 0px", "0px 4px", "0px 0px"])
        expect(animate.mock.calls[0]![1]).toEqual({ duration: 200, easing: "ease-out", fill: "none" })
    })

    it("high: fewer than two offsets falls back to the default curve", () => {
        playShake(el, { level: () => "high", offsets: [5] })
        expect((animate.mock.calls[0]![0] as Keyframe[]).length).toBe(SHAKE_OFFSETS.length)
    })

    it("med: no movement, a 150 ms opacity dip to 0.55 and back", async () => {
        let playback = playShake(el, { level: () => "med" })
        let frames = animate.mock.calls[0]![0] as Keyframe[]
        expect(frames).toEqual([{ offset: 0 }, { offset: 0.5, opacity: "0.55" }, { offset: 1 }])
        expect(frames.some((f) => "translate" in f || "transform" in f)).toBe(false)
        expect(animate.mock.calls[0]![1]).toEqual({ duration: SHAKE_REDUCED_MS, easing: "linear", fill: "none" })
        expect(await playback.done).toBe(true)
    })

    it("med: reducedMs and reducedOpacity are options", () => {
        playShake(el, { level: () => "med", reducedMs: 240, reducedOpacity: 0.7 })
        expect(animate.mock.calls[0]![0]).toEqual([{ offset: 0 }, { offset: 0.5, opacity: "0.7" }, { offset: 1 }])
        expect(animate.mock.calls[0]![1]!.duration).toBe(240)
    })

    it("low: nothing animates and done resolves true", async () => {
        let playback = playShake(el, { level: () => "low" })
        expect(animate).not.toHaveBeenCalled()
        expect(await playback.done).toBe(true)
    })

    it("level defaults to defaultLevel", () => {
        playShake(el)
        expect(animate).toHaveBeenCalledTimes(1)
    })

    it("cancel cancels the animation and done resolves false", async () => {
        let cancel = vi.fn()
        animate = createFakeAnimate(() => ({ finished: new Promise<void>(() => undefined), cancel }))
        HTMLElement.prototype.animate = animate as unknown as typeof HTMLElement.prototype.animate
        let playback = playShake(el, { level: () => "high" })
        playback.cancel()
        expect(cancel).toHaveBeenCalledTimes(1)
        expect(await playback.done).toBe(false)
    })

    it("an element without animate() resolves true", async () => {
        Reflect.deleteProperty(HTMLElement.prototype, "animate")
        let playback = playShake(el, { level: () => "high" })
        expect(await playback.done).toBe(true)
    })

    it("does not touch the element's transform", () => {
        el.style.transform = "scale(2)"
        playShake(el, { level: () => "high" })
        expect(el.style.transform).toBe("scale(2)")
    })

    it("med with reducedCue none: no animation at all (the host shows the error as a state, e.g. a tint)", async () => {
        let playback = playShake(el, { level: () => "med", reducedCue: "none" })
        expect(animate).not.toHaveBeenCalled()
        expect(await playback.done).toBe(true)
    })

    it("high with reducedCue none still shakes", () => {
        playShake(el, { level: () => "high", reducedCue: "none" })
        expect(animate).toHaveBeenCalledTimes(1)
        expect((animate.mock.calls[0]![0] as Keyframe[])[1]!.translate).toBe("-8px 0px")
    })

    it("med with reducedCue dip keeps the 1.2.2 dip", () => {
        playShake(el, { level: () => "med", reducedCue: "dip" })
        expect(animate.mock.calls[0]![0]).toEqual([{ offset: 0 }, { offset: 0.5, opacity: "0.55" }, { offset: 1 }])
    })
})
