// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { createFakeAnimate } from "../../animations/src/_test/fake-animate"
import { growFromRect, shrinkToRect } from "./grow-from-rect"

let computed: Record<string, string>
let animate = createFakeAnimate()
let originalAnimate: typeof HTMLElement.prototype.animate
let nodes: HTMLElement[] = []

function rect(left: number, top: number, width: number, height: number): DOMRect {
    return {
        x: left,
        y: top,
        left,
        top,
        width,
        height,
        right: left + width,
        bottom: top + height,
        toJSON() {},
    }
}

function makeEl(box: DOMRect): HTMLElement {
    let el = document.createElement("div")
    el.getBoundingClientRect = () => box
    document.body.append(el)
    nodes.push(el)
    return el
}

function stubAnimate(): void {
    HTMLElement.prototype.animate = animate as unknown as typeof HTMLElement.prototype.animate
}

function callsOf(prop: string, from?: string): { frames: Keyframe[]; opts: KeyframeAnimationOptions }[] {
    let out: { frames: Keyframe[]; opts: KeyframeAnimationOptions }[] = []
    for (let call of animate.mock.calls) {
        let start = call[0]![0] as Record<string, string>
        if (!(prop in start)) continue
        if (from !== undefined && start[prop] !== from) continue
        out.push({ frames: call[0] as Keyframe[], opts: call[1]! })
    }
    return out
}

let from = rect(100, 50, 40, 32)
let laidOut = rect(80, 58, 360, 440)
let tileTranslate = "20px -8px"
let tileClip = "inset(0px 320px 408px 0px round 8px)"
let fullClip = "inset(0px 0px 0px 0px round 20px)"

