import { describe, expect, it, vi } from "vitest"
import {
    SCROLL_AREA_INSET_PX,
    SCROLL_AREA_MIN_LEN_PX,
    SCROLL_AREA_RAIL_PX,
    SCROLL_AREA_THUMB_MIN_PX,
    defaultScrollAreaMode,
    parseCssMs,
    parseCssPx,
    scrollDragK,
    scrollGeom,
    type ScrollMetrics,
} from "./geometry"

let base: ScrollMetrics = {
    boxTop: 100,
    boxRight: 400,
    boxHeight: 200,
    boxWidth: 300,
    clientHeight: 200,
    scrollHeight: 1000,
    scrollTop: 0,
    insetTop: 0,
    insetBottom: 0,
    pad: SCROLL_AREA_INSET_PX,
    rail: SCROLL_AREA_RAIL_PX,
    thumbMin: SCROLL_AREA_THUMB_MIN_PX,
}

describe("scrollGeom", () => {
    it("places the rail inside the box with pad and reports overflow", () => {
        let g = scrollGeom(base)
        expect(g.top).toBe(102)
        expect(g.left).toBe(386)
        expect(g.len).toBe(196)
        expect(g.max).toBe(800)
        expect(g.thumbLen).toBeCloseTo(39.2)
        expect(g.thumbOffset).toBe(0)
        expect(g.overflow).toBe(true)
    })

    it("turns overflow off when max is at most 1", () => {
        expect(scrollGeom({ ...base, scrollHeight: 201 }).overflow).toBe(false)
        expect(scrollGeom({ ...base, scrollHeight: 200 }).overflow).toBe(false)
    })

    it("turns overflow off when the rail is too short or the box has no width", () => {
        expect(scrollGeom({ ...base, boxHeight: SCROLL_AREA_MIN_LEN_PX }).overflow).toBe(false)
        expect(scrollGeom({ ...base, boxWidth: 0 }).overflow).toBe(false)
    })

    it("never shrinks the thumb below thumbMin", () => {
        let g = scrollGeom({ ...base, scrollHeight: 20_000 })
        expect(g.thumbLen).toBe(SCROLL_AREA_THUMB_MIN_PX)
        expect(g.overflow).toBe(true)
    })

    it("offsets the thumb at 0, mid, and end", () => {
        let start = scrollGeom(base)
        let mid = scrollGeom({ ...base, scrollTop: 400 })
        let end = scrollGeom({ ...base, scrollTop: 800 })
        expect(start.thumbOffset).toBe(0)
        expect(mid.thumbOffset).toBeCloseTo(78.4)
        expect(end.thumbOffset).toBeCloseTo(156.8)
    })

    it("applies insets to top and length", () => {
        let g = scrollGeom({ ...base, insetTop: 20, insetBottom: 24 })
        expect(g.top).toBe(122)
        expect(g.len).toBe(152)
        expect(g.left).toBe(386)
    })

    it("treats zero scrollHeight as no overflow and a full-length thumb", () => {
        let g = scrollGeom({ ...base, scrollHeight: 0 })
        expect(g.max).toBe(-200)
        expect(g.overflow).toBe(false)
        expect(g.thumbLen).toBe(196)
        expect(g.thumbOffset).toBe(0)
    })
})

describe("parseCssPx", () => {
    it("accepts px and unitless numbers and rejects other units", () => {
        expect(parseCssPx("12px", 0)).toBe(12)
        expect(parseCssPx("12", 0)).toBe(12)
        expect(parseCssPx("2rem", 0)).toBe(0)
        expect(parseCssPx("", 0)).toBe(0)
    })
})

describe("parseCssMs", () => {
    it("accepts ms, seconds, and unitless numbers and rejects other units", () => {
        expect(parseCssMs("900ms", 0)).toBe(900)
        expect(parseCssMs("0.9s", 0)).toBe(900)
        expect(parseCssMs("900", 0)).toBe(900)
        expect(parseCssMs("2rem", 0)).toBe(0)
    })
})

describe("scrollDragK", () => {
    it("maps thumb travel 1:1 onto max scroll", () => {
        let g = scrollGeom(base)
        expect(scrollDragK(g) * (g.len - g.thumbLen)).toBeCloseTo(g.max)
    })
})

describe("defaultScrollAreaMode", () => {
    it("is native on Mac and iOS platforms", () => {
        expect(defaultScrollAreaMode("MacIntel")).toBe("native")
        expect(defaultScrollAreaMode("iPhone")).toBe("native")
        expect(defaultScrollAreaMode("iPod")).toBe("native")
        expect(defaultScrollAreaMode("iPad")).toBe("native")
    })

    it("is overlay on Windows and Linux", () => {
        expect(defaultScrollAreaMode("Win32")).toBe("overlay")
        expect(defaultScrollAreaMode("Linux x86_64")).toBe("overlay")
    })

    it("is native for an iPhone userAgent string", () => {
        expect(
            defaultScrollAreaMode(
                "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
            ),
        ).toBe("native")
    })

    it("uses userAgent when platform is empty", () => {
        vi.stubGlobal("navigator", {
            platform: "",
            userAgent:
                "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
        })
        try {
            expect(defaultScrollAreaMode()).toBe("native")
        } finally {
            vi.unstubAllGlobals()
        }
    })

    it("is native for userAgentData iOS and macOS, overlay for Windows Linux Android", () => {
        expect(defaultScrollAreaMode("iOS")).toBe("native")
        expect(defaultScrollAreaMode("macOS")).toBe("native")
        expect(defaultScrollAreaMode("Windows")).toBe("overlay")
        expect(defaultScrollAreaMode("Linux")).toBe("overlay")
        expect(defaultScrollAreaMode("Android")).toBe("overlay")
    })

    it("reads userAgentData.platform before platform", () => {
        vi.stubGlobal("navigator", {
            userAgentData: { platform: "iOS" },
            platform: "Win32",
            userAgent: "Mozilla/5.0",
        })
        try {
            expect(defaultScrollAreaMode()).toBe("native")
        } finally {
            vi.unstubAllGlobals()
        }
    })
})
