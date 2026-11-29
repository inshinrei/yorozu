// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { createFakeAnimate } from "../_test/fake-animate"
import { createPopover, POPOVER_EASING, POPOVER_MS, POPOVER_ORIGIN, POPOVER_SCALE } from "./popover"

type FakeNode = {
    style: CSSStyleDeclaration
    animate: ReturnType<typeof createFakeAnimate>
}

type Frame = Record<string, string>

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
let originalAnimate: typeof HTMLElement.prototype.animate

describe("createPopover", () => {
    beforeEach(() => {
        computed = { opacity: "", transform: "" }
        animate = createFakeAnimate()
        originalAnimate = HTMLElement.prototype.animate
        HTMLElement.prototype.animate = animate as unknown as typeof HTMLElement.prototype.animate
        vi.spyOn(globalThis, "getComputedStyle").mockImplementation(() => computed as unknown as CSSStyleDeclaration)
        el = document.createElement("div")
        document.body.append(el)
    })

    afterEach(() => {
        el.remove()
        HTMLElement.prototype.animate = originalAnimate
        vi.restoreAllMocks()
        vi.useRealTimers()
        vi.unstubAllGlobals()
    })

    it("playOpen scales from 0.92 with opacity 0 and default origin", async () => {
        expect(POPOVER_MS).toBe(200)
        expect(POPOVER_EASING).toBe("ease-out")
        expect(POPOVER_ORIGIN).toBe("center top")
        expect(POPOVER_SCALE).toBe(0.92)
        let node = createFakeEl()
        let popover = createPopover()
        let playback = popover.playOpen(node as unknown as HTMLElement)
        expect(node.style.getPropertyValue("transform-origin")).toBe("center top")
        expect(tweenFor("transform")!.frames[0]!.transform).toBe("scale(0.92)")
        expect(tweenFor("transform")!.frames.at(-1)!.transform).toBe("scale(1)")
        expect(tweenFor("opacity")!.frames[0]!.opacity).toBe("0")
        expect(tweenFor("opacity")!.frames.at(-1)!.opacity).toBe("1")
        expect(tweenFor("transform")!.opts.duration).toBe(200)
        expect(tweenFor("opacity")!.opts.duration).toBe(200)
        expect(tweenFor("transform")!.opts.easing).toBe("ease-out")

        expect(await playback.done).toBe(true)
    })

    it("applies a custom transform-origin", () => {
        let node = createFakeEl()
        let popover = createPopover()
        popover.playOpen(node as unknown as HTMLElement, { origin: "bottom right" })
        expect(node.style.getPropertyValue("transform-origin")).toBe("bottom right")
    })

    it("playClose reverses the open keyframes", async () => {
        let node = createFakeEl()
        let popover = createPopover()
        await popover.playOpen(node as unknown as HTMLElement).done
        animate.mockClear()
        let playback = popover.playClose(node as unknown as HTMLElement)
        expect(tweenFor("transform")!.frames[0]!.transform).toBe("scale(1)")
        expect(tweenFor("transform")!.frames.at(-1)!.transform).toBe("scale(0.92)")
        expect(tweenFor("opacity")!.frames[0]!.opacity).toBe("1")
        expect(tweenFor("opacity")!.frames.at(-1)!.opacity).toBe("0")
        expect(await playback.done).toBe(true)
        expect(node.style.getPropertyValue("opacity")).toBe("0")
    })

    it("duration 0 snaps instantly and does not call animate", async () => {
        let node = createFakeEl()
        let popover = createPopover()
        expect(await popover.playOpen(node as unknown as HTMLElement, { durationMs: 0 }).done).toBe(true)
        expect(node.style.getPropertyValue("opacity")).toBe("1")
        expect(node.style.getPropertyValue("transform")).toBe("scale(1)")
        expect(await popover.playClose(node as unknown as HTMLElement, { durationMs: 0 }).done).toBe(true)
        expect(node.style.getPropertyValue("opacity")).toBe("0")
        expect(node.style.getPropertyValue("transform")).toBe("scale(0.92)")
        expect(animate).not.toHaveBeenCalled()
    })

    it("resolves false when cancelled mid-run", async () => {
        let cancel = vi.fn()
        animate = createFakeAnimate(() => ({
            finished: new Promise<void>(() => undefined),
            cancel,
        }))
        let node = createFakeEl()
        let popover = createPopover()
        let playback = popover.playOpen(node as unknown as HTMLElement)
        playback.cancel()
        expect(cancel).toHaveBeenCalled()
        expect(await playback.done).toBe(false)
    })

    it("playClose cancels an in-flight playOpen", async () => {
        let cancel = vi.fn()
        animate = createFakeAnimate(() => ({
            finished: new Promise<void>(() => undefined),
            cancel,
        }))
        let node = createFakeEl()
        let popover = createPopover()
        let open = popover.playOpen(node as unknown as HTMLElement)
        animate.mockClear()
        let close = popover.playClose(node as unknown as HTMLElement)
        expect(await open.done).toBe(false)
        expect(cancel).toHaveBeenCalled()
        expect(tweenFor("transform")!.frames[0]!.transform).toBe("scale(1)")
        expect(tweenFor("opacity")!.frames[0]!.opacity).toBe("1")
        expect(tweenFor("transform")!.frames.at(-1)!.transform).toBe("scale(0.92)")
        expect(tweenFor("opacity")!.frames.at(-1)!.opacity).toBe("0")
        close.cancel()
        expect(await close.done).toBe(false)
    })

    it("createPopover config scale changes closed keyframes", () => {
        let node = createFakeEl()
        let popover = createPopover({ scale: 0.85 })
        popover.playOpen(node as unknown as HTMLElement)
        expect(tweenFor("transform")!.frames[0]!.transform).toBe("scale(0.85)")
        expect(tweenFor("opacity")!.frames[0]!.opacity).toBe("0")
        expect(tweenFor("transform")!.frames.at(-1)!.transform).toBe("scale(1)")
        expect(tweenFor("opacity")!.frames.at(-1)!.opacity).toBe("1")
    })

    it("play options scale is remembered on a later playClose", () => {
        let node = createFakeEl()
        let popover = createPopover()
        popover.playOpen(node as unknown as HTMLElement, { scale: 0.85 })
        animate.mockClear()
        popover.playClose(node as unknown as HTMLElement)
        expect(tweenFor("transform")!.frames.at(-1)!.transform).toBe("scale(0.85)")
        expect(tweenFor("opacity")!.frames.at(-1)!.opacity).toBe("0")
    })

    it("duration 0 close snaps to the configured scale", async () => {
        let node = createFakeEl()
        let popover = createPopover({ scale: 0.85 })
        expect(await popover.playClose(node as unknown as HTMLElement, { durationMs: 0 }).done).toBe(true)
        expect(node.style.getPropertyValue("transform")).toBe("scale(0.85)")
        expect(animate).not.toHaveBeenCalled()
    })

    it("createPopover config seeds origin duration and easing", () => {
        let node = createFakeEl()
        let popover = createPopover({
            origin: "bottom left",
            durationMs: 40,
            easing: "linear",
        })
        popover.playOpen(node as unknown as HTMLElement)
        expect(node.style.getPropertyValue("transform-origin")).toBe("bottom left")
        expect(tweenFor("transform")!.opts.duration).toBe(40)
        expect(tweenFor("opacity")!.opts.duration).toBe(40)
        expect(tweenFor("transform")!.opts.easing).toBe("linear")
    })

    it("playClose mid-open starts from computed transform and opacity", () => {
        let popover = createPopover()
        popover.playOpen(el)
        computed.transform = "scale(0.97)"
        computed.opacity = "0.5"
        animate.mockClear()
        popover.playClose(el)
        expect(animate.mock.calls).toHaveLength(2)
        expect(tweenFor("transform")!.frames).toEqual([{ transform: "scale(0.97)" }, { transform: "scale(0.92)" }])
        expect(tweenFor("opacity")!.frames).toEqual([{ opacity: "0.5" }, { opacity: "0" }])
        expect(tweenFor("transform")!.opts).toMatchObject({ duration: 100 })
        expect(tweenFor("opacity")!.opts).toMatchObject({ duration: 100 })
    })

    it("playOpen mid-close starts from computed transform and opacity", () => {
        let popover = createPopover()
        popover.playClose(el)
        computed.transform = "scale(0.95)"
        computed.opacity = "0.3"
        animate.mockClear()
        popover.playOpen(el)
        expect(animate.mock.calls).toHaveLength(2)
        expect(tweenFor("transform")!.frames).toEqual([{ transform: "scale(0.95)" }, { transform: "scale(1)" }])
        expect(tweenFor("opacity")!.frames).toEqual([{ opacity: "0.3" }, { opacity: "1" }])
        expect(tweenFor("opacity")!.opts).toMatchObject({ duration: 140 })
    })

    it("level low snaps", async () => {
        let popover = createPopover({ level: () => "low" })
        expect(await popover.playOpen(el).done).toBe(true)
        expect(animate).not.toHaveBeenCalled()
        expect(el.style.transform).toBe("scale(1)")
        expect(el.style.opacity).toBe("1")
        expect(await popover.playClose(el).done).toBe(true)
        expect(animate).not.toHaveBeenCalled()
        expect(el.style.transform).toBe("scale(0.92)")
        expect(el.style.opacity).toBe("0")
    })

    it("level med animates opacity only", () => {
        let popover = createPopover({ level: () => "med" })
        popover.playOpen(el)
        expect(el.style.transform).toBe("scale(1)")
        expect(tweenFor("transform")).toBeUndefined()
        expect(animate).toHaveBeenCalledOnce()
        expect(tweenFor("opacity")!.frames).toEqual([{ opacity: "0" }, { opacity: "1" }])
        expect(tweenFor("opacity")!.opts.duration).toBe(200)
    })

    it("level high plays transform and opacity", () => {
        let popover = createPopover({ level: () => "high" })
        popover.playOpen(el)
        expect(animate.mock.calls).toHaveLength(2)
        expect(tweenFor("transform")!.frames[0]!.transform).toBe("scale(0.92)")
        expect(tweenFor("opacity")!.frames[0]!.opacity).toBe("0")
    })
})
