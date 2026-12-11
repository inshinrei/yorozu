// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { createFakeAnimate } from "../_test/fake-animate"
import { createHeavyAnimationLock } from "../core/heavy-lock"
import {
    SPRING_SMOOTH,
    clampLinearOvershoot,
    normalizeLinearEnd,
    springEasing,
    type SpringEasing,
} from "../spring/spring"
import { createAnchoredExpand, type AnchoredAlign, type AnchoredExpand } from "./expand"

let computed: Record<string, string>
let animate = createFakeAnimate()
let originalAnimate: typeof HTMLElement.prototype.animate
let nodes: HTMLElement[] = []
let expand: AnchoredExpand | null = null
let targetWidth = 280

function makeEl(): HTMLElement {
    let el = document.createElement("div")
    document.body.append(el)
    nodes.push(el)
    return el
}

function stubAnimate(): void {
    HTMLElement.prototype.animate = animate as unknown as typeof HTMLElement.prototype.animate
}

function framesStarting(prop: string, from: string): Keyframe[] | undefined {
    for (let call of animate.mock.calls) {
        let start = call[0]![0] as Record<string, string>
        if (start[prop] === from) return call[0] as Keyframe[]
    }
    return undefined
}

function lastFrames(prop: string): { frames: Keyframe[]; opts: KeyframeAnimationOptions } | undefined {
    for (let i = animate.mock.calls.length - 1; i >= 0; i--) {
        let call = animate.mock.calls[i]!
        let start = call[0]![0] as Record<string, string>
        if (prop in start) {
            return { frames: call[0] as Keyframe[], opts: call[1]! }
        }
    }
    return undefined
}

function opacityOpts(): KeyframeAnimationOptions[] {
    let opts: KeyframeAnimationOptions[] = []
    for (let call of animate.mock.calls) {
        let start = call[0]![0] as Record<string, string>
        if ("opacity" in start) opts.push(call[1]!)
    }
    return opts
}

function transformCalls(): number {
    let n = 0
    for (let call of animate.mock.calls) {
        let start = call[0]![0] as Record<string, string>
        if ("transform" in start) n += 1
    }
    return n
}

function keepTransformOrigin(el: HTMLElement): void {
    // jsdom drops a calc() length beside a bare length on transform-origin.
    let style = el.style
    let desc = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(style), "transformOrigin")
    let read = desc?.get
    let write = desc?.set
    if (!read || !write) throw new Error("transformOrigin is not writable")
    let value = String(read.call(style))
    Object.defineProperty(style, "transformOrigin", {
        configurable: true,
        enumerable: true,
        get: (): string => value,
        set: (next: string): void => {
            value = next
            write.call(style, next)
        },
    })
}

function linearValues(easing: string): number[] {
    let body = easing.slice(easing.indexOf("(") + 1, easing.lastIndexOf(")"))
    return body.split(",").map((part) => Number(part.trim().split(/\s+/)[0]))
}

function played(el: HTMLElement, prop: string): KeyframeAnimationOptions | undefined {
    for (let i = 0; i < animate.mock.calls.length; i++) {
        if (animate.mock.contexts[i] !== el) continue
        let frames = animate.mock.calls[i]![0] as Keyframe[]
        let start = frames[0] as Record<string, string>
        if (!(prop in start)) continue
        return animate.mock.calls[i]![1]
    }
    return undefined
}

function widthTweens(): { frames: Keyframe[]; opts: KeyframeAnimationOptions }[] {
    let out: { frames: Keyframe[]; opts: KeyframeAnimationOptions }[] = []
    for (let call of animate.mock.calls) {
        let start = call[0]![0] as Record<string, string>
        if ("width" in start) {
            out.push({ frames: call[0] as Keyframe[], opts: call[1]! })
        }
    }
    return out
}

