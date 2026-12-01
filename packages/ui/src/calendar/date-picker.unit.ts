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
        expect(grid.getAttribute("aria-labelledby")).toBe(title.id)
        let heads = [...grid.querySelectorAll('[role="columnheader"]')].map((h) => h.getAttribute("aria-label"))
        expect(heads[0]).toBe("Monday")
        expect(heads).toHaveLength(7)
        expect(picker.root.querySelectorAll('[role="gridcell"][tabindex="0"]')).toHaveLength(1)
        expect(focused(picker).textContent).toBe("29")
        // November 2026 starts on a Sunday with Monday-first weeks: 6 rows, empty leading cells are hidden from AT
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
        // clamps to min instead of landing on a disabled day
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
})
