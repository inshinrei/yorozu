import { describe, expect, it } from "vitest"
import { computeIslandWidth, ISLAND_REST_PX } from "./width"

function rect(left: number): DOMRect {
    return {
        left,
        top: 0,
        right: left + 34,
        bottom: 34,
        width: 34,
        height: 34,
        x: left,
        y: 0,
        toJSON() {},
    }
}

describe("computeIslandWidth", () => {
    it("clamps to maxWidth", () => {
        expect(
            computeIslandWidth({
                anchor: rect(20),
                maxWidth: 560,
                viewportWidth: 1200,
            }),
        ).toBe(560)
    })

    it("shrinks near the right edge", () => {
        expect(
            computeIslandWidth({
                anchor: rect(900),
                maxWidth: 560,
                viewportWidth: 1000,
                marginPx: 16,
            }),
        ).toBe(84)
    })

    it("uses marginPx 16 by default", () => {
        expect(
            computeIslandWidth({
                anchor: rect(100),
                maxWidth: 560,
                viewportWidth: 200,
            }),
        ).toBe(84)
    })

    it("floors at rest size", () => {
        expect(ISLAND_REST_PX).toBe(40)
        expect(
            computeIslandWidth({
                anchor: rect(90),
                maxWidth: 560,
                viewportWidth: 100,
                marginPx: 16,
            }),
        ).toBe(40)
    })
})