function mount(opts?: {
    level?: () => "low" | "med" | "high"
    lock?: ReturnType<typeof createHeavyAnimationLock>
    align?: AnchoredAlign
    restWidth?: number | (() => number)
    origin?: string
    content?: () => HTMLElement[]
    overshoot?: boolean
    springs?: { open?: SpringEasing; panel?: SpringEasing; close?: SpringEasing }
    panelReveal?: "clip" | "width"
    resetOnClose?: boolean
    onSettle?: (phase: "open" | "closed") => void
    timing?: { open?: { shapeMs?: number }; reducedMs?: number }
}): {
    shell: HTMLElement
    panel: HTMLElement
    backdrop: HTMLElement
    expand: AnchoredExpand
} {
    let shell = makeEl()
    let panel = makeEl()
    let backdrop = makeEl()
    Object.defineProperty(panel, "offsetHeight", { configurable: true, get: () => 200 })
    expand = createAnchoredExpand({
        shell,
        panel,
        backdrop,
        getTargetWidth: () => targetWidth,
        level: opts?.level,
        lock: opts?.lock,
        align: opts?.align,
        restWidth: opts?.restWidth,
        origin: opts?.origin,
        content: opts?.content,
        overshoot: opts?.overshoot,
        springs: opts?.springs,
        panelReveal: opts?.panelReveal,
        resetOnClose: opts?.resetOnClose,
        onSettle: opts?.onSettle,
        timing: opts?.timing,
    })
    return { shell, panel, backdrop, expand }
}

