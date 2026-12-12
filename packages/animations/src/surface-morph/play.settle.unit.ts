// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { playSurfaceMorph } from "./play"

type Spy = {
    cancel: ReturnType<typeof vi.fn>
    finished: Promise<void>
    el: Element
    frames: Keyframe[]
    options: KeyframeAnimationOptions
}

let spies: Spy[] = []
let original = HTMLElement.prototype.animate

function box(el: HTMLElement, left: number, top: number, width: number, height: number): void {
    el.getBoundingClientRect = () =>
        ({
            x: left,
            y: top,
            left,
            top,
            width,
            height,
            right: left + width,
            bottom: top + height,
            toJSON: () => ({}),
        }) as DOMRect
}

function setup(): { host: HTMLElement; from: HTMLElement; label: HTMLElement; to: HTMLElement; part: HTMLElement } {
    let host = document.createElement("div")
    let from = document.createElement("div")
    let label = document.createElement("span")
    label.id = "join-label"
    label.textContent = "Join group"
    from.append(label)
    let to = document.createElement("div")
    let part = document.createElement("span")
    to.append(part)
    document.body.append(host, from, to)
    box(from, 10, 20, 300, 44)
    box(label, 60, 30, 200, 24)
    box(to, 10, 10, 340, 60)
    return { host, from, label, to, part }
}

describe("playSurfaceMorph settle contract", () => {
    beforeEach(() => {
        spies = []
        HTMLElement.prototype.animate = function (
            this: HTMLElement,
            frames: Keyframe[],
            options?: KeyframeAnimationOptions,
        ) {
            let spy: Spy = { cancel: vi.fn(), finished: Promise.resolve(), el: this, frames, options: options ?? {} }
            spies.push(spy)
            return spy as unknown as Animation
        } as unknown as typeof HTMLElement.prototype.animate
    })

    afterEach(() => {
        HTMLElement.prototype.animate = original
        document.body.replaceChildren()
    })

    it("cancels every animation it started when the motion finishes, so no fill outlives it", async () => {
        for (let level of ["high", "med", "low"] as const) {
            spies = []
            let { host, from, label, to, part } = setup()
            let playback = playSurfaceMorph({
                host,
                from,
                to,
                fromFill: "black",
                fromContent: label,
                toParts: [part],
                level: () => level,
            })
            expect(await playback.done).toBe(true)
            expect(spies.length).toBeGreaterThan(0)
            for (let spy of spies) expect(spy.cancel).toHaveBeenCalledTimes(1)
            document.body.replaceChildren()
        }
    })

    it("fades the ghost over the last 40ms in real time, not in spring time", () => {
        let { host, from, to } = setup()
        playSurfaceMorph({ host, from, to, fromFill: "black", level: () => "high" })
        let ghost = host.firstElementChild as HTMLElement
        let move = spies.find((spy) => spy.el === ghost && spy.frames.some((frame) => "left" in frame))
        let fade = spies.find((spy) => spy.el === ghost && spy.frames.some((frame) => "opacity" in frame))
        expect(move?.frames.some((frame) => "opacity" in frame)).toBe(false)
        expect(fade?.options).toMatchObject({ duration: 40, delay: 380, easing: "linear" })
    })

    it("clones a fromContent that lives inside from into the ghost and fades the clone", () => {
        let { host, from, label, to } = setup()
        playSurfaceMorph({ host, from, to, fromFill: "black", fromContent: label, level: () => "high" })
        let ghost = host.firstElementChild as HTMLElement
        let clone = ghost.querySelector("span") as HTMLElement
        expect(clone.textContent).toBe("Join group")
        expect(clone.id).toBe("")
        expect(clone.style.left).toBe("50px")
        expect(clone.style.top).toBe("10px")
        expect(spies.some((spy) => spy.el === clone)).toBe(true)
        expect(spies.some((spy) => spy.el === label)).toBe(false)
    })

    it("fades a fromContent outside from in place", () => {
        let { host, from, to } = setup()
        let outside = document.createElement("span")
        document.body.append(outside)
        playSurfaceMorph({ host, from, to, fromFill: "black", fromContent: outside, level: () => "high" })
        expect(spies.some((spy) => spy.el === outside)).toBe(true)
    })

    it("cancels the running morph of the same from, so the first inline opacity is the one restored", async () => {
        HTMLElement.prototype.animate = function (this: HTMLElement) {
            return { cancel() {}, finished: new Promise<void>(() => undefined) } as unknown as Animation
        } as unknown as typeof HTMLElement.prototype.animate
        let { host, from, to } = setup()
        let first = playSurfaceMorph({ host, from, to, fromFill: "black", level: () => "high" })
        let second = playSurfaceMorph({ host, from, to, fromFill: "black", level: () => "high" })
        expect(await first.done).toBe(false)
        expect(host.children).toHaveLength(1)
        second.cancel()
        expect(await second.done).toBe(false)
        expect(host.children).toHaveLength(0)
        expect(from.style.opacity).toBe("")
    })

    it("does not throw for a negative duration", async () => {
        let { host, from, to } = setup()
        let playback = playSurfaceMorph({ host, from, to, fromFill: "black", durationMs: -5, level: () => "high" })
        expect(await playback.done).toBe(true)
        expect(spies.every((spy) => (spy.options.duration as number) >= 0)).toBe(true)
    })
})
