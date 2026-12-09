import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { createFakeAnimate } from "../_test/fake-animate"
import { setLevelSource } from "../core/level"
import { DIGIT_FLIP_MS } from "./slots"
import { playDigitFlip, playPresencePop, PRESENCE_POP_MS, PRESENCE_POP_REDUCED_MS } from "./play"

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

let animate = createFakeAnimate()

describe("playDigitFlip", () => {
    beforeEach(() => {
        animate = createFakeAnimate()
    })

    afterEach(() => {
        vi.unstubAllGlobals()
    })

    it("rotates X from 90deg to 0 over 200ms", async () => {
        expect(DIGIT_FLIP_MS).toBe(200)
        let el = createFakeEl()
        let playback = playDigitFlip(el as unknown as HTMLElement)
        expect(animate).toHaveBeenCalledOnce()
        let frames = animate.mock.calls[0]![0]
        let opts = animate.mock.calls[0]![1]!
        expect(frames).toEqual([{ transform: "rotateX(90deg)" }, { transform: "rotateX(0deg)" }])
        expect(opts.duration).toBe(200)
        expect(await playback.done).toBe(true)
    })

    it("resolves false when cancelled mid-run", async () => {
        let cancel = vi.fn()
        animate = createFakeAnimate(() => ({
            finished: new Promise<void>(() => undefined),
            cancel,
        }))
        let el = createFakeEl()
        let playback = playDigitFlip(el as unknown as HTMLElement)
        playback.cancel()
        expect(cancel).toHaveBeenCalled()
        expect(await playback.done).toBe(false)
    })
})

describe("playPresencePop", () => {
    beforeEach(() => {
        animate = createFakeAnimate()
    })

    afterEach(() => {
        setLevelSource(null)
    })

    it("scales 0.6 → 1 with opacity over 200ms", async () => {
        expect(PRESENCE_POP_MS).toBe(200)
        let el = createFakeEl()
        let playback = playPresencePop(el as unknown as HTMLElement)
        let frames = animate.mock.calls[0]![0]
        let opts = animate.mock.calls[0]![1]!
        expect(frames).toEqual([
            { transform: "scale(0.6)", opacity: "0" },
            { transform: "scale(1)", opacity: "1" },
        ])
        expect(opts.duration).toBe(200)
        expect(opts.fill).toBe("forwards")
        expect(await playback.done).toBe(true)
    })

    it("direction out reverses scale and opacity frames", async () => {
        let el = createFakeEl()
        playPresencePop(el as unknown as HTMLElement, { direction: "out" })
        let frames = animate.mock.calls[0]![0]
        expect(frames).toEqual([
            { transform: "scale(1)", opacity: "1" },
            { transform: "scale(0.6)", opacity: "0" },
        ])
    })

    it("fades opacity only at med and lets durationMs replace 150", async () => {
        expect(PRESENCE_POP_REDUCED_MS).toBe(150)
        let el = createFakeEl()
        playPresencePop(el as unknown as HTMLElement, {
            level: () => "med",
            durationMs: 40,
            easing: "ease-in",
        })
        let frames = animate.mock.calls[0]![0]
        let opts = animate.mock.calls[0]![1]!
        expect(frames).toEqual([{ opacity: "0" }, { opacity: "1" }])
        expect(opts.duration).toBe(40)
        expect(opts.easing).toBe("linear")
    })

    it("fades when the level source is med and level is omitted", () => {
        setLevelSource(() => "med")
        let el = createFakeEl()
        playPresencePop(el as unknown as HTMLElement, { easing: "ease-in" })
        let frames = animate.mock.calls[0]![0]
        let opts = animate.mock.calls[0]![1]!
        expect(frames).toEqual([{ opacity: "0" }, { opacity: "1" }])
        expect(opts.duration).toBe(PRESENCE_POP_REDUCED_MS)
        expect(opts.easing).toBe("linear")
    })

    it("reverses opacity on the way out at med", () => {
        let el = createFakeEl()
        playPresencePop(el as unknown as HTMLElement, { level: () => "med", direction: "out" })
        expect(animate.mock.calls[0]![0]).toEqual([{ opacity: "1" }, { opacity: "0" }])
    })

    it("uses the high frames at duration 0 when level is low", () => {
        let el = createFakeEl()
        playPresencePop(el as unknown as HTMLElement, { level: () => "low", durationMs: 80, easing: "linear" })
        let frames = animate.mock.calls[0]![0]
        let opts = animate.mock.calls[0]![1]!
        expect(frames).toEqual([
            { transform: "scale(0.6)", opacity: "0" },
            { transform: "scale(1)", opacity: "1" },
        ])
        expect(opts.duration).toBe(0)
        expect(opts.fill).toBe("forwards")
    })

    it("resolves false when cancelled on the high path", async () => {
        let cancel = vi.fn()
        animate = createFakeAnimate(() => ({
            finished: new Promise<void>(() => undefined),
            cancel,
        }))
        let el = createFakeEl()
        let playback = playPresencePop(el as unknown as HTMLElement)
        playback.cancel()
        expect(cancel).toHaveBeenCalled()
        expect(await playback.done).toBe(false)
    })
})