describe("createAnchoredExpand", () => {
    beforeEach(() => {
        computed = { opacity: "", width: "", transform: "", clipPath: "" }
        animate = createFakeAnimate()
        originalAnimate = HTMLElement.prototype.animate
        stubAnimate()
        vi.spyOn(globalThis, "getComputedStyle").mockImplementation(() => computed as unknown as CSSStyleDeclaration)
        nodes = []
        expand = null
        targetWidth = 280
    })

    afterEach(() => {
        expand?.destroy()
        expand = null
        for (let el of nodes) el.remove()
        HTMLElement.prototype.animate = originalAnimate
        vi.restoreAllMocks()
        vi.unstubAllGlobals()
    })

    it("fresh open animates width from restPx with the configured delay", async () => {
        let { expand } = mount()
        let playback = expand.open()
        expect(expand.phase).toBe("opening")
        expect(framesStarting("width", "40px")).toEqual([{ width: "40px" }, { width: "280px" }])
        expect(framesStarting("transform", "scale(0.85)")).toEqual([
            { transform: "scale(0.85)" },
            { transform: "scale(1)" },
        ])
        expect(lastFrames("width")!.opts.delay).toBe(0)
        expect(lastFrames("clipPath")!.opts.delay).toBe(50)
        expect(await playback.done).toBe(true)
        expect(expand.phase).toBe("open")
    })

    it("close during opening starts from the computed width, not restPx", () => {
        let { expand } = mount()
        expand.open()
        computed.width = "120px"
        animate.mockClear()
        expand.close()
        let width = lastFrames("width")
        expect(width!.frames).toEqual([{ width: "120px" }, { width: "40px" }])
        expect(width!.opts.delay).toBe(0)
    })

    it("med snaps geometry and crossfades opacity 150ms linear", () => {
        let { shell, panel, expand } = mount({ level: () => "med" })
        expand.open()
        expect(shell.style.width).toBe("280px")
        expect(panel.style.width).toBe("280px")
        expect(transformCalls()).toBe(0)
        expect(lastFrames("width")).toBeUndefined()
        let opacities = opacityOpts()
        expect(opacities.length).toBeGreaterThan(0)
        for (let opts of opacities) {
            expect(opts.duration).toBe(150)
            expect(opts.easing).toBe("linear")
        }
    })

    it("low settles open in the same call", async () => {
        let { panel, expand } = mount({ level: () => "low" })
        let p = expand.open()
        expect(expand.phase).toBe("open")
        expect(panel.style.width).toBe("280px")
        expect(await p.done).toBe(true)
        expect(animate).not.toHaveBeenCalled()
    })

    it("panelReveal width drives panel width to the target with the shell shape tween", () => {
        let { panel, expand } = mount({ panelReveal: "width" })
        expand.open()
        expect(panel.style.width).toBe("280px")
        let widths = widthTweens()
        expect(widths).toHaveLength(2)
        for (let width of widths) {
            expect(width.frames).toEqual([{ width: "40px" }, { width: "280px" }])
            expect(width.opts.duration).toBe(360)
            expect(width.opts.delay ?? 0).toBe(0)
        }
        expect(widths[0]!.opts.easing).toBe(widths[1]!.opts.easing)
    })

    it("close does not shrink panel width to restPx", async () => {
        let { panel, expand } = mount({ level: () => "low" })
        expand.open()
        expect(panel.style.width).toBe("280px")
        expand.close()
        expect(panel.style.width).toBe("280px")
        expect(widthTweens()).toHaveLength(0)
    })

    it("stale open completion does not set phase open after a reverse", async () => {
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
        let { expand } = mount()
        let first = expand.open()
        expand.close()
        for (let done of finish) done()
        await Promise.resolve()
        expect(expand.phase).not.toBe("open")
        expect(await first.done).toBe(false)
    })

    it("cancel during open does not settle phase open", async () => {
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
        let { panel, expand } = mount()
        let playback = expand.open()
        expect(expand.phase).toBe("opening")
        playback.cancel()
        for (let done of finish) done()
        await Promise.resolve()
        await Promise.resolve()
        expect(expand.phase).not.toBe("open")
        expect(await playback.done).toBe(false)
        expect(panel.style.clipPath).not.toBe("none")
    })

    it("retarget while open tweens width with SPRING_SMOOTH", async () => {
        let { expand } = mount()
        expect(await expand.open().done).toBe(true)
        computed.width = "280px"
        targetWidth = 400
        animate.mockClear()
        expand.retarget()
        let width = lastFrames("width")
        expect(width!.frames).toEqual([{ width: "280px" }, { width: "400px" }])
        expect(width!.opts.easing).toBe(SPRING_SMOOTH.easing)
        expect(width!.opts.duration).toBe(SPRING_SMOOTH.durationMs)
    })

    it("destroy clears inline width transform opacity clip-path", async () => {
        let { shell, panel, backdrop, expand } = mount()
        expect(await expand.open().done).toBe(true)
        expect(shell.style.width).not.toBe("")
        expand.destroy()
        expect(shell.style.width).toBe("")
        expect(shell.style.transform).toBe("")
        expect(shell.style.opacity).toBe("")
        expect(panel.style.clipPath).toBe("")
        expect(panel.style.transform).toBe("")
        expect(panel.style.opacity).toBe("")
        expect(backdrop.style.opacity).toBe("")
    })

    it("high open acquires the heavy lock; duration 0 does not", () => {
        let lock = createHeavyAnimationLock({ timeoutMs: 0 })
        let high = mount({ lock })
        high.expand.open()
        expect(lock.isHeld()).toBe(true)
        high.expand.destroy()
        expect(lock.isHeld()).toBe(false)

        let lowLock = createHeavyAnimationLock({ timeoutMs: 0 })
        let low = mount({ level: () => "low", lock: lowLock })
        low.expand.open()
        expect(lowLock.isHeld()).toBe(false)
    })

    it("open settle writes panel clip-path none", async () => {
        let { panel, expand } = mount()
        expect(await expand.open().done).toBe(true)
        expect(panel.style.clipPath).toBe("none")
    })

    it("restWidth 50 opens width from 50px and closes back to 50px", () => {
        let { expand } = mount({ restWidth: 50, panelReveal: "width" })
        expand.open()
        let widths = widthTweens()
        expect(widths).toHaveLength(2)
        for (let width of widths) {
            expect(width.frames).toEqual([{ width: "50px" }, { width: "280px" }])
        }
        computed.width = "280px"
        animate.mockClear()
        expand.close()
        expect(lastFrames("width")!.frames).toEqual([{ width: "280px" }, { width: "50px" }])
    })

    it("reads a restWidth function again on the next fresh open", async () => {
        let width = 50
        let { expand } = mount({ restWidth: () => width, panelReveal: "width" })
        let first = expand.open()
        expect(widthTweens()[0]!.frames).toEqual([{ width: "50px" }, { width: "280px" }])
        expect(await first.done).toBe(true)
        expect(await expand.close().done).toBe(true)
        width = 64
        animate.mockClear()
        expand.open()
        expect(widthTweens()[0]!.frames).toEqual([{ width: "64px" }, { width: "280px" }])
        expect(widthTweens()[1]!.frames).toEqual([{ width: "64px" }, { width: "280px" }])
    })

    it("align end clips the fresh tile from the left and shifts content by translateX(10px)", () => {
        let label = makeEl()
        let { expand } = mount({ align: "end", content: () => [label] })
        expand.open()
        expect(framesStarting("clipPath", "inset(0px 0px 160px 240px round 20px)")).toEqual([
            { clipPath: "inset(0px 0px 160px 240px round 20px)" },
            { clipPath: "inset(0px 0px 0px 0px round 18px)" },
        ])
        expect(framesStarting("transform", "translateX(10px)")).toEqual([
            { transform: "translateX(10px)" },
            { transform: "translateX(0px)" },
        ])
        expect(framesStarting("transform", "translateY(-10px)")).toEqual([
            { transform: "translateY(-10px)" },
            { transform: "translateY(0px)" },
        ])
    })

    it("omitted origin with align end uses the rest width in transformOrigin", () => {
        let width = 50
        let { shell, expand } = mount({ align: "end", restWidth: () => width })
        keepTransformOrigin(shell)
        expand.open()
        expect(shell.style.transformOrigin).toBe("calc(100% - 25px) 20px")
        width = 64
        expand.close()
        expect(shell.style.transformOrigin).toBe("calc(100% - 32px) 20px")
    })

    it("omitted origin with align start centres on the rest width", () => {
        let { shell, expand } = mount({ restWidth: 50 })
        keepTransformOrigin(shell)
        expand.open()
        expect(shell.style.transformOrigin).toBe("25px 20px")
    })

    it("an explicit origin string stays after open", () => {
        let { shell, expand } = mount({ align: "end", restWidth: 50, origin: "10px 12px" })
        expand.open()
        expect(shell.style.transformOrigin).toBe("10px 12px")
    })

    it("a non-finite restWidth function result uses restPx", () => {
        let { expand } = mount({ restWidth: () => Number.NaN })
        expand.open()
        expect(framesStarting("width", "40px")).toEqual([{ width: "40px" }, { width: "280px" }])
    })

    it("low close writes the rest width on an end-aligned tile", () => {
        let { shell, panel, expand } = mount({ level: () => "low", align: "end", restWidth: 50 })
        expand.open()
        expand.close()
        expect(shell.style.width).toBe("50px")
        expect(panel.style.clipPath).toBe("inset(0px 0px 160px 230px round 20px)")
    })

    it("default overshoot plays the unclamped open and close springs", () => {
        let openSpring = springEasing({ response: 0.4189, dampingFraction: 0.8 }, { durationMs: 360 })
        let panelSpring = springEasing({ response: 0.4488, dampingFraction: 0.84 }, { durationMs: 380 })
        let closeSpring = springEasing({ response: 0.2327, dampingFraction: 1 }, { durationMs: 240 })
        expect(linearValues(openSpring.easing).some((value) => value > 1)).toBe(true)

        let playRaw = (target: ReturnType<typeof mount>): void => {
            target.expand.open()
            expect(played(target.shell, "width")!.easing).toBe(openSpring.easing)
            expect(played(target.shell, "transform")!.easing).toBe(openSpring.easing)
            expect(played(target.panel, "width")!.easing).toBe(openSpring.easing)
            animate.mockClear()
            target.expand.close()
            expect(played(target.shell, "width")!.easing).toBe(closeSpring.easing)
        }

        let omitted = mount({ panelReveal: "width" })
        playRaw(omitted)
        expect(omitted.expand.easing.open).toBe(openSpring.easing)
        expect(omitted.expand.easing.openPanel).toBe(panelSpring.easing)
        expect(omitted.expand.easing.close).toBe(closeSpring.easing)
        expect(omitted.expand.easing.openNoOvershoot).toBe(clampLinearOvershoot(openSpring.easing))
        expect(omitted.expand.easing.openPanelNoOvershoot).toBe(clampLinearOvershoot(panelSpring.easing))
        expect(omitted.expand.easing.closeNoSnap).toBe(normalizeLinearEnd(closeSpring.easing))
        expect(omitted.expand.easing.fadeIn).toBe("cubic-bezier(0.2, 0, 0, 1)")
        expect(omitted.expand.easing.fadeOut).toBe("cubic-bezier(0.4, 0, 1, 1)")
        expect(linearValues(omitted.expand.easing.openNoOvershoot).every((value) => value <= 1)).toBe(true)

        omitted.expand.destroy()
        animate.mockClear()
        playRaw(mount({ overshoot: true, panelReveal: "width" }))
    })

    it("overshoot false clamps open shell width and panel clip", () => {
        let { shell, panel, expand } = mount({ overshoot: false, panelReveal: "width" })
        expand.open()
        let width = played(shell, "width")
        expect(width!.easing).toBe(expand.easing.openNoOvershoot)
        expect(linearValues(expand.easing.openNoOvershoot).some((value) => value > 1)).toBe(false)
        expect(width!.duration).toBe(360)
        expect(played(shell, "transform")!.easing).toBe(expand.easing.openNoOvershoot)
        expect(played(panel, "width")!.easing).toBe(expand.easing.openNoOvershoot)
        expect(played(panel, "clipPath")!.easing).toBe(expand.easing.openPanelNoOvershoot)
        expect(played(panel, "clipPath")!.duration).toBe(380)
        expect(played(panel, "transform")!.easing).toBe(expand.easing.openPanel)
    })

    it("overshoot false close normalizes shell width and leaves panel translateY raw", () => {
        let { shell, panel, expand } = mount({ overshoot: false })
        expand.open()
        animate.mockClear()
        expand.close()
        let width = played(shell, "width")
        expect(width!.easing).toBe(expand.easing.closeNoSnap)
        expect(linearValues(expand.easing.closeNoSnap).at(-2)).toBe(1)
        expect(width!.duration).toBe(240)
        expect(played(shell, "transform")!.easing).toBe(expand.easing.closeNoSnap)
        expect(played(panel, "clipPath")!.easing).toBe(expand.easing.closeNoSnap)
        expect(played(panel, "transform")!.easing).toBe(expand.easing.close)
    })

    it("overshoot false clamps a custom open spring", () => {
        let custom = springEasing({ response: 0.4189, dampingFraction: 0.8 }, { durationMs: 360, samples: 12 })
        let fallback = springEasing({ response: 0.4189, dampingFraction: 0.8 }, { durationMs: 360 })
        expect(linearValues(custom.easing).some((value) => value > 1)).toBe(true)
        let { shell, expand } = mount({ overshoot: false, springs: { open: custom } })
        expand.open()
        let width = played(shell, "width")
        expect(width!.easing).toBe(clampLinearOvershoot(custom.easing))
        expect(width!.easing).toBe(expand.easing.openNoOvershoot)
        expect(width!.easing).not.toBe(custom.easing)
        expect(width!.easing).not.toBe(fallback.easing)
        expect(width!.easing).not.toBe(clampLinearOvershoot(fallback.easing))
    })

    describe("1.2.3 gap fixes", () => {
        it("default panelReveal clip writes the target width at once and tweens only the shell width", () => {
            let { panel, expand } = mount({ align: "end", restWidth: 56 })
            expand.open()
            expect(panel.style.width).toBe("280px")
            let widths = widthTweens()
            expect(widths).toHaveLength(1)
            expect(widths[0]!.frames).toEqual([{ width: "56px" }, { width: "280px" }])
        })

        it("clip reveal: the fresh tile inset fits inside the box it is applied to (panel visible from frame 0)", () => {
            let { panel, expand } = mount({ align: "end", restWidth: 56 })
            expand.open()
            let frames = framesStarting("clipPath", "inset(0px 0px 160px 224px round 20px)")
            expect(frames).toBeDefined()
            let left = 224
            expect(parseFloat(panel.style.width) - left).toBe(56)
        })

        it("panelReveal width computes the tile for the rest width (no horizontal inset)", () => {
            let { expand } = mount({ align: "end", restWidth: 56, panelReveal: "width" })
            expand.open()
            expect(framesStarting("clipPath", "inset(0px 0px 160px 0px round 20px)")).toEqual([
                { clipPath: "inset(0px 0px 160px 0px round 20px)" },
                { clipPath: "inset(0px 0px 0px 0px round 18px)" },
            ])
        })

        it("start-aligned clip reveal insets from the right by target - rest", () => {
            let { expand } = mount()
            expand.open()
            expect(framesStarting("clipPath", "inset(0px 240px 160px 0px round 20px)")).toBeDefined()
        })

        it("exposes the merged timing, frozen", () => {
            let { expand } = mount({ timing: { open: { shapeMs: 400 }, reducedMs: 120 } })
            expect(expand.timing.open.shapeMs).toBe(400)
            expect(expand.timing.open.panelMs).toBe(380)
            expect(expand.timing.close.shapeMs).toBe(240)
            expect(expand.timing.reducedMs).toBe(120)
            expect(Object.isFrozen(expand.timing)).toBe(true)
            expect(Object.isFrozen(expand.timing.open)).toBe(true)
        })

        it("resetOnClose clears the inline poses once a close settles", async () => {
            let row = makeEl()
            let { shell, panel, backdrop, expand } = mount({
                level: () => "low",
                resetOnClose: true,
                content: () => [row],
            })
            await expand.open().done
            expect(shell.style.width).toBe("280px")
            await expand.close().done
            for (let el of [shell, panel, backdrop, row]) {
                expect(el.style.width).toBe("")
                expect(el.style.transform).toBe("")
                expect(el.style.opacity).toBe("")
                expect(el.style.clipPath).toBe("")
            }
            expect(expand.phase).toBe("closed")
        })

        it("without resetOnClose the end poses stay (1.2.2 behaviour)", async () => {
            let { shell, expand } = mount({ level: () => "low" })
            await expand.open().done
            await expand.close().done
            expect(shell.style.width).toBe("40px")
            expect(shell.style.opacity).toBe("0")
        })

        it("onSettle fires once per settled phase, after the reset, and not for a superseded run", async () => {
            let seen: string[] = []
            let shellRef: HTMLElement | null = null
            let { shell, expand } = mount({
                level: () => "low",
                resetOnClose: true,
                onSettle: (p) => seen.push(`${p}:${shellRef?.style.width ?? "?"}`),
            })
            shellRef = shell
            await expand.open().done
            await expand.close().done
            expect(seen).toEqual(["open:280px", "closed:"])
        })

        it("a throwing onSettle still settles the phase (low: the throw surfaces from open() and close())", () => {
            let { expand } = mount({
                level: () => "low",
                onSettle: () => {
                    throw new Error("host")
                },
            })
            expect(() => expand.open()).toThrow("host")
            expect(expand.phase).toBe("open")
            expect(() => expand.close()).toThrow("host")
            expect(expand.phase).toBe("closed")
        })

        it("onSettle is not called when an open is reversed before it settles", async () => {
            let seen: string[] = []
            let { expand } = mount({ onSettle: (p) => seen.push(p) })
            let first = expand.open()
            expand.close()
            expect(await first.done).toBe(false)
            expect(seen).not.toContain("open")
        })
    })
})
