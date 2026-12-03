import { describe, expect, it } from "vitest"
import {
    YEARS_PER_PAGE,
    clampMonth,
    clampYear,
    monthDisabledIn,
    monthKey,
    monthRows,
    parseMonthKey,
    stepMonthCursor,
    stepYearCursor,
    viewStepDisabled,
    yearDisabledIn,
    yearRows,
    yearWindowStart,
} from "./views"

let NONE = { min: null, max: null }
let MIN = { min: new Date(2026, 10, 29), max: null }
let BOTH = { min: new Date(2026, 10, 29), max: new Date(2028, 2, 14) }

describe("month keys", () => {
    it("round-trips and rejects junk", () => {
        expect(monthKey(2026, 11)).toBe("2026-12")
        expect(monthKey(5, 0)).toBe("0005-01")
        expect(parseMonthKey("2026-12")).toEqual({ year: 2026, month: 11 })
        expect(parseMonthKey("2026-13")).toBeNull()
        expect(parseMonthKey("26-1")).toBeNull()
    })
})

describe("disabled months and years", () => {
    it("a month is disabled only when it is wholly outside [min, max]", () => {
        expect(monthDisabledIn(2026, 9, MIN)).toBe(true)
        expect(monthDisabledIn(2026, 10, MIN)).toBe(false)
        expect(monthDisabledIn(2027, 0, MIN)).toBe(false)
        expect(monthDisabledIn(2028, 2, BOTH)).toBe(false)
        expect(monthDisabledIn(2028, 3, BOTH)).toBe(true)
        expect(monthDisabledIn(1999, 0, NONE)).toBe(false)
    })

    it("a year is disabled when wholly outside [min, max] or outside 100..9999", () => {
        expect(yearDisabledIn(2025, MIN)).toBe(true)
        expect(yearDisabledIn(2026, MIN)).toBe(false)
        expect(yearDisabledIn(2029, BOTH)).toBe(true)
        expect(yearDisabledIn(0, NONE)).toBe(true)
        expect(yearDisabledIn(99, NONE)).toBe(true)
        expect(yearDisabledIn(100, NONE)).toBe(false)
        expect(yearDisabledIn(10000, NONE)).toBe(true)
    })

    it("min and max in one month leave a single enabled month and year", () => {
        let one = { min: new Date(2026, 11, 3), max: new Date(2026, 11, 20) }
        expect(monthDisabledIn(2026, 10, one)).toBe(true)
        expect(monthDisabledIn(2026, 11, one)).toBe(false)
        expect(monthDisabledIn(2027, 0, one)).toBe(true)
        expect(clampMonth({ year: 2030, month: 2 }, one)).toEqual({ year: 2026, month: 11 })
        expect(clampYear(1990, one)).toBe(2026)
        expect(viewStepDisabled("months", -1, 2026, one)).toBe(true)
        expect(viewStepDisabled("months", 1, 2026, one)).toBe(true)
    })
})

describe("month cursor", () => {
    let c = { year: 2026, month: 11 }

    it("arrows move by month and by row of three, crossing years", () => {
        expect(stepMonthCursor(c, "ArrowLeft", NONE)).toEqual({ year: 2026, month: 10 })
        expect(stepMonthCursor(c, "ArrowRight", NONE)).toEqual({ year: 2027, month: 0 })
        expect(stepMonthCursor(c, "ArrowUp", NONE)).toEqual({ year: 2026, month: 8 })
        expect(stepMonthCursor(c, "ArrowDown", NONE)).toEqual({ year: 2027, month: 2 })
    })

    it("Home and End go to the row ends; Ctrl+Home and Ctrl+End to January and December", () => {
        expect(stepMonthCursor({ year: 2026, month: 4 }, "Home", NONE).month).toBe(3)
        expect(stepMonthCursor({ year: 2026, month: 4 }, "End", NONE).month).toBe(5)
        expect(stepMonthCursor({ year: 2026, month: 4 }, "Ctrl+Home", NONE).month).toBe(0)
        expect(stepMonthCursor({ year: 2026, month: 4 }, "Ctrl+End", NONE).month).toBe(11)
    })

    it("PageUp and PageDown move the year and keep the month", () => {
        expect(stepMonthCursor(c, "PageUp", NONE)).toEqual({ year: 2025, month: 11 })
        expect(stepMonthCursor(c, "PageDown", NONE)).toEqual({ year: 2027, month: 11 })
    })

    it("never lands on a disabled month", () => {
        expect(stepMonthCursor({ year: 2026, month: 10 }, "ArrowLeft", MIN)).toEqual({ year: 2026, month: 10 })
        expect(stepMonthCursor({ year: 2026, month: 10 }, "ArrowUp", MIN)).toEqual({ year: 2026, month: 10 })
        expect(stepMonthCursor({ year: 2026, month: 11 }, "PageUp", MIN)).toEqual({ year: 2026, month: 10 })
        expect(stepMonthCursor({ year: 2028, month: 2 }, "ArrowRight", BOTH)).toEqual({ year: 2028, month: 2 })
        expect(stepMonthCursor({ year: 2028, month: 0 }, "End", BOTH)).toEqual({ year: 2028, month: 2 })
    })
})

