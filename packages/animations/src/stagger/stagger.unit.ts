// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { createFakeAnimate } from "../_test/fake-animate"
import { playStagger, staggerDelays } from "./stagger"

const ENTER: Keyframe[] = [
    { opacity: "0", transform: "translateY(6px)" },
    { opacity: "1", transform: "translateY(0px)" },
]

let animate = createFakeAnimate()
let originalAnimate: typeof HTMLElement.prototype.animate
let nodes: HTMLElement[] = []

function makeEl(hidden: boolean): HTMLElement {
    let el = document.createElement("div")
    Object.defineProperty(el, "offsetParent", {
        configurable: true,
        get: () => (hidden ? null : document.body),
    })
    document.body.append(el)
    nodes.push(el)
    return el
}

function stubAnimate(): void {
    HTMLElement.prototype.animate = animate as unknown as typeof HTMLElement.prototype.animate
}

describe("staggerDelays", () => {
    it("staggerDelays caps at max and shares the last delay", () => {
        expect(staggerDelays(8, { stepMs: 28, max: 6, startMs: 150 })).toEqual([150, 178, 206, 234, 262, 290, 318, 318])
    })

    it("defaults stepMs 28, max 6, startMs 0", () => {
        expect(staggerDelays(8)).toEqual([0, 28, 56, 84, 112, 140, 168, 168])
    })
})

describe("playStagger", () => {
    beforeEach(() => {
        animate = createFakeAnimate()
        originalAnimate = HTMLElement.prototype.animate
        stubAnimate()
        nodes = []
    })

    afterEach(() => {
        for (let el of nodes) el.remove()
        HTMLElement.prototype.animate = originalAnimate
        vi.restoreAllMocks()
    })

    it("playStagger skips hidden elements without consuming a step", () => {
        let a = makeEl(false)
        let hidden = makeEl(true)
        let b = makeEl(false)
        playStagger([a, hidden, b], ENTER, { durationMs: 200 })
        expect(animate).toHaveBeenCalledTimes(2)
        expect(animate.mock.calls[0]![0]).toEqual(ENTER)
        expect(animate.mock.calls[0]![1]!.delay).toBe(0)
        expect(animate.mock.calls[0]![1]!.duration).toBe(200)
        expect(animate.mock.calls[1]![0]).toEqual(ENTER)
        expect(animate.mock.calls[1]![1]!.delay).toBe(28)
        expect(animate.mock.calls[1]![1]!.duration).toBe(200)
    })

    it("med plays one shared opacity fade with delay 0", () => {
        let a = makeEl(false)
        let b = makeEl(false)
        playStagger([a, b], ENTER, { durationMs: 200, level: () => "med" })
        expect(animate).toHaveBeenCalledTimes(2)
        for (let call of animate.mock.calls) {
            expect(call[0]).toEqual([{ opacity: "0" }, { opacity: "1" }])
            expect(call[1]!.duration).toBe(200)
            expect(call[1]!.delay).toBe(0)
        }
    })

    it("low writes the last keyframe and does not animate", async () => {
        let el = makeEl(false)
        let hidden = makeEl(true)
        hidden.style.opacity = "0.5"
        let playback = playStagger([el, hidden], ENTER, { durationMs: 200, level: () => "low" })
        expect(animate).not.toHaveBeenCalled()
        expect(el.style.opacity).toBe("1")
        expect(el.style.transform).toBe("translateY(0px)")
        expect(hidden.style.opacity).toBe("0.5")
        expect(await playback.done).toBe(true)
    })

    it("cancel cancels every item", async () => {
        let cancelA = vi.fn()
        let cancelB = vi.fn()
        let n = 0
        animate = createFakeAnimate(() => {
            n++
            return {
                finished: new Promise<void>(() => undefined),
                cancel: n === 1 ? cancelA : cancelB,
            }
        })
        stubAnimate()
        let a = makeEl(false)
        let b = makeEl(false)
        let playback = playStagger([a, b], ENTER, { durationMs: 200 })
        playback.cancel()
        expect(cancelA).toHaveBeenCalled()
        expect(cancelB).toHaveBeenCalled()
        expect(await playback.done).toBe(false)
    })

    it("done resolves when the last item settles", async () => {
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
        let a = makeEl(false)
        let b = makeEl(false)
        let playback = playStagger([a, b], ENTER, { durationMs: 200 })
        let settled: boolean | undefined
        void playback.done.then((ran) => {
            settled = ran
        })
        finish[0]!()
        await Promise.resolve()
        expect(settled).toBeUndefined()
        finish[1]!()
        expect(await playback.done).toBe(true)
        expect(settled).toBe(true)
    })

    it("default fill is both and finished animations are not cancelled", async () => {
        let cancels: Array<ReturnType<typeof vi.fn>> = []
        animate = createFakeAnimate(() => {
            let cancel = vi.fn()
            cancels.push(cancel)
            return { finished: Promise.resolve(), cancel }
        })
        stubAnimate()
        let playback = playStagger([makeEl(false), makeEl(false)], ENTER, { durationMs: 200 })
        expect(await playback.done).toBe(true)
        for (let call of animate.mock.calls) expect(call[1]!.fill).toBe("both")
        for (let cancel of cancels) expect(cancel).not.toHaveBeenCalled()
    })

    it("cleanup: fill is backwards and every animation is cancelled after the last one finishes", async () => {
        let cancels: Array<ReturnType<typeof vi.fn>> = []
        let finish: Array<() => void> = []
        animate = createFakeAnimate(() => {
            let cancel = vi.fn()
            cancels.push(cancel)
            let done!: () => void
            let finished = new Promise<void>((resolve) => {
                done = resolve
            })
            finish.push(done)
            return { finished, cancel }
        })
        stubAnimate()
        let playback = playStagger([makeEl(false), makeEl(false)], ENTER, { durationMs: 200, cleanup: true })
        for (let call of animate.mock.calls) expect(call[1]!.fill).toBe("backwards")
        finish[0]!()
        await Promise.resolve()
        await Promise.resolve()
        expect(cancels[0]).not.toHaveBeenCalled()
        finish[1]!()
        expect(await playback.done).toBe(true)
        for (let cancel of cancels) expect(cancel).toHaveBeenCalledTimes(1)
    })

    it("cleanup at med also uses backwards fill and cancels after finishing", async () => {
        let cancels: Array<ReturnType<typeof vi.fn>> = []
        animate = createFakeAnimate(() => {
            let cancel = vi.fn()
            cancels.push(cancel)
            return { finished: Promise.resolve(), cancel }
        })
        stubAnimate()
        let playback = playStagger([makeEl(false)], ENTER, { durationMs: 200, cleanup: true, level: () => "med" })
        expect(animate.mock.calls[0]![1]!.fill).toBe("backwards")
        expect(await playback.done).toBe(true)
        expect(cancels[0]).toHaveBeenCalledTimes(1)
    })

    it("cleanup at low writes the last frame and has nothing to cancel", async () => {
        let el = makeEl(false)
        let playback = playStagger([el], ENTER, { durationMs: 200, cleanup: true, level: () => "low" })
        expect(animate).not.toHaveBeenCalled()
        expect(el.style.opacity).toBe("1")
        expect(await playback.done).toBe(true)
    })
})