describe("growFromRect / shrinkToRect", () => {
    beforeEach(() => {
        computed = { opacity: "", translate: "", clipPath: "" }
        animate = createFakeAnimate()
        originalAnimate = HTMLElement.prototype.animate
        stubAnimate()
        vi.spyOn(globalThis, "getComputedStyle").mockImplementation(() => computed as unknown as CSSStyleDeclaration)
        nodes = []
    })

    afterEach(() => {
        for (let el of nodes) el.remove()
        HTMLElement.prototype.animate = originalAnimate
        vi.restoreAllMocks()
        vi.unstubAllGlobals()
    })

    it("grows from the source offset, tile clip, and 0.4 opacity on the open spring", async () => {
        let el = makeEl(laidOut)
        let playback = growFromRect(el, { from, radiusTo: 20 })
        expect(callsOf("translate", tileTranslate)).toEqual([
            {
                frames: [{ translate: tileTranslate }, { translate: "0px 0px" }],
                opts: expect.objectContaining({ duration: 360, delay: 0, fill: "backwards" }),
            },
        ])
        expect(callsOf("clipPath", tileClip)[0]!.frames).toEqual([{ clipPath: tileClip }, { clipPath: fullClip }])
        expect(callsOf("clipPath", tileClip)[0]!.opts).toEqual(
            expect.objectContaining({ duration: 360, delay: 0, fill: "backwards" }),
        )
        expect(callsOf("clipPath", tileClip)[0]!.opts.easing).toBe(callsOf("translate", tileTranslate)[0]!.opts.easing)
        expect(String(callsOf("translate", tileTranslate)[0]!.opts.easing)).toMatch(/^linear\(/)
        expect(callsOf("opacity", "0.4")).toEqual([
            {
                frames: [{ opacity: "0.4" }, { opacity: "1" }],
                opts: expect.objectContaining({ duration: 90, fill: "backwards" }),
            },
        ])
        expect(await playback.done).toBe(true)
        expect(el.style.clipPath).toBe("none")
    })

    it("staggers children at 120 + i*28ms capped at 6", () => {
        let el = makeEl(laidOut)
        let stagger = [0, 1, 2, 3, 4, 5, 6, 7].map(() => makeEl(rect(0, 0, 10, 10)))
        growFromRect(el, { from, radiusTo: 20, stagger })
        let childFades = callsOf("opacity", "0")
        expect(childFades).toHaveLength(8)
        expect(childFades.map((c) => c.opts.delay)).toEqual([120, 148, 176, 204, 232, 260, 288, 288])
        expect(callsOf("translate", "0px 6px")).toHaveLength(8)
    })

    it("shrinks clip and translate to the dest rect after a 30ms delay, opacity last", () => {
        let el = makeEl(laidOut)
        el.style.clipPath = "none"
        shrinkToRect(el, { to: from, radiusFrom: 20, radiusTo: 8 })
        expect(callsOf("translate")[0]!.frames).toEqual([{ translate: "" }, { translate: tileTranslate }])
        expect(callsOf("translate")[0]!.opts).toEqual(
            expect.objectContaining({ duration: 240, delay: 30, fill: "backwards" }),
        )
        expect(callsOf("clipPath")[0]!.frames).toEqual([{ clipPath: fullClip }, { clipPath: tileClip }])
        expect(callsOf("clipPath")[0]!.opts).toEqual(expect.objectContaining({ duration: 240, delay: 30 }))
        expect(String(callsOf("clipPath")[0]!.opts.easing)).toMatch(/^linear\(/)
        expect(callsOf("opacity")[0]!.frames).toEqual([{ opacity: "" }, { opacity: "0" }])
        expect(callsOf("opacity")[0]!.opts).toEqual(expect.objectContaining({ duration: 90, delay: 190 }))
    })

    it("fades stagger children over 90ms on close", () => {
        let el = makeEl(laidOut)
        let stagger = [makeEl(rect(0, 0, 10, 10)), makeEl(rect(0, 0, 10, 10))]
        shrinkToRect(el, { to: from, radiusFrom: 20, stagger })
        let childFades = callsOf("opacity").filter((c) => c.opts.duration === 90 && (c.opts.delay ?? 0) === 0)
        expect(childFades).toHaveLength(2)
        for (let fade of childFades) {
            expect(fade.frames[1]).toEqual({ opacity: "0" })
        }
    })

    it("med open is a 150ms linear fade with no clip or translate tween", () => {
        let el = makeEl(laidOut)
        growFromRect(el, { from, radiusTo: 20, level: () => "med" })
        expect(callsOf("translate")).toHaveLength(0)
        expect(callsOf("clipPath")).toHaveLength(0)
        expect(callsOf("opacity")[0]!.frames).toEqual([{ opacity: "0" }, { opacity: "1" }])
        expect(callsOf("opacity")[0]!.opts).toEqual(expect.objectContaining({ duration: 150, easing: "linear" }))
        expect(el.style.clipPath).toBe("none")
        expect(el.style.translate).toBe("0px 0px")
    })

    it("med close is a 150ms linear fade", () => {
        let el = makeEl(laidOut)
        shrinkToRect(el, { to: from, level: () => "med" })
        expect(callsOf("translate")).toHaveLength(0)
        expect(callsOf("clipPath")).toHaveLength(0)
        expect(callsOf("opacity")[0]!.frames).toEqual([{ opacity: "" }, { opacity: "0" }])
        expect(callsOf("opacity")[0]!.opts).toEqual(expect.objectContaining({ duration: 150, easing: "linear" }))
    })

    it("low open writes the rest pose without animating", async () => {
        let el = makeEl(laidOut)
        let playback = growFromRect(el, { from, radiusTo: 20, level: () => "low" })
        expect(animate).not.toHaveBeenCalled()
        expect(el.style.opacity).toBe("1")
        expect(el.style.translate).toBe("0px 0px")
        expect(el.style.clipPath).toBe("none")
        expect(await playback.done).toBe(true)
    })

    it("low close writes the dest pose without animating", async () => {
        let el = makeEl(laidOut)
        let playback = shrinkToRect(el, { to: from, radiusTo: 8, level: () => "low" })
        expect(animate).not.toHaveBeenCalled()
        expect(el.style.opacity).toBe("0")
        expect(el.style.translate).toBe(tileTranslate)
        expect(el.style.clipPath).toBe(tileClip)
        expect(await playback.done).toBe(true)
    })

    it("measures the source tile with translate none so in-flight offset is ignored", () => {
        let el = document.createElement("div")
        el.getBoundingClientRect = () => {
            let t = el.style.translate
            if (!t || t === "none") return laidOut
            let parts = t.split(" ")
            let dx = Number.parseFloat(parts[0] ?? "0") || 0
            let dy = Number.parseFloat(parts[1] ?? "0") || 0
            return rect(laidOut.left + dx, laidOut.top + dy, laidOut.width, laidOut.height)
        }
        document.body.append(el)
        nodes.push(el)
        el.style.translate = "20px -8px"
        shrinkToRect(el, { to: from, radiusFrom: 20, radiusTo: 8, level: () => "low" })
        expect(el.style.translate).toBe(tileTranslate)
        expect(el.style.clipPath).toBe(tileClip)
    })

    it("omitted level follows OS reduce-motion", () => {
        window.matchMedia = (query: string) =>
            ({
                matches: query.includes("prefers-reduced-motion"),
                media: query,
                addEventListener() {},
                removeEventListener() {},
            }) as unknown as MediaQueryList
        try {
            let el = makeEl(laidOut)
            growFromRect(el, { from, radiusTo: 20 })
            expect(callsOf("translate")).toHaveLength(0)
            expect(callsOf("clipPath")).toHaveLength(0)
            expect(callsOf("opacity")[0]!.frames).toEqual([{ opacity: "0" }, { opacity: "1" }])
            expect(callsOf("opacity")[0]!.opts).toEqual(expect.objectContaining({ duration: 150, easing: "linear" }))
        } finally {
            Reflect.deleteProperty(window, "matchMedia")
        }
    })

    it("shrink starts from the in-flight computed pose", () => {
        let finish: Array<() => void> = []
        animate = createFakeAnimate(() => {
            let done!: () => void
            let finished = new Promise<void>((resolve) => {
                done = resolve
            })
            finish.push(done)
            return { finished, cancel: vi.fn() }
        })
        stubAnimate()
        let el = makeEl(laidOut)
        growFromRect(el, { from, radiusTo: 20 })
        computed.translate = "10px 4px"
        computed.clipPath = "inset(8px 80px 100px 0px round 14px)"
        computed.opacity = "0.7"
        animate.mockClear()
        shrinkToRect(el, { to: from, radiusFrom: 20, radiusTo: 8 })
        expect(callsOf("translate")[0]!.frames).toEqual([{ translate: "10px 4px" }, { translate: tileTranslate }])
        expect(callsOf("clipPath")[0]!.frames).toEqual([
            { clipPath: "inset(8px 80px 100px 0px round 14px)" },
            { clipPath: tileClip },
        ])
        expect(callsOf("opacity").at(-1)!.frames).toEqual([{ opacity: "0.7" }, { opacity: "0" }])
        for (let done of finish) done()
    })

    describe("shrinkToRect mode scale (1.2.3)", () => {
        it("scales and moves the whole element onto the dest rect, origin 0 0, after the 30 ms delay", () => {
            let el = makeEl(laidOut)
            shrinkToRect(el, { to: from, mode: "scale", radiusFrom: 20, radiusTo: 8, level: () => "high" })
            expect(el.style.transformOrigin).toBe("0px 0px")
            let scale = callsOf("scale")[0]!
            expect(scale.frames).toEqual([{ scale: "1 1" }, { scale: `${40 / 360} ${32 / 440}` }])
            expect(scale.opts.delay).toBe(30)
            expect(scale.opts.duration).toBe(240)
            let move = callsOf("translate")[0]!
            expect(move.frames[1]).toEqual({ translate: tileTranslate })
            expect(callsOf("clipPath")).toHaveLength(0)
        })

        it("counter-scales the radius so it ends at radiusTo on screen", () => {
            let el = makeEl(laidOut)
            shrinkToRect(el, { to: from, mode: "scale", radiusFrom: 20, radiusTo: 8, level: () => "high" })
            let r = callsOf("borderRadius")[0]!
            expect(r.frames[0]).toEqual({ borderRadius: "20px" })
            expect(r.frames[1]).toEqual({ borderRadius: `${8 / (40 / 360)}px / ${8 / (32 / 440)}px` })
        })

        it("fadeAt / fadeFor place the element fade as fractions of the shape", () => {
            let el = makeEl(laidOut)
            shrinkToRect(el, {
                to: from,
                mode: "scale",
                durationMs: 560,
                fadeAt: 0.5,
                fadeFor: 0.5,
                level: () => "high",
            })
            let fade = callsOf("opacity").at(-1)!
            expect(fade.opts.delay).toBe(280)
            expect(fade.opts.duration).toBe(280)
        })

        it("med stays a 150 ms fade with no scale or move (reduced motion)", () => {
            let el = makeEl(laidOut)
            shrinkToRect(el, { to: from, mode: "scale", level: () => "med" })
            expect(callsOf("scale")).toHaveLength(0)
            expect(callsOf("translate")).toHaveLength(0)
            expect(callsOf("opacity")[0]!.opts.duration).toBe(150)
        })

        it("a later grow or shrink starts from the laid-out box again (scale, origin and radius are undone)", () => {
            let el = makeEl(laidOut)
            el.style.borderRadius = "20px"
            el.style.transformOrigin = "50% 50%"
            shrinkToRect(el, { to: from, mode: "scale", radiusFrom: 20, radiusTo: 8, level: () => "high" })
            expect(el.style.scale).not.toBe("")
            expect(el.style.transformOrigin).toBe("0px 0px")
            growFromRect(el, { from, radiusFrom: 8, radiusTo: 20, level: () => "high" })
            expect(el.style.scale).toBe("")
            expect(el.style.borderRadius).toBe("20px")
            expect(el.style.transformOrigin).toBe("50% 50%")
        })

        it("default mode is still clip", () => {
            let el = makeEl(laidOut)
            shrinkToRect(el, { to: from, level: () => "high" })
            expect(callsOf("scale")).toHaveLength(0)
            expect(callsOf("clipPath")).toHaveLength(1)
        })
    })
})
