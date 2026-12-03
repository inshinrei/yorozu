// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { createFakeAnimate } from "../_test/fake-animate"
import type { AnimationLevel } from "../core/level"
import {
    createLoadingReveal,
    LOADING_REVEAL_DELAY_MS,
    LOADING_REVEAL_EASING,
    LOADING_REVEAL_FADE_IN_MS,
    LOADING_REVEAL_MIN_VISIBLE_MS,
    LOADING_REVEAL_MS,
    LOADING_REVEAL_REDUCED_MS,
    type LoadingReveal,
    type LoadingRevealState,
} from "./loading-reveal"

type Frame = Record<string, string>

let animate = createFakeAnimate()
let originalAnimate: typeof HTMLElement.prototype.animate
let host: HTMLElement
let content: HTMLElement
let mounted: HTMLElement[]
let states: LoadingRevealState[]
let level: AnimationLevel

function make(extra?: Partial<Parameters<typeof createLoadingReveal>[0]>): LoadingReveal {
    return createLoadingReveal({
        content,
        mountPlaceholder: () => {
            let el = document.createElement("div")
            host.prepend(el)
            mounted.push(el)
            return el
        },
        level: () => level,
        onState: (s) => states.push(s),
        ...extra,
    })
}

function callsFor(el: HTMLElement): { frames: Frame[]; opts: KeyframeAnimationOptions }[] {
    return animate.mock.calls
        .map((call, i) => ({
            frames: call[0] as Frame[],
            opts: call[1] as KeyframeAnimationOptions,
            el: animate.mock.contexts[i],
        }))
        .filter((c) => c.el === el)
}

async function flush(): Promise<void> {
    for (let i = 0; i < 6; i++) await Promise.resolve()
}

