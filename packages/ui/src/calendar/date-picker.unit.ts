// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { createDatePicker, type DatePicker } from "./date-picker"

let NOW = new Date(2026, 10, 29, 16, 40)

function key(el: Element, k: string, opts: KeyboardEventInit = {}): void {
    el.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true, ...opts }))
}

function days(p: DatePicker): HTMLElement[] {
    return [...p.root.querySelectorAll<HTMLElement>("[data-yorozu-date-picker-day]:not([data-outside])")]
}

function day(p: DatePicker, d: number): HTMLElement {
    return days(p).find((c) => c.textContent === String(d))!
}

function focused(p: DatePicker): HTMLElement {
    return p.root.querySelector<HTMLElement>('[role="gridcell"][tabindex="0"]')!
}

describe("createDatePicker", () => {
    let host: HTMLElement
    let picker: DatePicker | null = null

    beforeEach(() => {
        host = document.createElement("div")
        document.body.append(host)
    })

    afterEach(() => {
        picker?.destroy()
        picker = null
        host.remove()
    })

    it("renders an ARIA grid: labelled month, weekday headers, one roving tab stop", () => {
        picker = createDatePicker(host, { now: () => NOW, min: NOW, locale: "en-GB" })
        let grid = picker.root.querySelector('[role="grid"]')!
        let title = picker.root.querySelector("[data-yorozu-date-picker-title]")!
        expect(title.textContent).toBe("November 2026")
        expect(grid.getAttribute("aria-labelledby")).toBe(
            picker.root.querySelector("[data-yorozu-date-picker-title-text]")!.id,
        )
        let heads = [...grid.querySelectorAll('[role="columnheader"]')].map((h) => h.getAttribute("aria-label"))
        expect(heads[0]).toBe("Monday")
        expect(heads).toHaveLength(7)
        expect(picker.root.querySelectorAll('[role="gridcell"][tabindex="0"]')).toHaveLength(1)
        expect(focused(picker).textContent).toBe("29")
        expect(grid.querySelectorAll('[role="row"][data-yorozu-date-picker-row]')).toHaveLength(6)
        expect(grid.querySelector("[data-outside]")!.getAttribute("aria-hidden")).toBe("true")
    })

    it("marks today, past days and the selected day", () => {
        picker = createDatePicker(host, { now: () => NOW, min: NOW, value: new Date(2026, 10, 30, 9, 0) })
        expect(day(picker, 29).getAttribute("aria-current")).toBe("date")
        expect(day(picker, 29).getAttribute("aria-label")).toMatch(/today$/)
        expect(day(picker, 28).getAttribute("aria-disabled")).toBe("true")
        expect(day(picker, 28).hasAttribute("data-disabled")).toBe(true)
        expect(day(picker, 30).getAttribute("aria-selected")).toBe("true")
        expect(day(picker, 30).hasAttribute("data-selected")).toBe(true)
        expect(picker.root.querySelector('[data-yorozu-date-picker-nav="prev"]')!.getAttribute("aria-disabled")).toBe(
            "true",
        )
    })

    it("keyboard: arrows move the roving cell, PageDown changes month, Enter selects", () => {
        let onChange = vi.fn()
        picker = createDatePicker(host, { now: () => NOW, min: NOW, onChange, reducedMotion: () => true })
        let grid = picker.root.querySelector("[data-yorozu-date-picker-weeks]")!
        focused(picker).focus()
        key(document.activeElement!, "ArrowRight")
        expect(focused(picker).textContent).toBe("30")
        expect(document.activeElement).toBe(focused(picker))
        key(document.activeElement!, "ArrowDown")
        expect(picker.root.querySelector("[data-yorozu-date-picker-title]")!.textContent).toMatch(/December/)
        expect(focused(picker).textContent).toBe("7")
        key(document.activeElement!, "PageUp")
        expect(focused(picker).textContent).toBe("29")
        key(document.activeElement!, "ArrowLeft")
        expect(focused(picker).textContent).toBe("29")
        key(grid.querySelector('[tabindex="0"]')!, "Enter")
        expect(onChange).toHaveBeenCalledTimes(1)
        expect(picker.value()?.getDate()).toBe(29)
    })

    it("click on a disabled day does nothing; on an enabled day selects it", () => {
        picker = createDatePicker(host, { now: () => NOW, min: NOW })
        day(picker, 10).click()
        expect(picker.value()).toBeNull()
        day(picker, 30).click()
        expect(picker.value()?.getDate()).toBe(30)
    })

    it("without a time row Enter commits the day", () => {
        let onCommit = vi.fn()
        picker = createDatePicker(host, { now: () => NOW, onCommit })
        key(focused(picker), "Enter")
        expect(onCommit).toHaveBeenCalledWith(new Date(2026, 10, 29))
    })

    it("optional time row: spinbuttons, step, digits, quick chips, Enter commits", () => {
        let onCommit = vi.fn()
        picker = createDatePicker(host, {
            now: () => NOW,
            min: NOW,
            value: new Date(2026, 10, 30, 9, 0),
            time: { step: 15 },
            onCommit,
        })
        let [h, m] = [...picker.root.querySelectorAll<HTMLElement>('[role="spinbutton"]')]
        expect(h!.getAttribute("aria-valuenow")).toBe("9")
        key(h!, "ArrowUp")
        expect(h!.getAttribute("aria-valuetext")).toBe("10")
        key(m!, "ArrowUp")
        expect(m!.getAttribute("aria-valuenow")).toBe("15")
        key(m!, "ArrowDown")
        key(m!, "ArrowDown")
        expect(m!.getAttribute("aria-valuenow")).toBe("45")
        key(h!, "1")
        key(h!, "8")
        expect(h!.textContent).toBe("18")
        let chips = [...picker.root.querySelectorAll<HTMLButtonElement>("[data-yorozu-date-picker-chip]")]
        expect(chips.map((c) => c.textContent)).toEqual(["09:00", "13:00", "18:00"])
        chips[1]!.click()
        expect(chips[1]!.getAttribute("aria-pressed")).toBe("true")
        expect(picker.value()).toEqual(new Date(2026, 10, 30, 13, 0))
        key(m!, "Enter")
        expect(onCommit).toHaveBeenCalledWith(new Date(2026, 10, 30, 13, 0))
    })

    it("time before min shows an error line and blocks commit", () => {
        let onCommit = vi.fn()
        picker = createDatePicker(host, {
            now: () => NOW,
            min: NOW,
            value: new Date(2026, 10, 29, 9, 0),
            time: true,
            onCommit,
            locale: "en-GB",
        })
        let sum = picker.root.querySelector("[data-yorozu-date-picker-summary]")!
        expect(picker.error()).toMatch(/^Pick a time after/)
        expect(sum.hasAttribute("data-error")).toBe(true)
        expect(picker.root.hasAttribute("data-invalid")).toBe(true)
        key(picker.root.querySelector('[role="spinbutton"]')!, "Enter")
        expect(onCommit).not.toHaveBeenCalled()
        picker.root.querySelectorAll<HTMLButtonElement>("[data-yorozu-date-picker-chip]")[2]!.click()
        expect(picker.error()).toBeNull()
        expect(sum.hasAttribute("data-error")).toBe(false)
    })

    it("theme option pins data-theme; size touch; setValue(null) clears", () => {
        picker = createDatePicker(host, { now: () => NOW, theme: "dark", size: "touch", value: NOW })
        expect(picker.root.getAttribute("data-theme")).toBe("dark")
        expect(picker.root.getAttribute("data-size")).toBe("touch")
        picker.setValue(null)
        expect(picker.value()).toBeNull()
        expect(picker.root.querySelector("[data-selected]")).toBeNull()
    })

    it("month change animates under full motion and is instant under reduced motion", () => {
        let animate = vi.fn(() => ({ onfinish: null }) as unknown as Animation)
        let proto = HTMLElement.prototype as unknown as { animate?: unknown }
        let had = proto.animate
        proto.animate = animate
        try {
            let reduced = false
            picker = createDatePicker(host, { now: () => NOW, reducedMotion: () => reduced })
            ;(picker.root.querySelector('[data-yorozu-date-picker-nav="next"]') as HTMLButtonElement).click()
            expect(animate).toHaveBeenCalled()
            expect(picker.root.getAttribute("data-yorozu-date-picker-switch")).toBe("next")
            animate.mockClear()
            reduced = true
            ;(picker.root.querySelector('[data-yorozu-date-picker-nav="prev"]') as HTMLButtonElement).click()
            expect(animate).not.toHaveBeenCalled()
        } finally {
            proto.animate = had
        }
    })

    it("destroy removes the markup and listeners", () => {
        let onChange = vi.fn()
        picker = createDatePicker(host, { now: () => NOW, onChange })
        let cell = day(picker, 30)
        picker.destroy()
        cell.click()
        expect(onChange).not.toHaveBeenCalled()
        expect(host.children).toHaveLength(0)
        picker = null
    })

    describe("month and year views", () => {
        let titleBtn = (p: DatePicker): HTMLButtonElement =>
            p.root.querySelector<HTMLButtonElement>("button[data-yorozu-date-picker-title]")!
        let titleText = (p: DatePicker): string =>
            p.root.querySelector("[data-yorozu-date-picker-title-text]")!.textContent ?? ""
        let panelOf = (p: DatePicker): HTMLElement => p.root.querySelector("[data-yorozu-date-picker-views]")!
        let current = (p: DatePicker): HTMLElement =>
            p.root.querySelector<HTMLElement>('[data-yorozu-date-picker-views] [role="gridcell"][tabindex="0"]')!
        let months = (p: DatePicker): HTMLElement[] => [
            ...p.root.querySelectorAll<HTMLElement>("[data-yorozu-date-picker-month]"),
        ]
        let years = (p: DatePicker): HTMLElement[] => [
            ...p.root.querySelectorAll<HTMLElement>("[data-yorozu-date-picker-year]"),
        ]
        let nav = (p: DatePicker, dir: "prev" | "next"): HTMLButtonElement =>
            p.root.querySelector<HTMLButtonElement>(`[data-yorozu-date-picker-nav="${dir}"]`)!
        let mk = (extra: Partial<Parameters<typeof createDatePicker>[1]> = {}): DatePicker =>
            createDatePicker(host, { now: () => NOW, min: NOW, locale: "en-GB", reducedMotion: () => true, ...extra })

        it("the title is a button with aria-expanded; the grid is named by the title text", () => {
            picker = mk()
            let b = titleBtn(picker)
            expect(b.getAttribute("aria-expanded")).toBe("false")
            expect(b.getAttribute("aria-label")).toBe("November 2026, choose month and year")
            expect(b.getAttribute("aria-controls")).toBe(panelOf(picker).id)
            expect(panelOf(picker).hidden).toBe(true)
            expect(titleText(picker)).toBe("November 2026")
        })

        it("click opens the month grid: 12 cells, focus on the shown month, day grid inert, year in the title", () => {
            let onViewChange = vi.fn()
            picker = mk({ onViewChange })
            titleBtn(picker).click()
            expect(picker.view()).toBe("months")
            expect(titleBtn(picker).getAttribute("aria-expanded")).toBe("true")
            expect(titleBtn(picker).getAttribute("aria-label")).toBe("2026, choose year")
            expect(titleText(picker)).toBe("2026")
            expect(panelOf(picker).hidden).toBe(false)
            expect(months(picker)).toHaveLength(12)
            expect(months(picker).map((c) => c.textContent)[0]).toBe("Jan")
            expect(picker.root.querySelector("[data-yorozu-date-picker-grid]")!.hasAttribute("inert")).toBe(true)
            expect(current(picker).getAttribute("data-yorozu-date-picker-month")).toBe("2026-11")
            expect(document.activeElement).toBe(current(picker))
            expect(nav(picker, "prev").getAttribute("aria-label")).toBe("Previous year")
            expect(onViewChange).toHaveBeenCalledWith("months")
        })

        it("months: today and selected are marked, past months are disabled, clicking one does nothing", () => {
            picker = mk({ value: new Date(2026, 11, 3, 9, 0) })
            titleBtn(picker).click()
            let cells = months(picker)
            expect(cells[10]!.getAttribute("aria-current")).toBe("date")
            expect(cells[10]!.getAttribute("aria-label")).toBe("November 2026, this month")
            expect(cells[11]!.getAttribute("aria-selected")).toBe("true")
            expect(cells[11]!.hasAttribute("data-selected")).toBe(true)
            expect(cells[9]!.getAttribute("aria-disabled")).toBe("true")
            cells[9]!.click()
            expect(picker.view()).toBe("months")
            expect(nav(picker, "prev").getAttribute("aria-disabled")).toBe("true")
            expect(nav(picker, "next").getAttribute("aria-disabled")).toBe("false")
        })

        it("choosing a month returns to the day view on that month and focuses a day", () => {
            picker = mk()
            titleBtn(picker).click()
            months(picker)[11]!.click()
            expect(picker.view()).toBe("days")
            expect(titleBtn(picker).getAttribute("aria-expanded")).toBe("false")
            expect(panelOf(picker).hidden).toBe(true)
            expect(titleText(picker)).toBe("December 2026")
            expect(document.activeElement).toBe(focused(picker))
            expect(focused(picker).textContent).toBe("29")
        })

        it("the year steppers move the grid by a year; keyboard picks a month in another year", () => {
            picker = mk()
            titleBtn(picker).click()
            nav(picker, "next").click()
            expect(titleText(picker)).toBe("2027")
            expect(months(picker).every((c) => !c.hasAttribute("data-disabled"))).toBe(true)
            current(picker).focus()
            key(document.activeElement!, "ArrowDown")
            expect(current(picker).getAttribute("data-yorozu-date-picker-month")).toBe("2028-02")
            expect(titleText(picker)).toBe("2028")
            key(document.activeElement!, "ArrowRight")
            expect(current(picker).getAttribute("data-yorozu-date-picker-month")).toBe("2028-03")
            key(document.activeElement!, "PageUp")
            expect(titleText(picker)).toBe("2027")
            expect(current(picker).getAttribute("data-yorozu-date-picker-month")).toBe("2027-03")
            key(document.activeElement!, "Enter")
            expect(picker.view()).toBe("days")
            expect(titleText(picker)).toBe("March 2027")
        })

        it("Escape steps up one view, focuses the title button and stops propagation only when it acted", () => {
            let onKey = vi.fn()
            host.addEventListener("keydown", onKey)
            picker = mk()
            titleBtn(picker).click()
            titleBtn(picker).click()
            expect(picker.view()).toBe("years")
            key(document.activeElement!, "Escape")
            expect(picker.view()).toBe("months")
            expect(document.activeElement).toBe(titleBtn(picker))
            key(document.activeElement!, "Escape")
            expect(picker.view()).toBe("days")
            expect(onKey).not.toHaveBeenCalled()
            key(document.activeElement!, "Escape")
            expect(onKey).toHaveBeenCalledTimes(1)
            host.removeEventListener("keydown", onKey)
        })

        it("year view: 12 years, past years disabled, 12-year steppers, Page keys, choose returns to months", () => {
            picker = mk({ value: new Date(2027, 5, 1, 9, 0) })
            titleBtn(picker).click()
            titleBtn(picker).click()
            expect(titleBtn(picker).getAttribute("aria-label")).toBe("2023 to 2034, back to months")
            expect(titleText(picker)).toBe("2023 \u2013 2034")
            expect(years(picker)).toHaveLength(12)
            expect(
                years(picker)
                    .filter((c) => c.hasAttribute("data-disabled"))
                    .map((c) => c.textContent),
            ).toEqual(["2023", "2024", "2025"])
            expect(years(picker)[3]!.getAttribute("aria-current")).toBe("date")
            expect(years(picker)[4]!.getAttribute("aria-selected")).toBe("true")
            expect(nav(picker, "prev").getAttribute("aria-disabled")).toBe("true")
            expect(nav(picker, "prev").getAttribute("aria-label")).toBe("Previous 12 years")
            nav(picker, "next").click()
            expect(titleText(picker)).toBe("2035 \u2013 2046")
            current(picker).focus()
            key(document.activeElement!, "PageUp")
            expect(titleText(picker)).toBe("2023 \u2013 2034")
            expect(current(picker).textContent).toBe("2027")
            key(document.activeElement!, "ArrowRight")
            key(document.activeElement!, "Enter")
            expect(picker.view()).toBe("months")
            expect(titleText(picker)).toBe("2028")
            expect(current(picker).getAttribute("data-yorozu-date-picker-month")).toBe("2028-06")
        })

        it("keyboard in the year grid keeps a focusable cell down to the first year page", () => {
            picker = mk({ min: null })
            titleBtn(picker).click()
            titleBtn(picker).click()
            current(picker).focus()
            for (let i = 0; i < 200; i++) key(document.activeElement!, "PageUp")
            expect(titleText(picker)).toBe("100 \u2013 111")
            expect(current(picker).textContent).toBe("100")
            expect(document.activeElement).toBe(current(picker))
        })

        it("max disables later months and years", () => {
            picker = mk({ max: new Date(2028, 2, 14) })
            titleBtn(picker).click()
            nav(picker, "next").click()
            nav(picker, "next").click()
            expect(titleText(picker)).toBe("2028")
            expect(months(picker).filter((c) => c.hasAttribute("data-disabled"))).toHaveLength(9)
            expect(nav(picker, "next").getAttribute("aria-disabled")).toBe("true")
            nav(picker, "next").click()
            expect(titleText(picker)).toBe("2028")
        })

        it("views: ['days'] keeps the plain title and no panel", () => {
            picker = mk({ views: ["days"] })
            let t = picker.root.querySelector("[data-yorozu-date-picker-title]")!
            expect(t.tagName).toBe("DIV")
            expect(panelOf(picker)).toBeNull()
            expect(picker.root.querySelector("[data-yorozu-date-picker-body]")).toBeNull()
            expect(t.querySelector("[aria-live]")).not.toBeNull()
            picker.setView("months")
            expect(picker.view()).toBe("days")
        })

        it("views: ['days', 'months'] has no year grid; the title closes the months", () => {
            picker = mk({ views: ["days", "months"] })
            titleBtn(picker).click()
            expect(titleBtn(picker).getAttribute("aria-label")).toBe("2026, back to calendar")
            titleBtn(picker).click()
            expect(picker.view()).toBe("days")
            picker.setView("years")
            expect(picker.view()).toBe("days")
        })

        it("initialView, setView, setValue and showMonth", () => {
            picker = mk({ initialView: "months" })
            expect(picker.view()).toBe("months")
            expect(panelOf(picker).hidden).toBe(false)
            picker.setView("years")
            expect(picker.view()).toBe("years")
            picker.setValue(new Date(2027, 0, 5, 9, 0))
            expect(picker.view()).toBe("days")
            expect(titleText(picker)).toBe("January 2027")
            picker.setView("months")
            picker.showMonth(2028, 4)
            expect(picker.view()).toBe("days")
            expect(titleText(picker)).toBe("May 2028")
        })

        it("full motion animates the zoom with the old view kept underneath; reduced motion only fades", () => {
            let calls: { keyframes: Keyframe[]; options: KeyframeAnimationOptions }[] = []
            let animate = vi.fn((keyframes: Keyframe[], options: KeyframeAnimationOptions) => {
                calls.push({ keyframes, options })
                return { onfinish: null, oncancel: null, cancel: vi.fn() } as unknown as Animation
            })
            let proto = HTMLElement.prototype as unknown as { animate?: unknown }
            let had = proto.animate
            proto.animate = animate
            try {
                let reduced = false
                picker = mk({ reducedMotion: () => reduced })
                titleBtn(picker).click()
                expect(picker.root.querySelector("[data-yorozu-date-picker-grid][data-leaving]")).not.toBeNull()
                expect(picker.root.getAttribute("data-yorozu-date-picker-zoom")).toBe("out")
                let incoming = calls.find((c) =>
                    (c.keyframes[0] as { transform?: string }).transform?.startsWith("scale"),
                )
                expect(incoming).toBeDefined()
                expect(incoming!.options.duration).toBe(220)
                calls.length = 0
                reduced = true
                key(document.activeElement!, "Escape")
                let fade = calls.filter((c) => c.options.duration === 150)
                expect(fade.length).toBeGreaterThanOrEqual(2)
                let moved = fade.flatMap((c) => c.keyframes).filter((k) => "transform" in k)
                expect(moved.length).toBeGreaterThanOrEqual(4)
                expect(moved.every((k) => k.transform === "none")).toBe(true)
            } finally {
                proto.animate = had
            }
        })

        it("locale and labels: German names, overridable strings", () => {
            picker = mk({ locale: "de-DE", labels: { chooseMonth: () => "Monat wählen" } })
            expect(titleBtn(picker).getAttribute("aria-label")).toBe("Monat wählen")
            titleBtn(picker).click()
            expect(months(picker)[2]!.textContent).toBe(
                new Intl.DateTimeFormat("de-DE", { month: "short" }).format(new Date(2026, 2, 1)),
            )
            expect(months(picker)[2]!.getAttribute("aria-label")).toBe("März 2026")
        })

        it("destroy removes the markup and listeners", () => {
            picker = mk()
            let b = titleBtn(picker)
            picker.destroy()
            b.click()
            expect(host.children).toHaveLength(0)
            picker = null
        })
    })
})
