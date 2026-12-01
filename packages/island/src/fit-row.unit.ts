import { describe, expect, it } from "vitest"
import { fitRow } from "./fit-row"

describe("fitRow", () => {
    it("shows everything when it fits, with no overflow tile", () => {
        expect(fitRow({ widths: [64, 64, 64], available: 200, gap: 4, overflow: 64 })).toEqual({
            visible: 3,
            hidden: 0,
            used: 200,
        })
    })

    it("reserves room for the +N tile and drops items from the end", () => {
        // 5 tiles of 64 + gaps 4 = 336 > 300; 3 tiles (200) + gap + 64 = 268 fits, 4 tiles (268) + 4 + 64 = 336 doesn't
        let r = fitRow({ widths: [64, 64, 64, 64, 64], available: 300, gap: 4, overflow: 64 })
        expect(r).toEqual({ visible: 3, hidden: 2, used: 268 })
    })

    it("handles variable widths (thumb tiles and file chips)", () => {
        let r = fitRow({ widths: [64, 180, 64, 180, 64], available: 360, gap: 6, overflow: 48 })
        expect(r.visible).toBe(2)
        expect(r.hidden).toBe(3)
        expect(r.used).toBeLessThanOrEqual(360)
    })

    it("sizes the overflow tile by hidden count", () => {
        let widths = Array.from({ length: 14 }, () => 40)
        let r = fitRow({ widths, available: 200, gap: 0, overflow: (h) => (h >= 10 ? 52 : 40) })
        // 3 * 40 + 52 (+11) = 172 fits; 4 * 40 + 52 (+10) = 212 doesn't
        expect(r).toEqual({ visible: 3, hidden: 11, used: 172 })
    })

    it("respects minVisible, and collapses to only +N when nothing fits", () => {
        expect(fitRow({ widths: [100, 100], available: 60, overflow: 40 })).toEqual({ visible: 0, hidden: 2, used: 40 })
        expect(fitRow({ widths: [100, 100], available: 60, overflow: 40, minVisible: 1 }).visible).toBe(1)
    })

    it("treats empty rows and negative inputs safely", () => {
        expect(fitRow({ widths: [], available: 100, overflow: 40 })).toEqual({ visible: 0, hidden: 0, used: 0 })
        expect(fitRow({ widths: [10], available: -5, gap: -3, overflow: 40 }).hidden).toBe(1)
    })
})