describe("createLoadingReveal", () => {
    beforeEach(() => {
        vi.useFakeTimers()
        animate = createFakeAnimate()
        originalAnimate = HTMLElement.prototype.animate
        HTMLElement.prototype.animate = animate as unknown as typeof HTMLElement.prototype.animate
        vi.spyOn(globalThis, "getComputedStyle").mockImplementation(
            () => ({ opacity: "" }) as unknown as CSSStyleDeclaration,
        )
        host = document.createElement("div")
        content = document.createElement("div")
        host.append(content)
        document.body.append(host)
        mounted = []
        states = []
        level = "high"
    })

    afterEach(() => {
        host.remove()
        HTMLElement.prototype.animate = originalAnimate
        vi.restoreAllMocks()
        vi.useRealTimers()
    })

    it("exposes the defaults", () => {
        expect(LOADING_REVEAL_DELAY_MS).toBe(200)
        expect(LOADING_REVEAL_FADE_IN_MS).toBe(120)
        expect(LOADING_REVEAL_MIN_VISIBLE_MS).toBe(400)
        expect(LOADING_REVEAL_MS).toBe(200)
        expect(LOADING_REVEAL_REDUCED_MS).toBe(150)
    })

    it("never mounts a placeholder when the content is ready before the delay", async () => {
        let reveal = make()
        let render = vi.fn()
        reveal.start()
        expect(reveal.state).toBe("waiting")
        vi.advanceTimersByTime(LOADING_REVEAL_DELAY_MS - 1)
        let playback = reveal.resolve(render)
        expect(render).toHaveBeenCalledOnce()
        expect(mounted).toHaveLength(0)
        expect(animate).not.toHaveBeenCalled()
        expect(reveal.state).toBe("done")
        expect(await playback.done).toBe(true)
        vi.advanceTimersByTime(1000)
        expect(mounted).toHaveLength(0)
        expect(content.style.opacity).toBe("")
    })

    it("mounts the placeholder after the delay and fades it in (opacity, linear)", () => {
        let reveal = make()
        reveal.start()
        vi.advanceTimersByTime(LOADING_REVEAL_DELAY_MS - 1)
        expect(mounted).toHaveLength(0)
        vi.advanceTimersByTime(1)
        expect(mounted).toHaveLength(1)
        expect(reveal.state).toBe("shown")
        let calls = callsFor(mounted[0]!)
        expect(calls).toHaveLength(1)
        expect(calls[0]!.frames).toEqual([{ opacity: "0" }, { opacity: "1" }])
        expect(calls[0]!.opts.duration).toBe(LOADING_REVEAL_FADE_IN_MS)
        expect(calls[0]!.opts.easing).toBe("linear")
    })

    it("holds the placeholder until the minimum visible time has passed", () => {
        let reveal = make()
        let render = vi.fn()
        reveal.start()
        vi.advanceTimersByTime(250)
        reveal.resolve(render)
        expect(render).not.toHaveBeenCalled()
        vi.advanceTimersByTime(LOADING_REVEAL_DELAY_MS + LOADING_REVEAL_MIN_VISIBLE_MS - 250 - 1)
        expect(render).not.toHaveBeenCalled()
        expect(reveal.state).toBe("shown")
        vi.advanceTimersByTime(1)
        expect(render).toHaveBeenCalledOnce()
        expect(reveal.state).toBe("revealing")
    })

    it("reveals at once when the placeholder has been visible long enough", () => {
        let reveal = make()
        let render = vi.fn()
        reveal.start()
        vi.advanceTimersByTime(2000)
        reveal.resolve(render)
        vi.advanceTimersByTime(0)
        expect(render).toHaveBeenCalledOnce()
        expect(reveal.state).toBe("revealing")
    })

    it("crossfades: content 0 → 1 with the easing, placeholder 1 → 0 linear, then removes the placeholder", async () => {
        let reveal = make()
        reveal.start()
        vi.advanceTimersByTime(2000)
        let seen = ""
        let playback = reveal.resolve(() => {
            seen = content.style.opacity
        })
        vi.advanceTimersByTime(0)
        expect(seen).toBe("0")
        let into = callsFor(content)
        let out = callsFor(mounted[0]!).slice(-1)[0]!
        expect(into[0]!.frames).toEqual([{ opacity: "0" }, { opacity: "1" }])
        expect(into[0]!.opts.duration).toBe(LOADING_REVEAL_MS)
        expect(into[0]!.opts.easing).toBe(LOADING_REVEAL_EASING)
        expect(out.opts.duration).toBe(LOADING_REVEAL_MS)
        expect(out.opts.easing).toBe("linear")
        expect(out.frames.map((f) => Object.keys(f))).toEqual([["opacity"], ["opacity"]])
        await flush()
        expect(reveal.state).toBe("done")
        expect(await playback.done).toBe(true)
        expect(mounted[0]!.isConnected).toBe(false)
        expect(content.style.opacity).toBe("")
        expect(states).toEqual(["waiting", "shown", "revealing", "done"])
    })

    it("animates opacity only", () => {
        let reveal = make()
        reveal.start()
        vi.advanceTimersByTime(2000)
        reveal.resolve(() => undefined)
        vi.advanceTimersByTime(0)
        for (let call of animate.mock.calls) {
            for (let frame of call[0] as Frame[]) expect(Object.keys(frame)).toEqual(["opacity"])
        }
    })

    it("med level: 150ms linear fades, same delay and minimum visible", () => {
        level = "med"
        let reveal = make()
        reveal.start()
        vi.advanceTimersByTime(LOADING_REVEAL_DELAY_MS)
        expect(callsFor(mounted[0]!)[0]!.opts.duration).toBe(LOADING_REVEAL_REDUCED_MS)
        reveal.resolve(() => undefined)
        vi.advanceTimersByTime(LOADING_REVEAL_MIN_VISIBLE_MS)
        let into = callsFor(content)[0]!
        expect(into.opts.duration).toBe(LOADING_REVEAL_REDUCED_MS)
        expect(into.opts.easing).toBe("linear")
    })

    it("low level: no animation, delay and minimum visible still apply", async () => {
        level = "low"
        let reveal = make()
        let render = vi.fn()
        reveal.start()
        vi.advanceTimersByTime(LOADING_REVEAL_DELAY_MS)
        expect(mounted).toHaveLength(1)
        reveal.resolve(render)
        vi.advanceTimersByTime(LOADING_REVEAL_MIN_VISIBLE_MS - 1)
        expect(render).not.toHaveBeenCalled()
        vi.advanceTimersByTime(1)
        expect(render).toHaveBeenCalledOnce()
        await flush()
        expect(animate).not.toHaveBeenCalled()
        expect(reveal.state).toBe("done")
        expect(mounted[0]!.isConnected).toBe(false)
    })

    it("honours delayMs, minVisibleMs and revealMs", () => {
        let reveal = make({ delayMs: 50, minVisibleMs: 0, revealMs: 90, fadeInMs: 30 })
        reveal.start()
        vi.advanceTimersByTime(50)
        expect(mounted).toHaveLength(1)
        expect(callsFor(mounted[0]!)[0]!.opts.duration).toBe(30)
        reveal.resolve(() => undefined)
        vi.advanceTimersByTime(0)
        expect(callsFor(content)[0]!.opts.duration).toBe(90)
    })

    it("cancel before the delay: no placeholder, render never runs", async () => {
        let reveal = make()
        reveal.start()
        reveal.cancel()
        vi.advanceTimersByTime(1000)
        expect(mounted).toHaveLength(0)
        expect(reveal.state).toBe("cancelled")
        expect(await reveal.resolve(() => undefined).done).toBe(false)
    })

    it("cancel while held: removes the placeholder, render never runs, playback resolves false", async () => {
        let reveal = make()
        let render = vi.fn()
        reveal.start()
        vi.advanceTimersByTime(250)
        let playback = reveal.resolve(render)
        reveal.cancel()
        vi.advanceTimersByTime(1000)
        expect(render).not.toHaveBeenCalled()
        expect(mounted[0]!.isConnected).toBe(false)
        expect(await playback.done).toBe(false)
        expect(reveal.state).toBe("cancelled")
    })

    it("cancel while revealing: render already ran, playback resolves false, placeholder is gone", async () => {
        let reveal = make()
        let render = vi.fn()
        reveal.start()
        vi.advanceTimersByTime(2000)
        let playback = reveal.resolve(render)
        vi.advanceTimersByTime(0)
        expect(render).toHaveBeenCalledOnce()
        expect(reveal.state).toBe("revealing")
        reveal.cancel()
        let result = await Promise.race([
            playback.done,
            (async () => {
                vi.advanceTimersByTime(50)
                await flush()
                return "unresolved" as const
            })(),
        ])
        expect(result).toBe(false)
        expect(reveal.state).toBe("cancelled")
        expect(mounted[0]!.isConnected).toBe(false)
    })

    it("render throws on the fast path: the error reaches the caller and no placeholder mounts later", () => {
        let reveal = make()
        reveal.start()
        expect(() =>
            reveal.resolve(() => {
                throw new Error("boom")
            }),
        ).toThrow("boom")
        expect(reveal.state).toBe("done")
        vi.advanceTimersByTime(LOADING_REVEAL_DELAY_MS * 3)
        expect(mounted).toHaveLength(0)
    })

    it("render throws during the reveal: cancelled, playback false, placeholder gone, content visible", async () => {
        let reveal = make()
        reveal.start()
        vi.advanceTimersByTime(LOADING_REVEAL_DELAY_MS)
        let playback = reveal.resolve(() => {
            throw new Error("boom")
        })
        expect(() => vi.advanceTimersByTime(LOADING_REVEAL_MIN_VISIBLE_MS)).toThrow("boom")
        expect(await playback.done).toBe(false)
        expect(reveal.state).toBe("cancelled")
        expect(mounted[0]!.isConnected).toBe(false)
        expect(content.style.opacity).toBe("")
    })

    it("a second resolve while held replaces the first: only the last render runs", async () => {
        let reveal = make()
        reveal.start()
        vi.advanceTimersByTime(LOADING_REVEAL_DELAY_MS)
        let first = vi.fn()
        let second = vi.fn()
        let a = reveal.resolve(first)
        let b = reveal.resolve(second)
        vi.advanceTimersByTime(LOADING_REVEAL_MIN_VISIBLE_MS)
        await flush()
        expect(first).not.toHaveBeenCalled()
        expect(second).toHaveBeenCalledTimes(1)
        expect(await a.done).toBe(false)
        expect(b.done).toBeDefined()
    })

    it("start is idempotent and resolve after done does nothing", async () => {
        let reveal = make()
        reveal.start()
        reveal.start()
        vi.advanceTimersByTime(10)
        let render = vi.fn()
        reveal.resolve(render)
        expect(render).toHaveBeenCalledOnce()
        let again = vi.fn()
        expect(await reveal.resolve(again).done).toBe(false)
        expect(again).not.toHaveBeenCalled()
    })
})
