import { afterEach, describe, expect, it, vi } from "vitest"
import { MOTION_EASE } from "../core/motion-timing"
import { SPRING_BOUNCY, SPRING_SMOOTH, clampLinearOvershoot, normalizeLinearEnd, springEasing } from "./spring"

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

describe("clampLinearOvershoot", () => {
    it("returns a non-linear string unchanged", () => {
        expect(clampLinearOvershoot("cubic-bezier(0.2, 0, 0, 1)")).toBe("cubic-bezier(0.2, 0, 0, 1)")
    })

    it("holds 1 from the first sample that reaches it", () => {
        expect(clampLinearOvershoot("linear(0, 0.5, 1.0152, 0.99, 1)")).toBe("linear(0, 0.5, 1, 1, 1)")
    })

    it("keeps a percentage stop on a rewritten sample", () => {
        expect(clampLinearOvershoot("linear(0, 0.4 25%, 1.2 50%, 0.9 75%)")).toBe("linear(0, 0.4 25%, 1 50%, 1 75%)")
    })
})

describe("normalizeLinearEnd", () => {
    it("returns a non-linear string unchanged", () => {
        expect(normalizeLinearEnd("ease-out")).toBe("ease-out")
    })

    it("returns the original string when the second-to-last sample is 0", () => {
        expect(normalizeLinearEnd("linear(0, 0, 1)")).toBe("linear(0, 0, 1)")
    })

    it("returns the original string when the second-to-last sample is missing", () => {
        expect(normalizeLinearEnd("linear(1)")).toBe("linear(1)")
    })

    it("scales earlier samples by the second-to-last value and leaves the last sample at 1", () => {
        expect(normalizeLinearEnd("linear(0, 0.4934, 0.9868, 1)")).toBe("linear(0, 0.5, 1, 1)")
        expect(normalizeLinearEnd("linear(0.1, 0.3, 1)")).toBe("linear(0.3333, 1, 1)")
    })

    it("keeps a percentage stop while scaling", () => {
        expect(normalizeLinearEnd("linear(0, 0.4934 50%, 1)")).toBe("linear(0, 1 50%, 1)")
    })
})
