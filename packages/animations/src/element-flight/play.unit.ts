import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { setLevelSource } from "../core/level"
import { MOTION_EASE_OUT, MOTION_SPRING_EASE } from "../core/motion-timing"
import { createFakeAnimate } from "../_test/fake-animate"
import type { Rect } from "../rect/types"
import {
    ELEMENT_FLIGHT_EASING,
    ELEMENT_FLIGHT_LAND_MS,
    ELEMENT_FLIGHT_MS,
    ELEMENT_FLIGHT_REDUCED_MS,
    playElementFlight,
    type ElementFlightOptions,
} from "./play"

type Box = { top: number; left: number; width: number; height: number; right: number; bottom: number }

type FakeNode = {
    tagName: string
    style: CSSStyleDeclaration
    children: FakeNode[]
    parentNode: FakeNode | null
    textContent: string
    attributes: Record<string, string>
    animate: ReturnType<typeof createFakeAnimate> | undefined
    setAttribute: (name: string, value: string) => void
    getAttribute: (name: string) => string | null
    cloneNode: (deep?: boolean) => FakeNode
    appendChild: (child: FakeNode) => FakeNode
    remove: () => void
    getBoundingClientRect: () => Box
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

let animate = createFakeAnimate()

let from: Rect = { top: 0, left: 0, width: 100, height: 100 }
let targetBox: Box = { top: 50, left: 100, width: 40, height: 40, right: 140, bottom: 90 }

function createFakeEl(
    tag = "div",
    rect: Box = { top: 0, left: 0, width: 0, height: 0, right: 0, bottom: 0 },
): FakeNode {
    let node: FakeNode = {
        tagName: tag.toUpperCase(),
        style: createFakeStyle(),
        children: [],
        parentNode: null,
        textContent: "",
        attributes: {},
        animate,
        setAttribute(name: string, value: string) {
            node.attributes[name] = value
        },
        getAttribute(name: string) {
            return node.attributes[name] ?? null
        },
        cloneNode() {
            let clone = createFakeEl(tag)
            clone.textContent = node.textContent
            return clone
        },
        appendChild(child: FakeNode) {
            child.parentNode = node
            node.children.push(child)
            return child
        },
        remove() {
            if (!node.parentNode) return
            let sibs = node.parentNode.children
            let i = sibs.indexOf(node)
            if (i >= 0) sibs.splice(i, 1)
            node.parentNode = null
        },
        getBoundingClientRect() {
            return rect
        },
    }
    return node
}

function endScale(fontPx: number): number {
    return fontPx / (from.height * 0.62)
}

function midScale(scale: number): number {
    return ((1 + scale) / 2) * 1.15
}

describe("playElementFlight", () => {
    let host: FakeNode
    let target: FakeNode

    beforeEach(() => {
        animate = createFakeAnimate()
        host = createFakeEl()
        target = createFakeEl("div", targetBox)
        vi.stubGlobal("document", {
            createElement: (tag: string) => createFakeEl(tag),
        })
        vi.stubGlobal("Element", class Element {})
        vi.stubGlobal("getComputedStyle", () => ({ fontSize: "124px" }))
    })

    afterEach(() => {
        setLevelSource(null)
        vi.unstubAllGlobals()
    })

    function run(extra?: Partial<ElementFlightOptions>) {
        return playElementFlight({
            host: host as unknown as HTMLElement,
            from,
            to: target as unknown as HTMLElement,
            content: "A",
            ...extra,
        })
    }

    it("flies a string glyph and pulses the target", async () => {
        expect(ELEMENT_FLIGHT_MS).toBe(420)
        expect(ELEMENT_FLIGHT_EASING).toBe(MOTION_SPRING_EASE)
        expect(ELEMENT_FLIGHT_LAND_MS).toBe(160)
        let playback = run()
        expect(target.style.opacity).toBe("0")
        expect(animate).toHaveBeenCalledOnce()
        let ghost = host.children[0]!
        expect(ghost.tagName).toBe("SPAN")
        expect(ghost.getAttribute("aria-hidden")).toBe("true")
        expect(ghost.textContent).toBe("A")
        expect(ghost.style.getPropertyValue("font-size")).toBe("62px")
        expect(ghost.style.getPropertyValue("width")).toBe("62px")
        expect(ghost.style.getPropertyValue("height")).toBe("62px")
        expect(ghost.style.getPropertyValue("left")).toBe("19px")
        expect(ghost.style.getPropertyValue("top")).toBe("19px")
        expect(ghost.style.getPropertyValue("position")).toBe("fixed")
        expect(ghost.style.getPropertyValue("pointer-events")).toBe("none")
        expect(ghost.style.getPropertyValue("line-height")).toBe("1")
        expect(ghost.style.getPropertyValue("z-index")).toBe("2147483647")
        expect(ghost.style.getPropertyValue("display")).toBe("flex")
        expect(ghost.style.getPropertyValue("align-items")).toBe("center")
        expect(ghost.style.getPropertyValue("justify-content")).toBe("center")
        expect(ghost.style.getPropertyValue("text-align")).toBe("center")
        let scale = endScale(124)
        let frames = animate.mock.calls[0]![0]
        expect(frames).toEqual([
            { transform: "translate(0px, 0px) scale(1)" },
            { transform: `translate(35px, -30px) scale(${midScale(scale)})`, offset: 0.5 },
            { transform: `translate(70px, 20px) scale(${scale})` },
        ])
        let opts = animate.mock.calls[0]![1]!
        expect(opts.duration).toBe(420)
        expect(opts.easing).toBe(ELEMENT_FLIGHT_EASING)
        expect(opts.fill).toBe("forwards")
        expect(await playback.done).toBe(true)
        expect(target.style.opacity).toBe("")
        expect(host.children).toHaveLength(0)
        expect(animate).toHaveBeenCalledTimes(2)
        expect(animate.mock.calls[1]![0]).toEqual([{ transform: "scale(1.25)" }, { transform: "scale(1)" }])
        expect(animate.mock.calls[1]![1]).toMatchObject({
            duration: ELEMENT_FLIGHT_LAND_MS,
            easing: MOTION_EASE_OUT,
            fill: "none",
        })
    })

    it("restores a saved inline opacity", async () => {
        target.style.opacity = "0.4"
        let playback = run()
        expect(target.style.opacity).toBe("0")
        expect(await playback.done).toBe(true)
        expect(target.style.opacity).toBe("0.4")
        expect(host.children).toHaveLength(0)
    })

    it("does not write opacity when hideTarget is false", async () => {
        target.style.opacity = "0.4"
        let playback = run({ hideTarget: false })
        expect(target.style.opacity).toBe("0.4")
        expect(await playback.done).toBe(true)
        expect(target.style.opacity).toBe("0.4")
    })

    it("does not pulse when landPulse is false", async () => {
        let playback = run({ landPulse: false })
        expect(await playback.done).toBe(true)
        expect(animate).toHaveBeenCalledOnce()
        expect(host.children).toHaveLength(0)
    })

    it("keeps arc, duration, and easing when they are 0", async () => {
        let playback = run({ arcPx: 0, durationMs: 0, easing: "linear" })
        let scale = endScale(124)
        let frames = animate.mock.calls[0]![0]
        expect(frames[1]).toEqual({ transform: `translate(35px, 10px) scale(${midScale(scale)})`, offset: 0.5 })
        expect(animate.mock.calls[0]![1]).toMatchObject({ duration: 0, easing: "linear" })
        expect(await playback.done).toBe(true)
    })

    it("uses 16 when the target font size is not a number", async () => {
        vi.stubGlobal("getComputedStyle", () => ({ fontSize: "normal" }))
        run()
        let scale = endScale(16)
        let frames = animate.mock.calls[0]![0]
        expect(frames[2]).toEqual({ transform: `translate(70px, 20px) scale(${scale})` })
    })

    it("keeps a parsed font size of 0", async () => {
        vi.stubGlobal("getComputedStyle", () => ({ fontSize: "0" }))
        run()
        let frames = animate.mock.calls[0]![0]
        expect(frames[2]).toEqual({ transform: `translate(70px, 20px) scale(${endScale(0)})` })
    })

    it("cancels the flight, restores opacity, and skips the pulse", async () => {
        let cancel = vi.fn()
        animate = createFakeAnimate(() => ({
            finished: new Promise<void>(() => undefined),
            cancel,
        }))
        target.animate = animate
        target.style.opacity = "0.4"
        let playback = run()
        expect(host.children).toHaveLength(1)
        expect(target.style.opacity).toBe("0")
        playback.cancel()
        expect(cancel).toHaveBeenCalledOnce()
        expect(host.children).toHaveLength(0)
        expect(target.style.opacity).toBe("0.4")
        expect(await playback.done).toBe(false)
        expect(animate).toHaveBeenCalledOnce()
        target.style.opacity = "0.9"
        playback.cancel()
        expect(target.style.opacity).toBe("0.9")
        expect(cancel).toHaveBeenCalledOnce()
    })

    it("does not write opacity when cancel runs after finish", async () => {
        target.style.opacity = "0.4"
        let playback = run()
        expect(await playback.done).toBe(true)
        target.style.opacity = "0.9"
        playback.cancel()
        expect(target.style.opacity).toBe("0.9")
    })

    it("cancels the previous flight so the target does not stay hidden", async () => {
        target.style.opacity = "0.4"
        let first = run()
        let second = run()
        expect(await first.done).toBe(false)
        expect(await second.done).toBe(true)
        expect(target.style.opacity).toBe("0.4")
        expect(host.children).toHaveLength(0)
    })

    it("a low call cancels a flight already running on the target", async () => {
        let cancel = vi.fn()
        animate = createFakeAnimate(() => ({
            finished: new Promise<void>(() => undefined),
            cancel,
        }))
        target.style.opacity = "0.4"
        let first = run()
        expect(target.style.opacity).toBe("0")
        expect(host.children).toHaveLength(1)
        let second = run({ level: () => "low" })
        expect(cancel).toHaveBeenCalledOnce()
        expect(await first.done).toBe(false)
        expect(await second.done).toBe(true)
        expect(target.style.opacity).toBe("0.4")
        expect(host.children).toHaveLength(0)
    })

    it("clones a node and leaves the caller's node in place", async () => {
        let parent = createFakeEl()
        let node = createFakeEl("em")
        node.textContent = "glyph"
        parent.appendChild(node)
        let cloneNode = vi.fn(() => {
            let clone = createFakeEl("em")
            clone.textContent = node.textContent
            return clone
        })
        node.cloneNode = cloneNode
        let playback = run({ content: node as unknown as Node })
        expect(cloneNode).toHaveBeenCalledWith(true)
        expect(parent.children).toContain(node)
        expect(node.parentNode).toBe(parent)
        let ghost = host.children[0]!
        expect(ghost.children).toHaveLength(1)
        expect(ghost.children[0]).not.toBe(node)
        expect(ghost.children[0]!.textContent).toBe("glyph")
        expect(await playback.done).toBe(true)
    })

    it("settles when the target width or source height is 0", async () => {
        target.style.opacity = "0.4"
        target.getBoundingClientRect = () => ({ top: 50, left: 100, width: 0, height: 40, right: 100, bottom: 90 })
        let zeroWidth = run()
        expect(await zeroWidth.done).toBe(true)
        expect(host.children).toHaveLength(0)
        expect(target.style.opacity).toBe("0.4")
        expect(animate).not.toHaveBeenCalled()

        target.getBoundingClientRect = () => targetBox
        let zeroHeight = run({ from: { top: 0, left: 0, width: 100, height: 0 } })
        expect(await zeroHeight.done).toBe(true)
        expect(host.children).toHaveLength(0)
        expect(animate).not.toHaveBeenCalled()
    })

    it("settles when the source height is not finite", async () => {
        let playback = run({ from: { top: 0, left: 0, width: 100, height: Number.NaN } })
        expect(await playback.done).toBe(true)
        expect(host.children).toHaveLength(0)
        expect(animate).not.toHaveBeenCalled()
    })

    it("removes the ghost and skips the pulse when animate is missing", async () => {
        vi.stubGlobal("document", {
            createElement: (tag: string) => {
                let el = createFakeEl(tag)
                el.animate = undefined
                return el
            },
        })
        target.style.opacity = "0.4"
        let playback = run()
        expect(target.style.opacity).toBe("0.4")
        expect(host.children).toHaveLength(0)
        expect(await playback.done).toBe(true)
        expect(animate).not.toHaveBeenCalled()
    })

    it("fades the target at med without a ghost or an inline opacity write", async () => {
        expect(ELEMENT_FLIGHT_REDUCED_MS).toBe(150)
        target.style.opacity = ""
        let playback = run({ level: () => "med", durationMs: 999, arcPx: 0, easing: "ease-in", hideTarget: true })
        expect(host.children).toHaveLength(0)
        expect(target.style.opacity).toBe("")
        expect(animate).toHaveBeenCalledOnce()
        expect(animate.mock.calls[0]![0]).toEqual([{ opacity: "0" }, { opacity: "1" }])
        expect(animate.mock.calls[0]![1]).toMatchObject({
            duration: ELEMENT_FLIGHT_REDUCED_MS,
            easing: "linear",
            fill: "none",
        })
        expect(await playback.done).toBe(true)
    })

    it("cancels the med fade", async () => {
        let cancel = vi.fn()
        animate = createFakeAnimate(() => ({
            finished: new Promise<void>(() => undefined),
            cancel,
        }))
        target.animate = animate
        let playback = run({ level: () => "med" })
        playback.cancel()
        expect(cancel).toHaveBeenCalledOnce()
        expect(await playback.done).toBe(false)
        expect(host.children).toHaveLength(0)
    })

    it("settles at low without animate or style writes", async () => {
        target.style.opacity = "0.4"
        let playback = run({ level: () => "low", hideTarget: true })
        expect(animate).not.toHaveBeenCalled()
        expect(host.children).toHaveLength(0)
        expect(target.style.opacity).toBe("0.4")
        expect(await playback.done).toBe(true)
    })

    it("flies at high when the passed level ignores a low source", async () => {
        setLevelSource(() => "low")
        let playback = run({ level: () => "high" })
        expect(host.children).toHaveLength(1)
        expect(await playback.done).toBe(true)
    })

    it("fades when the level source is med and level is omitted", async () => {
        setLevelSource(() => "med")
        run()
        expect(host.children).toHaveLength(0)
        expect(animate.mock.calls[0]![1]).toMatchObject({ duration: 150, easing: "linear" })
    })
})
