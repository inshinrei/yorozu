import { afterEach, describe, expect, it, vi } from "vitest"
import { MOTION_EASE } from "../core/motion-timing"
import { SPRING_BOUNCY, SPRING_SMOOTH, springEasing } from "./spring"

function linearSamples(easing: string): number[] {
    let inner = easing.slice(easing.indexOf("(") + 1, easing.lastIndexOf(")"))
    return inner.split(",").map((part) => Number(part.trim()))
}

describe("springEasing", () => {
    afterEach(() => {
        vi.unstubAllGlobals()
    })

    it("SPRING_SMOOTH is critical (duration 0.5, bounce 0) and ends at 1", () => {
        expect(SPRING_SMOOTH.easing.startsWith("linear(")).toBe(true)
        expect(SPRING_SMOOTH.easing.endsWith("1)")).toBe(true)
        expect(linearSamples(SPRING_SMOOTH.easing).every((value) => value <= 1)).toBe(true)
    })

    it("SPRING_BOUNCY overshoots above 1", () => {
        expect(linearSamples(SPRING_BOUNCY.easing).some((value) => value > 1)).toBe(true)
    })

    it("truncated durationMs pins the last sample to 1", () => {
        let s = springEasing({ response: 0.42, dampingFraction: 0.8 }, { durationMs: 360, samples: 10 })
        expect(s.durationMs).toBe(360)
        expect(s.easing.endsWith(" 1)") || s.easing.endsWith(",1)")).toBe(true)
    })

    it("falls back when CSS.supports is false", () => {
        vi.stubGlobal("CSS", { supports: () => false })
        let s = springEasing({ response: 0.5, dampingFraction: 1 })
        expect(s.easing).toBe(MOTION_EASE)
        expect(s.durationMs).toBe(SPRING_SMOOTH.durationMs)
    })
})
