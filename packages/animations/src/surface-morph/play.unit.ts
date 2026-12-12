// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { createFakeAnimate } from "../_test/fake-animate"
import { MOTION_SPRING_EASE } from "../core/motion-timing"
import { playSurfaceMorph, SURFACE_MORPH_MS, SURFACE_MORPH_REDUCED_MS, SURFACE_MORPH_STAGGER_MS } from "./play"

let animate = createFakeAnimate()
let original = HTMLElement.prototype.animate

function rect(el: HTMLElement, box: { left: number; top: number; width: number; height: number }): void {
    el.getBoundingClientRect = () =>
        ({
            x: box.left,
            y: box.top,
            left: box.left,
            top: box.top,
            width: box.width,
            height: box.height,
            right: box.left + box.width,
            bottom: box.top + box.height,
            toJSON() {
                return {}
            },
        }) as DOMRect
}

describe("playSurfaceMorph", () => {
    beforeEach(() => {
        animate = createFakeAnimate()
        HTMLElement.prototype.animate = animate as unknown as typeof HTMLElement.prototype.animate
    })

    afterEach(() => {
        HTMLElement.prototype.animate = original
        document.body.replaceChildren()
    })

    it("exports the morph durations", () => {
        expect(SURFACE_MORPH_MS).toBe(420)
        expect(SURFACE_MORPH_STAGGER_MS).toBe(30)
        expect(SURFACE_MORPH_REDUCED_MS).toBe(150)
    })

    it("moves one ghost at high and clears inline styles when the motion finishes", async () => {
        let host = document.createElement("div")
        let from = document.createElement("div")
        let to = document.createElement("div")
        rect(from, { left: 10, top: 20, width: 40, height: 24 })
        rect(to, { left: 80, top: 90, width: 120, height: 36 })
        document.body.append(host, from, to)
        let playback = playSurfaceMorph({
            host,
            from,
            to,
            fromFill: "rgb(1, 2, 3)",
            level: () => "high",
        })
        expect(host.children).toHaveLength(1)
        expect(from.style.opacity).toBe("0")
        let ghostCall = animate.mock.calls.find((call) => {
            let frames = call[0] as Keyframe[]
            return frames.some((frame) => "left" in frame || "width" in frame)
        })
        expect(ghostCall).toBeTruthy()
        expect(ghostCall?.[1]).toMatchObject({ duration: 420, easing: MOTION_SPRING_EASE })
        expect(await playback.done).toBe(true)
        expect(host.children).toHaveLength(0)
        expect(from.style.opacity).toBe("")
    })

    it("holds destination parts hidden until 45% of the flight", () => {
        let host = document.createElement("div")
        let from = document.createElement("div")
        let to = document.createElement("div")
        let part = document.createElement("span")
        rect(from, { left: 0, top: 0, width: 10, height: 10 })
        rect(to, { left: 20, top: 0, width: 40, height: 20 })
        document.body.append(host, from, to, part)
        playSurfaceMorph({
            host,
            from,
            to,
            toParts: [part],
            fromFill: "black",
            level: () => "high",
        })
        let partCall = animate.mock.calls.find((call) => {
            let frames = call[0] as Keyframe[]
            return frames.some((frame) => "transform" in frame)
        })
        expect(partCall?.[1]).toMatchObject({
            delay: SURFACE_MORPH_MS * 0.45,
            duration: SURFACE_MORPH_MS * 0.55,
            fill: "both",
        })
    })

    it("fades opacity only at med and at low", async () => {
        for (let level of ["med", "low"] as const) {
            animate.mockClear()
            let host = document.createElement("div")
            let from = document.createElement("div")
            let fromContent = document.createElement("span")
            let to = document.createElement("div")
            let part = document.createElement("span")
            document.body.append(host)
            let playback = playSurfaceMorph({
                host,
                from,
                to,
                fromContent,
                toParts: [part],
                fromFill: "black",
                durationMs: 20,
                level: () => level,
            })
            expect(host.children).toHaveLength(0)
            expect(animate.mock.calls.length).toBeGreaterThan(0)
            for (let call of animate.mock.calls) {
                let frames = call[0] as Keyframe[]
                for (let frame of frames) expect(Object.keys(frame)).toEqual(["opacity"])
                expect(call[1]).toMatchObject({ duration: 150 })
            }
            expect(await playback.done).toBe(true)
            expect(host.children).toHaveLength(0)
        }
    })

    it("cancel removes the ghost and clears inline styles", async () => {
        HTMLElement.prototype.animate = vi.fn(() => ({
            finished: new Promise<Animation>(() => undefined),
            cancel() {},
        })) as unknown as typeof HTMLElement.prototype.animate
        let host = document.createElement("div")
        let from = document.createElement("div")
        from.style.opacity = "0.4"
        let to = document.createElement("div")
        document.body.append(host, from, to)
        let playback = playSurfaceMorph({
            host,
            from,
            to,
            fromFill: "white",
            level: () => "high",
        })
        expect(host.children).toHaveLength(1)
        expect(from.style.opacity).toBe("0")
        playback.cancel()
        expect(host.children).toHaveLength(0)
        expect(from.style.opacity).toBe("0.4")
        expect(await playback.done).toBe(false)
    })
})
