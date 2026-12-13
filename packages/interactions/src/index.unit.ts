import { describe, expect, it } from "vitest"
import { createEdgeAutoScroll, edgeDelta1d } from "./index"

describe("@yorozu/interactions", () => {
    it("exports the edge curve and the auto-scroll loop", () => {
        expect(typeof edgeDelta1d).toBe("function")
        expect(typeof createEdgeAutoScroll).toBe("function")
        expect(edgeDelta1d(250, { start: 100, end: 400 }, 60, 18, "stop")).toBe(0)
    })
})
