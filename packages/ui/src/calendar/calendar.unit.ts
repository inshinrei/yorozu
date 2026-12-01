import { describe, expect, it, vi } from "vitest"
import { addMonths, createCalendar, dayKey, stepMinutes, withTime } from "./calendar"

const NOW = new Date(2026, 10, 29, 16, 40) // Sun 29 Nov 2026 16:40

function grid(cal: ReturnType<typeof createCalendar>): string[][] {
    return cal.weeks().map((w) => w.map((d) => dayKey(d.date)))
}

describe("createCalendar", () => {
    it("builds a Monday-first 6x7 grid around the focused month", () => {
        let cal = createCalendar({ value: new Date(2026, 11, 3), now: () => NOW })
        let g = grid(cal)
        expect(g).toHaveLength(6)
        expect(g[0]![0]).toBe("2026-11-30")
        expect(cal.weekdays()).toEqual([1, 2, 3, 4, 5, 6, 0])
        let flat = cal.weeks().flat()
        expect(flat.find((d) => d.selected)?.key).toBe("2026-12-03")
        expect(flat.filter((d) => d.inMonth)).toHaveLength(31)
    })

    it("supports a Sunday-first week", () => {
        let cal = createCalendar({ value: new Date(2026, 11, 3), weekStartsOn: 0, now: () => NOW })
        expect(grid(cal)[0]![0]).toBe("2026-11-29")
    })

    it("marks today and disables days before min", () => {
        let cal = createCalendar({ min: NOW, now: () => NOW })
        let flat = cal.weeks().flat()
        expect(flat.find((d) => d.today)?.key).toBe("2026-11-29")
        expect(flat.find((d) => d.key === "2026-11-28")?.disabled).toBe(true)
        expect(flat.find((d) => d.key === "2026-11-29")?.disabled).toBe(false)
    })

    it("refuses to select a disabled day", () => {
        let onChange = vi.fn()
        let cal = createCalendar({ min: NOW, now: () => NOW, onChange })
        expect(cal.select(new Date(2026, 10, 20))).toBe(false)
        expect(cal.state().selected).toBeNull()
        expect(onChange).not.toHaveBeenCalled()
        expect(cal.select(new Date(2026, 11, 3))).toBe(true)
        expect(dayKey(cal.state().selected!)).toBe("2026-12-03")
    })

    it("moves focus with the APG keys and clamps at min", () => {
        let cal = createCalendar({ min: NOW, now: () => NOW })
        cal.key("ArrowLeft")
        expect(dayKey(cal.state().focused)).toBe("2026-11-29")
        cal.key("ArrowRight")
        expect(dayKey(cal.state().focused)).toBe("2026-11-30")
        cal.key("ArrowDown")
        expect(dayKey(cal.state().focused)).toBe("2026-12-07")
        expect(cal.state().month).toBe(11)
        cal.key("Home")
        expect(dayKey(cal.state().focused)).toBe("2026-12-07")
        cal.key("End")
        expect(dayKey(cal.state().focused)).toBe("2026-12-13")
        cal.key("PageDown")
        expect(dayKey(cal.state().focused)).toBe("2027-01-13")
        cal.key("Shift+PageUp")
        expect(dayKey(cal.state().focused)).toBe("2026-11-29")
    })

    it("Enter selects the focused day", () => {
        let cal = createCalendar({ min: NOW, now: () => NOW })
        cal.key("ArrowRight")
        expect(cal.key("Enter")).toBe(true)
        expect(dayKey(cal.state().selected!)).toBe("2026-11-30")
    })

    it("month navigation keeps the day number inside the month", () => {
        let cal = createCalendar({ value: new Date(2027, 0, 31), now: () => NOW })
        cal.nextMonth()
        expect(dayKey(cal.state().focused)).toBe("2027-02-28")
        expect(dayKey(addMonths(new Date(2027, 2, 31), -1))).toBe("2027-02-28")
    })

    it("tightening bounds clears an out-of-range selection", () => {
        let cal = createCalendar({ value: new Date(2026, 11, 3), now: () => NOW })
        cal.setBounds(new Date(2026, 11, 10), null)
        expect(cal.state().selected).toBeNull()
        expect(dayKey(cal.state().focused)).toBe("2026-12-10")
    })

    it("stops emitting after destroy", () => {
        let onChange = vi.fn()
        let cal = createCalendar({ now: () => NOW, onChange })
        cal.destroy()
        cal.key("ArrowRight")
        expect(onChange).not.toHaveBeenCalled()
    })
})

describe("time helpers", () => {
    it("steps and wraps minutes inside a day", () => {
        expect(stepMinutes(23, 55, 5)).toEqual({ hours: 0, minutes: 0 })
        expect(stepMinutes(0, 0, -60)).toEqual({ hours: 23, minutes: 0 })
    })
    it("combines a day with a time", () => {
        expect(withTime(new Date(2026, 11, 3), 9, 0).getTime()).toBe(new Date(2026, 11, 3, 9, 0).getTime())
    })
    it("clear() drops the selection and keeps the visible month", () => {
        let cal = createCalendar({ value: new Date(2026, 11, 3), now: () => new Date(2026, 10, 29) })
        cal.clear()
        expect(cal.state().selected).toBeNull()
        expect(cal.state().month).toBe(11)
        expect(
            cal
                .weeks()
                .flat()
                .some((d) => d.selected),
        ).toBe(false)
    })
})
