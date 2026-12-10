// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { createFakeAnimate } from "../../animations/src/_test/fake-animate"
import { growFromRect, shrinkToRect } from "./grow-from-rect"

let animate = createFakeAnimate()
let originalAnimate: typeof HTMLElement.prototype.animate
let nodes: HTMLElement[] = []

function rect(left: number, top: number, width: number, height: number): DOMRect {
    return { x: left, y: top, left, top, width, height, right: left + width, bottom: top + height, toJSON() {} }
}

function makeEl(box: DOMRect): HTMLElement {
    let el = document.createElement("div")
    el.getBoundingClientRect = () => box
    document.body.append(el)
    nodes.push(el)
    return el
}

function callsOf(prop: string): { frames: Keyframe[]; opts: KeyframeAnimationOptions }[] {
    let out: { frames: Keyframe[]; opts: KeyframeAnimationOptions }[] = []
    for (let call of animate.mock.calls) {
        let start = call[0]![0] as Record<string, string>
        if (prop in start) out.push({ frames: call[0] as Keyframe[], opts: call[1]! })
    }
    return out
}

let from = rect(100, 50, 40, 32)
let laidOut = rect(80, 58, 360, 440)

describe("growFromRect / shrinkToRect durationMs, easing, reducedMs (r217)", () => {
    beforeEach(() => {
        animate = createFakeAnimate()
        originalAnimate = HTMLElement.prototype.animate
        HTMLElement.prototype.animate = animate as unknown as typeof HTMLElement.prototype.animate
        vi.spyOn(globalThis, "getComputedStyle").mockImplementation(
            () => ({ opacity: "", translate: "", clipPath: "" }) as unknown as CSSStyleDeclaration,
        )
        nodes = []
    })

    afterEach(() => {
        for (let el of nodes) el.remove()
        HTMLElement.prototype.animate = originalAnimate
        vi.restoreAllMocks()
    })

    it("grow: durationMs sets the shape duration and re-solves the spring", () => {
        let def = makeEl(laidOut)
        growFromRect(def, { from, radiusTo: 20 })
        let defEasing = String(callsOf("translate")[0]!.opts.easing)
        animate.mockClear()
        let el = makeEl(laidOut)
        growFromRect(el, { from, radiusTo: 20, durationMs: 560 })
        expect(callsOf("translate")[0]!.opts.duration).toBe(560)
        expect(callsOf("clipPath")[0]!.opts.duration).toBe(560)
        expect(String(callsOf("clipPath")[0]!.opts.easing)).toMatch(/^linear\(/)
        expect(String(callsOf("clipPath")[0]!.opts.easing)).not.toBe(defEasing)
        expect(callsOf("opacity")[0]!.opts.duration).toBe(90)
    })

    it("grow: an explicit easing replaces the spring", () => {
        let el = makeEl(laidOut)
        growFromRect(el, { from, radiusTo: 20, durationMs: 300, easing: "cubic-bezier(0.2, 0, 0, 1)" })
        expect(callsOf("translate")[0]!.opts.easing).toBe("cubic-bezier(0.2, 0, 0, 1)")
        expect(callsOf("clipPath")[0]!.opts.duration).toBe(300)
    })

    it("grow: omitting the options keeps 360 ms and the same spring", () => {
        let el = makeEl(laidOut)
        growFromRect(el, { from, radiusTo: 20 })
        expect(callsOf("translate")[0]!.opts.duration).toBe(360)
    })

    it("shrink: durationMs scales the shape, the fade delay and the fade with it", () => {
        let el = makeEl(laidOut)
        el.style.clipPath = "none"
        shrinkToRect(el, { to: from, radiusFrom: 20, durationMs: 480 })
        expect(callsOf("translate")[0]!.opts).toEqual(expect.objectContaining({ duration: 480, delay: 60 }))
        expect(callsOf("clipPath")[0]!.opts).toEqual(expect.objectContaining({ duration: 480, delay: 60 }))
        expect(callsOf("opacity")[0]!.opts).toEqual(expect.objectContaining({ duration: 180, delay: 380 }))
    })

    it("shrink: omitting the options keeps 240 ms, 30 ms delay, 190 ms fade delay", () => {
        let el = makeEl(laidOut)
        el.style.clipPath = "none"
        shrinkToRect(el, { to: from, radiusFrom: 20 })
        expect(callsOf("translate")[0]!.opts).toEqual(expect.objectContaining({ duration: 240, delay: 30 }))
        expect(callsOf("opacity")[0]!.opts).toEqual(expect.objectContaining({ duration: 90, delay: 190 }))
    })

    it("reducedMs sets the med-level fade for grow and shrink; default stays 150", () => {
        let g = makeEl(laidOut)
        growFromRect(g, { from, radiusTo: 20, level: () => "med", reducedMs: 240 })
        expect(callsOf("opacity")[0]!.opts).toEqual(expect.objectContaining({ duration: 240, easing: "linear" }))
        animate.mockClear()
        let s = makeEl(laidOut)
        shrinkToRect(s, { to: from, level: () => "med", reducedMs: 240 })
        expect(callsOf("opacity")[0]!.opts).toEqual(expect.objectContaining({ duration: 240, easing: "linear" }))
        animate.mockClear()
        let d = makeEl(laidOut)
        shrinkToRect(d, { to: from, level: () => "med" })
        expect(callsOf("opacity")[0]!.opts.duration).toBe(150)
    })

    it("low level ignores the options and settles at once", async () => {
        let el = makeEl(laidOut)
        let playback = growFromRect(el, { from, radiusTo: 20, durationMs: 900, level: () => "low" })
        expect(animate).not.toHaveBeenCalled()
        expect(await playback.done).toBe(true)
        expect(el.style.opacity).toBe("1")
    })
})