describe("year window and cursor", () => {
    it("opens with the cursor in the middle cell and scrolls by whole rows", () => {
        expect(yearWindowStart(2026, null)).toBe(2022)
        expect(yearWindowStart(2026, 2022)).toBe(2022)
        expect(yearWindowStart(2034, 2022)).toBe(2025)
        expect(yearWindowStart(2021, 2022)).toBe(2019)
        expect(yearWindowStart(100, null)).toBe(100)
        expect(yearWindowStart(101, 113)).toBe(101)
        expect(yearWindowStart(9999, null)).toBe(9988)
    })

    it("arrows, rows, Home/End and Page keys", () => {
        let start = 2022
        expect(stepYearCursor(2026, "ArrowRight", start, NONE)).toBe(2027)
        expect(stepYearCursor(2026, "ArrowDown", start, NONE)).toBe(2029)
        expect(stepYearCursor(2026, "ArrowUp", start, NONE)).toBe(2023)
        expect(stepYearCursor(2026, "Home", start, NONE)).toBe(2025)
        expect(stepYearCursor(2026, "End", start, NONE)).toBe(2027)
        expect(stepYearCursor(2026, "Ctrl+Home", start, NONE)).toBe(2022)
        expect(stepYearCursor(2026, "Ctrl+End", start, NONE)).toBe(2033)
        expect(stepYearCursor(2026, "PageDown", start, NONE)).toBe(2026 + YEARS_PER_PAGE)
        expect(stepYearCursor(2026, "PageUp", start, NONE)).toBe(2026 - YEARS_PER_PAGE)
    })

    it("clamps to min and max and never goes below year 100", () => {
        expect(stepYearCursor(2026, "ArrowLeft", 2022, MIN)).toBe(2026)
        expect(stepYearCursor(2026, "PageUp", 2022, MIN)).toBe(2026)
        expect(stepYearCursor(2028, "PageDown", 2022, BOTH)).toBe(2028)
        expect(stepYearCursor(105, "PageUp", 101, NONE)).toBe(100)
    })

    it("page steps are disabled when nothing in the next page is enabled", () => {
        expect(viewStepDisabled("years", -1, 2022, MIN)).toBe(true)
        expect(viewStepDisabled("years", 1, 2022, MIN)).toBe(false)
        expect(viewStepDisabled("years", 1, 2022, BOTH)).toBe(true)
        expect(viewStepDisabled("months", -1, 2026, MIN)).toBe(true)
        expect(viewStepDisabled("months", 1, 2026, MIN)).toBe(false)
    })
})

describe("rows", () => {
    let ctx = { bounds: BOTH, today: new Date(2026, 10, 29), selected: new Date(2027, 5, 10) }

    it("month rows: 4 x 3, flags for today, selected, focused and disabled", () => {
        let rows = monthRows(2026, { year: 2026, month: 11 }, ctx)
        expect(rows).toHaveLength(4)
        expect(rows.every((r) => r.length === 3)).toBe(true)
        let flat = rows.flat()
        expect(flat.filter((m) => m.today).map((m) => m.month)).toEqual([10])
        expect(flat.filter((m) => m.focused).map((m) => m.month)).toEqual([11])
        expect(flat.filter((m) => m.selected)).toHaveLength(0)
        expect(flat.filter((m) => m.disabled).map((m) => m.month)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
        let next = monthRows(2027, { year: 2026, month: 11 }, ctx).flat()
        expect(next.filter((m) => m.selected).map((m) => m.month)).toEqual([5])
        expect(next.every((m) => !m.disabled)).toBe(true)
    })

    it("year rows: 4 x 3 from the start year with the same flags", () => {
        let flat = yearRows(2022, 2026, ctx).flat()
        expect(flat.map((y) => y.year)).toEqual([
            2022, 2023, 2024, 2025, 2026, 2027, 2028, 2029, 2030, 2031, 2032, 2033,
        ])
        expect(flat.filter((y) => y.today).map((y) => y.year)).toEqual([2026])
        expect(flat.filter((y) => y.selected).map((y) => y.year)).toEqual([2027])
        expect(flat.filter((y) => y.focused).map((y) => y.year)).toEqual([2026])
        expect(flat.filter((y) => !y.disabled).map((y) => y.year)).toEqual([2026, 2027, 2028])
    })
})
