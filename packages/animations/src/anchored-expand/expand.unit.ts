// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { createFakeAnimate } from "../_test/fake-animate"
import { createHeavyAnimationLock } from "../core/heavy-lock"
import { SPRING_SMOOTH } from "../spring/spring"
import { createAnchoredExpand, type AnchoredExpand } from "./expand"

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

function mount(opts?: { level?: () => "low" | "med" | "high"; lock?: ReturnType<typeof createHeavyAnimationLock> }): {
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

    it("high open drives panel width to the target with the shell shape tween", () => {
        let { panel, expand } = mount()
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
})
