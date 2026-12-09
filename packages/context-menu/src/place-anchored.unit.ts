// @vitest-environment jsdom
import { describe, expect, it } from "vitest"
import { ANCHORED_MARGIN_PX, placeAnchored, type AnchorRect } from "./place-anchored"

function anchor(top: number, left: number, right: number, bottom: number): AnchorRect {
    return { top, left, right, bottom }
}

describe("placeAnchored", () => {
    let viewport = { width: 400, height: 300 }

    it("centers below the anchor by default", () => {
        expect(ANCHORED_MARGIN_PX).toBe(8)
        let out = placeAnchored(anchor(40, 180, 220, 80), { width: 120, height: 80 }, { viewport })
        expect(out).toEqual({
            top: 88,
            left: 140,
            side: "below",
            originX: 60,
            origin: "60px 0",
        })
    })

    it("flips below to above when only above fits", () => {
        let out = placeAnchored(
            anchor(250, 180, 220, 290),
            { width: 120, height: 80 },
            {
                side: "below",
                viewport,
            },
        )
        expect(out.side).toBe("above")
        expect(out.top).toBe(162)
        expect(out.left).toBe(140)
        expect(out.origin).toBe("60px 100%")
        expect(out.originX).toBe(60)
    })

    it("flips above to below when only below fits", () => {
        let out = placeAnchored(
            anchor(10, 180, 220, 30),
            { width: 120, height: 80 },
            {
                side: "above",
                viewport,
            },
        )
        expect(out.side).toBe("below")
        expect(out.top).toBe(38)
        expect(out.origin).toBe("60px 0")
    })

    it("keeps the requested side when both sides fit", () => {
        let out = placeAnchored(
            anchor(140, 180, 220, 180),
            { width: 120, height: 40 },
            {
                side: "above",
                viewport,
            },
        )
        expect(out.side).toBe("above")
        expect(out.top).toBe(92)
    })

    it("keeps an exact fit on the requested side", () => {
        let below = placeAnchored(
            anchor(40, 180, 220, 204),
            { width: 120, height: 80 },
            {
                side: "below",
                viewport,
            },
        )
        expect(below.side).toBe("below")
        expect(below.top).toBe(212)

        let above = placeAnchored(
            anchor(96, 180, 220, 120),
            { width: 120, height: 80 },
            {
                side: "above",
                viewport,
            },
        )
        expect(above.side).toBe("above")
        expect(above.top).toBe(8)
    })

    it("keeps the requested side and does not clamp top when neither side fits", () => {
        let out = placeAnchored(
            anchor(250, 180, 220, 290),
            { width: 120, height: 400 },
            {
                side: "below",
                viewport,
            },
        )
        expect(out.side).toBe("below")
        expect(out.top).toBe(298)
    })

    it("aligns start and end to the anchor edges", () => {
        let start = placeAnchored(
            anchor(40, 180, 220, 80),
            { width: 30, height: 40 },
            {
                align: "start",
                viewport,
            },
        )
        expect(start.left).toBe(180)

        let end = placeAnchored(
            anchor(40, 180, 220, 80),
            { width: 30, height: 40 },
            {
                align: "end",
                viewport,
            },
        )
        expect(end.left).toBe(190)
    })

    it("uses a zero inset when the panel is narrower than 16", () => {
        let out = placeAnchored(anchor(40, 98, 102, 80), { width: 10, height: 20 }, { viewport })
        expect(out.left).toBe(95)
        expect(out.originX).toBe(5)
        expect(out.origin).toBe("5px 0")
    })

    it("clamps left to the viewport margin", () => {
        let out = placeAnchored(anchor(40, 350, 390, 80), { width: 200, height: 40 }, { viewport })
        expect(out.left).toBe(192)
    })

    it("keeps left at the margin when the panel is wider than the viewport", () => {
        let out = placeAnchored(anchor(40, 180, 220, 80), { width: 500, height: 40 }, { viewport })
        expect(out.left).toBe(ANCHORED_MARGIN_PX)
    })

    it("yields originX 0 when the panel width is 0", () => {
        let out = placeAnchored(
            anchor(40, 180, 220, 80),
            { width: 0, height: 20 },
            {
                align: "start",
                viewport,
            },
        )
        expect(out.left).toBe(180)
        expect(out.originX).toBe(0)
        expect(out.origin).toBe("0px 0")
    })

    it("uses gapPx and marginPx when they are passed", () => {
        let out = placeAnchored(
            anchor(40, 180, 220, 80),
            { width: 120, height: 80 },
            {
                gapPx: 4,
                marginPx: 0,
                viewport,
            },
        )
        expect(out.top).toBe(84)
        expect(out.left).toBe(140)
    })

    it("reads a stubbed window when viewport is omitted", () => {
        let innerWidth = Object.getOwnPropertyDescriptor(window, "innerWidth")
        let innerHeight = Object.getOwnPropertyDescriptor(window, "innerHeight")
        Object.defineProperty(window, "innerWidth", { configurable: true, value: 400 })
        Object.defineProperty(window, "innerHeight", { configurable: true, value: 300 })
        try {
            let out = placeAnchored(anchor(40, 180, 220, 80), { width: 120, height: 80 })
            expect(out.top).toBe(88)
            expect(out.left).toBe(140)
            expect(out.side).toBe("below")
            expect(out.origin).toBe("60px 0")
        } finally {
            if (innerWidth) Object.defineProperty(window, "innerWidth", innerWidth)
            if (innerHeight) Object.defineProperty(window, "innerHeight", innerHeight)
        }
    })

    it("does not read window when viewport is passed", () => {
        let innerWidth = Object.getOwnPropertyDescriptor(window, "innerWidth")
        let innerHeight = Object.getOwnPropertyDescriptor(window, "innerHeight")
        Object.defineProperty(window, "innerWidth", {
            configurable: true,
            get() {
                throw new Error("innerWidth")
            },
        })
        Object.defineProperty(window, "innerHeight", {
            configurable: true,
            get() {
                throw new Error("innerHeight")
            },
        })
        try {
            let out = placeAnchored(anchor(40, 180, 220, 80), { width: 120, height: 80 }, { viewport })
            expect(out.top).toBe(88)
            expect(out.left).toBe(140)
        } finally {
            if (innerWidth) Object.defineProperty(window, "innerWidth", innerWidth)
            if (innerHeight) Object.defineProperty(window, "innerHeight", innerHeight)
        }
    })
})
