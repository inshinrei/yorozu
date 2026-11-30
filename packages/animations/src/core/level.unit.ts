import { afterEach, describe, expect, it, vi } from "vitest"
import {
    ANIMATION_LEVELS,
    DEFAULT_ANIMATION_LEVEL,
    canAnimate,
    canAnimateFull,
    cycleAnimationLevel,
    defaultAnimationLevel,
    defaultLevel,
    setLevelSource,
    isAnimationLevel,
    parseAnimationLevel,
    pickAnimationLevelFromRatio,
    stepAnimationLevel,
} from "./level"
import type { AnimationLevel } from "./level"

describe("animation level", () => {
    it("lists low, med, high in that order", () => {
        expect(ANIMATION_LEVELS).toEqual(["low", "med", "high"])
    })

    it("defaults to high", () => {
        expect(DEFAULT_ANIMATION_LEVEL).toBe("high")
    })

    it("isAnimationLevel accepts only the three levels", () => {
        expect(isAnimationLevel("low")).toBe(true)
        expect(isAnimationLevel("med")).toBe(true)
        expect(isAnimationLevel("high")).toBe(true)
        expect(isAnimationLevel("off")).toBe(false)
        expect(isAnimationLevel(2)).toBe(false)
        expect(isAnimationLevel(null)).toBe(false)
    })

    it("parseAnimationLevel trims and lowercases", () => {
        expect(parseAnimationLevel(" MED ")).toBe("med")
        expect(parseAnimationLevel("High")).toBe("high")
        expect(parseAnimationLevel("nope")).toBeNull()
        expect(parseAnimationLevel(1)).toBeNull()
    })

    it("defaultAnimationLevel seeds med when reduced, else high", () => {
        expect(defaultAnimationLevel(true)).toBe("med")
        expect(defaultAnimationLevel(false)).toBe("high")
    })

    it("cycleAnimationLevel walks low → med → high → low", () => {
        expect(cycleAnimationLevel("low")).toBe("med")
        expect(cycleAnimationLevel("med")).toBe("high")
        expect(cycleAnimationLevel("high")).toBe("low")
    })

    it("canAnimate is false only for low", () => {
        expect(canAnimate("low")).toBe(false)
        expect(canAnimate("med")).toBe(true)
        expect(canAnimate("high")).toBe(true)
    })

    it("canAnimateFull is true only for high", () => {
        expect(canAnimateFull("low")).toBe(false)
        expect(canAnimateFull("med")).toBe(false)
        expect(canAnimateFull("high")).toBe(true)
    })

    it("pickAnimationLevelFromRatio splits the track into thirds", () => {
        expect(pickAnimationLevelFromRatio(0)).toBe("low")
        expect(pickAnimationLevelFromRatio(0.32)).toBe("low")
        expect(pickAnimationLevelFromRatio(1 / 3)).toBe("med")
        expect(pickAnimationLevelFromRatio(0.65)).toBe("med")
        expect(pickAnimationLevelFromRatio(2 / 3)).toBe("high")
        expect(pickAnimationLevelFromRatio(1)).toBe("high")
    })

    it("stepAnimationLevel clamps at the ends", () => {
        expect(stepAnimationLevel("low", 1)).toBe("med")
        expect(stepAnimationLevel("med", 1)).toBe("high")
        expect(stepAnimationLevel("high", 1)).toBe("high")
        expect(stepAnimationLevel("high", -1)).toBe("med")
        expect(stepAnimationLevel("low", -1)).toBe("low")
        expect(stepAnimationLevel("med", -2)).toBe("low")
    })
})

describe("defaultLevel", () => {
    afterEach(() => {
        setLevelSource(null)
        vi.unstubAllGlobals()
    })

    it("is med when reduced, high otherwise, and high when matchMedia is missing", () => {
        vi.stubGlobal("window", {
            matchMedia: (q: string) => ({ matches: q === "(prefers-reduced-motion: reduce)" }),
        })
        expect(defaultLevel()).toBe("med")

        vi.stubGlobal("window", {
            matchMedia: () => ({ matches: false }),
        })
        expect(defaultLevel()).toBe("high")

        vi.stubGlobal("window", {})
        expect(defaultLevel()).toBe("high")
    })

    it("uses a high source over OS reduce, a med source over OS full, then the OS after null", () => {
        vi.stubGlobal("window", {
            matchMedia: (q: string) => ({ matches: q === "(prefers-reduced-motion: reduce)" }),
        })
        setLevelSource(() => "high")
        expect(defaultLevel()).toBe("high")

        vi.stubGlobal("window", {
            matchMedia: () => ({ matches: false }),
        })
        setLevelSource(() => "med")
        expect(defaultLevel()).toBe("med")

        setLevelSource(null)
        expect(defaultLevel()).toBe("high")

        vi.stubGlobal("window", {
            matchMedia: (q: string) => ({ matches: q === "(prefers-reduced-motion: reduce)" }),
        })
        expect(defaultLevel()).toBe("med")
    })

    it("treats a null source return as the OS and reads the callback again on the next call", () => {
        vi.stubGlobal("window", {
            matchMedia: () => ({ matches: false }),
        })
        let level: AnimationLevel | null = null
        setLevelSource(() => level)
        expect(defaultLevel()).toBe("high")
        level = "med"
        expect(defaultLevel()).toBe("med")
        level = "high"
        vi.stubGlobal("window", {
            matchMedia: (q: string) => ({ matches: q === "(prefers-reduced-motion: reduce)" }),
        })
        expect(defaultLevel()).toBe("high")
    })

    it("returns the source without matchMedia, including when window is missing", () => {
        vi.stubGlobal("window", {
            matchMedia: () => {
                throw new Error("matchMedia")
            },
        })
        setLevelSource(() => "med")
        expect(defaultLevel()).toBe("med")

        vi.stubGlobal("window", undefined)
        expect(defaultLevel()).toBe("med")
        setLevelSource(null)
        expect(defaultLevel()).toBe("high")
    })
})
