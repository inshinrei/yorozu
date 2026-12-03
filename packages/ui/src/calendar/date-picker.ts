import {
    createCalendar,
    startOfDay,
    withTime,
    type Calendar,
    type CalendarKey,
    type CalendarWeekStart,
} from "./calendar"
import {
    DATE_PICKER_VIEWS,
    YEARS_PER_PAGE,
    clampMonth,
    clampYear,
    monthRows,
    parseMonthKey,
    stepMonthCursor,
    stepYearCursor,
    viewStepDisabled,
    yearRows,
    yearWindowStart,
    type DatePickerView,
    type MonthCursor,
    type ViewKey,
} from "./views"

export type { DatePickerView } from "./views"

export type DatePickerTimeOpts = {
    step?: number
    quick?: readonly string[]
    initial?: string
}

export type DatePickerLabels = {
    prevMonth: string
    nextMonth: string
    time: string
    hours: string
    minutes: string
    quickTimes: string
    month: (year: number, month: number) => string
    weekday: (day: number) => { short: string; long: string }
    day: (date: Date, flags: { today: boolean }) => string
    summary: (value: Date | null, withTime: boolean) => string
    beforeMin: (min: Date, withTime: boolean) => string
    afterMax: (max: Date, withTime: boolean) => string
    prevYear: string
    nextYear: string
    prevYears: string
    nextYears: string
    year: (year: number) => string
    yearRange: (from: number, to: number) => string
    monthName: (month: number) => { short: string; long: string }
    chooseMonth: (year: number, month: number) => string
    chooseYear: (year: number) => string
    backToMonths: (from: number, to: number) => string
    backToDays: (year: number) => string
    monthsOf: (year: number) => string
    yearsFrom: (from: number, to: number) => string
    monthCell: (year: number, month: number, flags: { today: boolean }) => string
    yearCell: (year: number, flags: { today: boolean }) => string
}

export type DatePickerChangeReason = "day" | "time" | "quick" | "set"

export type DatePickerConfig = {
    value?: Date | null
    min?: Date | null
    max?: Date | null
    weekStartsOn?: CalendarWeekStart
    now?: () => Date
    locale?: string
    time?: boolean | DatePickerTimeOpts
    labels?: Partial<DatePickerLabels>
    theme?: "auto" | "light" | "dark"
    size?: "compact" | "touch"
    reducedMotion?: () => boolean
    ariaLabel?: string
    views?: readonly DatePickerView[]
    initialView?: DatePickerView
    onViewChange?: (view: DatePickerView) => void
    onChange?: (value: Date | null, reason: DatePickerChangeReason) => void
    onCommit?: (value: Date) => void
}

export type DatePicker = {
    root: HTMLElement
    calendar: Calendar
    value(): Date | null
    error(): string | null
    setValue(value: Date | null): void
    setBounds(min: Date | null, max: Date | null): void
    showMonth(year: number, month: number): void
    view(): DatePickerView
    setView(view: DatePickerView): void
    focus(): void
    destroy(): void
}

export const DATE_PICKER_MONTH_MS: number = 220
export const DATE_PICKER_VIEW_MS: number = 220
export const DATE_PICKER_VIEW_REDUCED_MS: number = 150
export const DATE_PICKER_VIEW_SCALE: number = 0.92

const SVG_NS = "http://www.w3.org/2000/svg" as const

function pad(n: number): string {
    return String(n).padStart(2, "0")
}

function parseHm(s: string): { hours: number; minutes: number } | null {
    let m = /^(\d{1,2}):(\d{2})$/.exec(s)
    if (!m) return null
    let hours = Number(m[1])
    let minutes = Number(m[2])
    if (hours > 23 || minutes > 59) return null
    return { hours, minutes }
}

function chevron(dir: "prev" | "next" | "down"): SVGSVGElement {
    let svg = document.createElementNS(SVG_NS, "svg")
    svg.setAttribute("viewBox", "0 0 24 24")
    svg.setAttribute("aria-hidden", "true")
    svg.setAttribute("focusable", "false")
    let path = document.createElementNS(SVG_NS, "path")
    path.setAttribute(
        "d",
        dir === "prev" ? "M14.5 6l-6 6 6 6" : dir === "next" ? "M9.5 6l6 6-6 6" : "M6.5 9.5l5.5 5.5 5.5-5.5",
    )
    svg.append(path)
    return svg
}

export function defaultDatePickerLabels(locale?: string): DatePickerLabels {
    let monthFmt = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" })
    let wdShort = new Intl.DateTimeFormat(locale, { weekday: "short" })
    let wdLong = new Intl.DateTimeFormat(locale, { weekday: "long" })
    let dayFmt = new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", year: "numeric" })
    let sumDay = new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short" })
    let sumTime = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    let yearFmt = new Intl.DateTimeFormat(locale, { year: "numeric" })
    let monthShort = new Intl.DateTimeFormat(locale, { month: "short" })
    let monthLong = new Intl.DateTimeFormat(locale, { month: "long" })
    let atYear = (year: number, month = 0): Date => {
        let d = new Date(2000, month, 1)
        d.setFullYear(year)
        return d
    }
    let yearText = (year: number): string => yearFmt.format(atYear(year))
    let ref = (day: number): Date => new Date(2024, 0, 7 + day)
    let fmt = (d: Date, withTime: boolean): string =>
        withTime ? `${sumDay.format(d)}, ${sumTime.format(d)}` : sumDay.format(d)
    return {
        prevMonth: "Previous month",
        nextMonth: "Next month",
        time: "Time",
        hours: "Hours",
        minutes: "Minutes",
        quickTimes: "Quick times",
        month: (year, month): string => monthFmt.format(new Date(year, month, 1)),
        weekday: (day): { short: string; long: string } => ({
            short: wdShort.format(ref(day)),
            long: wdLong.format(ref(day)),
        }),
        day: (date, flags): string => `${dayFmt.format(date)}${flags.today ? ", today" : ""}`,
        summary: (value, withTime): string => (value ? fmt(value, withTime) : "No date selected"),
        beforeMin: (min, withTime): string => `Pick a ${withTime ? "time" : "date"} after ${fmt(min, withTime)}`,
        afterMax: (max, withTime): string => `Pick a ${withTime ? "time" : "date"} before ${fmt(max, withTime)}`,
        prevYear: "Previous year",
        nextYear: "Next year",
        prevYears: `Previous ${String(YEARS_PER_PAGE)} years`,
        nextYears: `Next ${String(YEARS_PER_PAGE)} years`,
        year: yearText,
        yearRange: (from, to): string => `${yearText(from)} \u2013 ${yearText(to)}`,
        monthName: (month): { short: string; long: string } => ({
            short: monthShort.format(new Date(2000, month, 1)),
            long: monthLong.format(new Date(2000, month, 1)),
        }),
        chooseMonth: (year, month): string => `${monthFmt.format(atYear(year, month))}, choose month and year`,
        chooseYear: (year): string => `${yearText(year)}, choose year`,
        backToMonths: (from, to): string => `${yearText(from)} to ${yearText(to)}, back to months`,
        backToDays: (year): string => `${yearText(year)}, back to calendar`,
        monthsOf: (year): string => `Months of ${yearText(year)}`,
        yearsFrom: (from, to): string => `Years ${yearText(from)} to ${yearText(to)}`,
        monthCell: (year, month, flags): string =>
            `${monthFmt.format(atYear(year, month))}${flags.today ? ", this month" : ""}`,
        yearCell: (year, flags): string => `${yearText(year)}${flags.today ? ", this year" : ""}`,
    }
}

const GRID_KEYS: Record<string, CalendarKey> = {
    ArrowLeft: "ArrowLeft",
    ArrowRight: "ArrowRight",
    ArrowUp: "ArrowUp",
    ArrowDown: "ArrowDown",
    Home: "Home",
    End: "End",
    PageUp: "PageUp",
    PageDown: "PageDown",
}

let uid = 0

function normalizeViews(views: readonly DatePickerView[] | undefined): readonly DatePickerView[] {
    let list = views ?? DATE_PICKER_VIEWS
    let months = list.includes("months") || list.includes("years")
    let years = months && list.includes("years")
    return DATE_PICKER_VIEWS.filter((v) => v === "days" || (v === "months" && months) || (v === "years" && years))
}

const VIEW_ORDER: Record<DatePickerView, number> = { days: 0, months: 1, years: 2 }

function cssMs(el: HTMLElement, name: string, fallback: number): number {
    if (typeof getComputedStyle !== "function") return fallback
    let raw = Number.parseFloat(getComputedStyle(el).getPropertyValue(name))
    return Number.isFinite(raw) ? raw : fallback
}

export function createDatePicker(host: HTMLElement, config: DatePickerConfig = {}): DatePicker {
    let id = `yorozu-dp-${String(++uid)}`
    let labels: DatePickerLabels = { ...defaultDatePickerLabels(config.locale), ...config.labels }
    let timeOpts: DatePickerTimeOpts | null =
        config.time === true ? {} : config.time && typeof config.time === "object" ? config.time : null
    let step = Math.max(1, Math.min(60, Math.round(timeOpts?.step ?? 5)))
    let quick = (timeOpts?.quick ?? ["09:00", "13:00", "18:00"]).map(parseHm).filter((q) => q != null)
    let initial = parseHm(timeOpts?.initial ?? "09:00") ?? { hours: 9, minutes: 0 }
    let min = config.min ?? null
    let max = config.max ?? null
    let hours = config.value ? config.value.getHours() : initial.hours
    let minutes = config.value ? config.value.getMinutes() : initial.minutes
    let shown = { year: -1, month: -1 }
    let typed = ""
    let typedTimer: ReturnType<typeof setTimeout> | null = null
    let destroyed = false
    let enabledViews = normalizeViews(config.views)
    let withViews = enabledViews.includes("months")
    let view: DatePickerView =
        withViews && enabledViews.includes(config.initialView ?? "days") ? (config.initialView ?? "days") : "days"
    let monthCursor: MonthCursor = { year: 0, month: 0 }
    let yearCursor = 0
    let yearStart = 0
    let running: Animation[] = []
    let switching = false

    let calendar = createCalendar({
        value: config.value ?? null,
        min,
        max,
        weekStartsOn: config.weekStartsOn ?? 1,
        now: config.now,
    })

    let reducedMotion =
        config.reducedMotion ??
        ((): boolean =>
            typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches === true)

    let root = document.createElement("div")
    root.setAttribute("data-yorozu-date-picker", "")
    root.setAttribute("role", "group")
    root.setAttribute("aria-label", config.ariaLabel ?? (timeOpts ? "Choose date and time" : "Choose date"))
    root.setAttribute("data-size", config.size ?? "compact")
    if (config.theme && config.theme !== "auto") root.setAttribute("data-theme", config.theme)

    let head = document.createElement("div")
    head.setAttribute("data-yorozu-date-picker-head", "")
    let title = document.createElement(withViews ? "button" : "div")
    let titleText = document.createElement("span")
    titleText.id = `${id}-title`
    titleText.setAttribute("data-yorozu-date-picker-title-text", "")
    title.setAttribute("data-yorozu-date-picker-title", "")
    if (title instanceof HTMLButtonElement) {
        title.type = "button"
        title.setAttribute("aria-expanded", "false")
        title.append(titleText)
        let caret = chevron("down")
        caret.setAttribute("data-yorozu-date-picker-title-chevron", "")
        title.append(caret)
    } else {
        titleText.setAttribute("aria-live", "polite")
        title.append(titleText)
    }
    let status: HTMLElement | null = null
    if (withViews) {
        status = document.createElement("span")
        status.setAttribute("data-yorozu-date-picker-status", "")
        status.setAttribute("aria-live", "polite")
    }
    let prevBtn = document.createElement("button")
    prevBtn.type = "button"
    prevBtn.setAttribute("data-yorozu-date-picker-nav", "prev")
    prevBtn.setAttribute("aria-label", labels.prevMonth)
    prevBtn.append(chevron("prev"))
    let nextBtn = document.createElement("button")
    nextBtn.type = "button"
    nextBtn.setAttribute("data-yorozu-date-picker-nav", "next")
    nextBtn.setAttribute("aria-label", labels.nextMonth)
    nextBtn.append(chevron("next"))
    head.append(title, prevBtn, nextBtn)
    if (status) head.append(status)

    let grid = document.createElement("div")
    grid.setAttribute("role", "grid")
    grid.setAttribute("aria-labelledby", titleText.id)
    grid.setAttribute("data-yorozu-date-picker-grid", "")
    let weekdayRow = document.createElement("div")
    weekdayRow.setAttribute("role", "row")
    weekdayRow.setAttribute("data-yorozu-date-picker-weekdays", "")
    for (let day of calendar.weekdays()) {
        let name = labels.weekday(day)
        let cell = document.createElement("span")
        cell.setAttribute("role", "columnheader")
        cell.setAttribute("aria-label", name.long)
        cell.setAttribute("data-yorozu-date-picker-weekday", "")
        let abbr = document.createElement("abbr")
        abbr.title = name.long
        abbr.textContent = name.short
        cell.append(abbr)
        weekdayRow.append(cell)
    }
    let weeksEl = document.createElement("div")
    weeksEl.setAttribute("role", "rowgroup")
    weeksEl.setAttribute("data-yorozu-date-picker-weeks", "")
    grid.append(weekdayRow, weeksEl)

    let body: HTMLElement | null = null
    let panel: HTMLElement | null = null
    let monthsEl: HTMLElement | null = null
    let yearsEl: HTMLElement | null = null
    if (withViews) {
        body = document.createElement("div")
        body.setAttribute("data-yorozu-date-picker-body", "")
        panel = document.createElement("div")
        panel.id = `${id}-views`
        panel.hidden = true
        panel.setAttribute("data-yorozu-date-picker-views", "")
        monthsEl = document.createElement("div")
        monthsEl.hidden = true
        monthsEl.setAttribute("data-yorozu-date-picker-view", "months")
        panel.append(monthsEl)
        if (enabledViews.includes("years")) {
            yearsEl = document.createElement("div")
            yearsEl.hidden = true
            yearsEl.setAttribute("data-yorozu-date-picker-view", "years")
            panel.append(yearsEl)
        }
        body.append(grid, panel)
        title.setAttribute("aria-controls", panel.id)
    }

    let timeRow: HTMLElement | null = null
    let hoursEl: HTMLElement | null = null
    let minutesEl: HTMLElement | null = null
    let quickEls: HTMLButtonElement[] = []
    if (timeOpts) {
        timeRow = document.createElement("div")
        timeRow.setAttribute("data-yorozu-date-picker-time", "")
        let label = document.createElement("span")
        label.id = `${id}-time`
        label.setAttribute("data-yorozu-date-picker-time-label", "")
        label.textContent = labels.time
        let field = document.createElement("div")
        field.setAttribute("role", "group")
        field.setAttribute("aria-labelledby", label.id)
        field.setAttribute("data-yorozu-date-picker-time-field", "")
        let spin = (seg: "hours" | "minutes"): HTMLElement => {
            let el = document.createElement("span")
            el.setAttribute("role", "spinbutton")
            el.tabIndex = 0
            el.setAttribute("data-yorozu-date-picker-segment", seg)
            el.setAttribute("aria-label", seg === "hours" ? labels.hours : labels.minutes)
            el.setAttribute("aria-valuemin", "0")
            el.setAttribute("aria-valuemax", seg === "hours" ? "23" : "59")
            el.setAttribute("inputmode", "numeric")
            return el
        }
        hoursEl = spin("hours")
        minutesEl = spin("minutes")
        let colon = document.createElement("span")
        colon.setAttribute("aria-hidden", "true")
        colon.setAttribute("data-yorozu-date-picker-colon", "")
        colon.textContent = ":"
        field.append(hoursEl, colon, minutesEl)
        timeRow.append(label, field)
        if (quick.length > 0) {
            let chips = document.createElement("div")
            chips.setAttribute("role", "group")
            chips.setAttribute("aria-label", labels.quickTimes)
            chips.setAttribute("data-yorozu-date-picker-quick", "")
            for (let q of quick) {
                let b = document.createElement("button")
                b.type = "button"
                b.setAttribute("data-yorozu-date-picker-chip", `${pad(q.hours)}:${pad(q.minutes)}`)
                b.textContent = `${pad(q.hours)}:${pad(q.minutes)}`
                chips.append(b)
                quickEls.push(b)
            }
            timeRow.append(chips)
        }
    }

    let summary = document.createElement("p")
    summary.setAttribute("data-yorozu-date-picker-summary", "")
    summary.setAttribute("aria-live", "polite")

    root.append(head, body ?? grid)
    if (timeRow) root.append(timeRow)
    root.append(summary)
    host.append(root)

    function value(): Date | null {
        let day = calendar.state().selected
        if (!day) return null
        return timeOpts ? withTime(day, hours, minutes) : startOfDay(day)
    }

    function error(): string | null {
        let v = value()
        if (!v) return null
        let withTimeRow = timeOpts != null
        let lo = min ? (withTimeRow ? min : startOfDay(min)) : null
        let hi = max ? (withTimeRow ? max : startOfDay(max)) : null
        if (lo && (withTimeRow ? v <= lo : v < lo)) return labels.beforeMin(min!, withTimeRow)
        if (hi && v > hi) return labels.afterMax(max!, withTimeRow)
        return null
    }

    function monthDisabled(dir: -1 | 1): boolean {
        let { year, month } = calendar.state()
        if (dir < 0) return min != null && new Date(year, month, 0) < startOfDay(min)
        return max != null && new Date(year, month + 1, 1) > startOfDay(max)
    }

    function animateMonth(dir: number): void {
        if (reducedMotion() || typeof weeksEl.animate !== "function") return
        root.setAttribute("data-yorozu-date-picker-switch", dir < 0 ? "prev" : "next")
        let raw =
            typeof getComputedStyle === "function"
                ? getComputedStyle(root).getPropertyValue("--yorozu-date-picker-month-ms")
                : ""
        let ms = Number.parseFloat(raw) || DATE_PICKER_MONTH_MS
        let dx = dir < 0 ? -14 : 14
        let anim = weeksEl.animate(
            [
                { opacity: 0, transform: `translateX(${String(dx)}px)` },
                { opacity: 1, transform: "none" },
            ],
            { duration: ms, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
        )
        anim.onfinish = (): void => root.removeAttribute("data-yorozu-date-picker-switch")
        titleText.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: ms, easing: "linear" })
    }

    function bounds(): { min: Date | null; max: Date | null } {
        return { min: min ? startOfDay(min) : null, max: max ? startOfDay(max) : null }
    }

    function viewContext(): { bounds: { min: Date | null; max: Date | null }; today: Date; selected: Date | null } {
        let now = config.now?.() ?? new Date()
        return { bounds: bounds(), today: now, selected: calendar.state().selected }
    }

    function headText(): string {
        let state = calendar.state()
        if (view === "months") return labels.year(monthCursor.year)
        if (view === "years") return labels.yearRange(yearStart, yearStart + YEARS_PER_PAGE - 1)
        return labels.month(state.year, state.month)
    }

    function renderHead(): void {
        let state = calendar.state()
        let text = headText()
        titleText.textContent = text
        let years = enabledViews.includes("years")
        if (withViews) {
            title.setAttribute("aria-expanded", String(view !== "days"))
            title.setAttribute(
                "aria-label",
                view === "days"
                    ? labels.chooseMonth(state.year, state.month)
                    : view === "months"
                      ? years
                          ? labels.chooseYear(monthCursor.year)
                          : labels.backToDays(monthCursor.year)
                      : labels.backToMonths(yearStart, yearStart + YEARS_PER_PAGE - 1),
            )
            if (status && status.textContent !== statusText()) status.textContent = statusText()
        }
        let prevOff: boolean
        let nextOff: boolean
        if (view === "days") {
            prevBtn.setAttribute("aria-label", labels.prevMonth)
            nextBtn.setAttribute("aria-label", labels.nextMonth)
            prevOff = monthDisabled(-1)
            nextOff = monthDisabled(1)
        } else if (view === "months") {
            prevBtn.setAttribute("aria-label", labels.prevYear)
            nextBtn.setAttribute("aria-label", labels.nextYear)
            prevOff = viewStepDisabled("months", -1, monthCursor.year, bounds())
            nextOff = viewStepDisabled("months", 1, monthCursor.year, bounds())
        } else {
            prevBtn.setAttribute("aria-label", labels.prevYears)
            nextBtn.setAttribute("aria-label", labels.nextYears)
            prevOff = viewStepDisabled("years", -1, yearStart, bounds())
            nextOff = viewStepDisabled("years", 1, yearStart, bounds())
        }
        prevBtn.setAttribute("aria-disabled", String(prevOff))
        nextBtn.setAttribute("aria-disabled", String(nextOff))
    }

    function statusText(): string {
        if (view === "months") return labels.monthsOf(monthCursor.year)
        if (view === "years") return labels.yearsFrom(yearStart, yearStart + YEARS_PER_PAGE - 1)
        let state = calendar.state()
        return labels.month(state.year, state.month)
    }

    function cellEl(attr: string, key: string, text: string): HTMLElement {
        let cell = document.createElement("span")
        cell.setAttribute("role", "gridcell")
        cell.setAttribute("data-yorozu-date-picker-vcell", "")
        cell.setAttribute(attr, key)
        cell.textContent = text
        return cell
    }

    function flag(
        cell: HTMLElement,
        f: { today: boolean; selected: boolean; focused: boolean; disabled: boolean },
    ): void {
        cell.tabIndex = f.focused ? 0 : -1
        cell.setAttribute("aria-selected", String(f.selected))
        if (f.today) {
            cell.setAttribute("aria-current", "date")
            cell.setAttribute("data-today", "")
        }
        if (f.selected) cell.setAttribute("data-selected", "")
        if (f.disabled) {
            cell.setAttribute("aria-disabled", "true")
            cell.setAttribute("data-disabled", "")
        }
    }

    function layer(v: DatePickerView): HTMLElement | null {
        return v === "days" ? grid : v === "months" ? monthsEl : yearsEl
    }

    function settle(): void {
        if (!panel) return
        for (let v of enabledViews) {
            let el = layer(v)
            if (!el) continue
            let active = v === view
            el.removeAttribute("data-leaving")
            if (v !== "days") {
                el.hidden = !active
                if (!active && !switching) el.replaceChildren()
            }
            if (active) el.removeAttribute("inert")
            else el.setAttribute("inert", "")
        }
        panel.hidden = view === "days"
    }

    function finishRunning(): void {
        if (running.length === 0) return
        let list = running
        running = []
        for (let a of list) {
            a.onfinish = null
            a.oncancel = null
            a.cancel()
        }
        root.removeAttribute("data-yorozu-date-picker-zoom")
        settle()
    }

    function renderViews(): void {
        if (!panel) return
        settle()
        let host = layer(view)
        if (view === "days" || !host) return
        let ctx = viewContext()
        let vgrid = document.createElement("div")
        vgrid.setAttribute("role", "grid")
        vgrid.setAttribute("data-yorozu-date-picker-view-grid", "")
        vgrid.setAttribute(
            "aria-label",
            view === "months"
                ? labels.monthsOf(monthCursor.year)
                : labels.yearsFrom(yearStart, yearStart + YEARS_PER_PAGE - 1),
        )
        let rows: HTMLElement[] = []
        if (view === "months") {
            for (let r of monthRows(monthCursor.year, monthCursor, ctx)) {
                let row = document.createElement("div")
                row.setAttribute("role", "row")
                row.setAttribute("data-yorozu-date-picker-view-row", "")
                for (let m of r) {
                    let cell = cellEl("data-yorozu-date-picker-month", m.key, labels.monthName(m.month).short)
                    cell.setAttribute("aria-label", labels.monthCell(m.year, m.month, { today: m.today }))
                    flag(cell, m)
                    row.append(cell)
                }
                rows.push(row)
            }
        } else {
            for (let r of yearRows(yearStart, yearCursor, ctx)) {
                let row = document.createElement("div")
                row.setAttribute("role", "row")
                row.setAttribute("data-yorozu-date-picker-view-row", "")
                for (let y of r) {
                    let cell = cellEl("data-yorozu-date-picker-year", y.key, labels.year(y.year))
                    cell.setAttribute("aria-label", labels.yearCell(y.year, { today: y.today }))
                    flag(cell, y)
                    row.append(cell)
                }
                rows.push(row)
            }
        }
        vgrid.append(...rows)
        host.replaceChildren(vgrid)
    }

    function focusView(): void {
        layer(view)?.querySelector<HTMLElement>('[role="gridcell"][tabindex="0"]')?.focus({ preventScroll: true })
    }

    function transition(from: DatePickerView, to: DatePickerView, origin: HTMLElement | null): void {
        let incoming = layer(to)
        let outgoing = layer(from)
        if (!body || !panel || !incoming || !outgoing || typeof incoming.animate !== "function") return
        let reduced = reducedMotion()
        let ms = reduced
            ? cssMs(root, "--yorozu-date-picker-view-reduced-ms", DATE_PICKER_VIEW_REDUCED_MS)
            : cssMs(root, "--yorozu-date-picker-view-ms", DATE_PICKER_VIEW_MS)
        if (ms <= 0) return
        let scale = cssMs(root, "--yorozu-date-picker-view-scale", DATE_PICKER_VIEW_SCALE)
        let finer = VIEW_ORDER[to] < VIEW_ORDER[from]
        let box = body.getBoundingClientRect()
        let at = origin?.getBoundingClientRect()
        let ox = at ? at.left - box.left + at.width / 2 : box.width / 2
        let oy = at ? at.top - box.top + at.height / 2 : box.height / 2
        let transformOrigin = `${String(Math.round(ox))}px ${String(Math.round(oy))}px`
        outgoing.setAttribute("data-leaving", "")
        for (let cell of outgoing.querySelectorAll<HTMLElement>('[tabindex="0"]')) cell.tabIndex = -1
        if (outgoing !== grid) outgoing.hidden = false
        panel.hidden = false
        incoming.style.transformOrigin = transformOrigin
        outgoing.style.transformOrigin = transformOrigin
        root.setAttribute("data-yorozu-date-picker-zoom", finer ? "in" : "out")
        let inFrom = reduced ? "none" : `scale(${String(finer ? scale : 1 / scale)})`
        let outTo = reduced ? "none" : `scale(${String(finer ? 1 / scale : scale)})`
        let ease = reduced ? "linear" : "cubic-bezier(0.2, 0.8, 0.2, 1)"
        let fadeIn = incoming.animate(
            [
                { opacity: 0, transform: inFrom },
                { opacity: 1, transform: "none" },
            ],
            { duration: ms, easing: ease },
        )
        let fadeOut = outgoing.animate(
            [
                { opacity: 1, transform: "none" },
                { opacity: 0, transform: outTo },
            ],
            {
                duration: reduced ? ms : Math.round(ms * 0.6),
                easing: reduced ? "linear" : "ease-out",
                fill: "forwards",
            },
        )
        let done = (): void => {
            if (!running.includes(fadeOut)) return
            running = []
            incoming.style.removeProperty("transform-origin")
            outgoing.style.removeProperty("transform-origin")
            root.removeAttribute("data-yorozu-date-picker-zoom")
            fadeOut.cancel()
            settle()
        }
        running = [fadeIn, fadeOut]
        fadeOut.onfinish = done
        fadeOut.oncancel = (): void => undefined
        titleText.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: ms, easing: "linear" })
    }

    type ViewFocus = "cell" | "title" | "day" | "none"

    function setViewInternal(
        next: DatePickerView,
        focus: ViewFocus,
        origin: HTMLElement | null,
        silent: boolean,
    ): void {
        if (destroyed) return
        if (!enabledViews.includes(next)) return
        if (next === view) {
            if (focus === "cell") focusView()
            else if (focus === "title") title.focus({ preventScroll: true })
            return
        }
        let from = view
        finishRunning()
        let state = calendar.state()
        if (next === "months") {
            monthCursor = clampMonth(
                from === "years"
                    ? { year: yearCursor, month: monthCursor.month }
                    : { year: state.year, month: state.month },
                bounds(),
            )
        } else if (next === "years") {
            yearCursor = clampYear(monthCursor.year, bounds())
            yearStart = yearWindowStart(yearCursor, null)
        }
        view = next
        switching = true
        render()
        switching = false
        if (!silent) transition(from, next, origin)
        if (running.length === 0) settle()
        if (focus === "cell") focusView()
        else if (focus === "title") title.focus({ preventScroll: true })
        else if (focus === "day") focusDay()
        if (!silent) config.onViewChange?.(view)
    }

    function onTitleClick(): void {
        if (view === "days") setViewInternal("months", "cell", title, false)
        else if (view === "months") {
            if (enabledViews.includes("years")) setViewInternal("years", "cell", title, false)
            else setViewInternal("days", "title", title, false)
        } else setViewInternal("months", "cell", title, false)
    }

    function stepUp(): boolean {
        if (view === "days") return false
        setViewInternal(view === "years" ? "months" : "days", "title", null, false)
        return true
    }

    function onRootKey(e: KeyboardEvent): void {
        if (e.key !== "Escape" || e.defaultPrevented) return
        if (!stepUp()) return
        e.preventDefault()
        e.stopPropagation()
    }

    function viewKeyOf(e: KeyboardEvent): ViewKey | null {
        switch (e.key) {
            case "ArrowLeft":
            case "ArrowRight":
            case "ArrowUp":
            case "ArrowDown":
            case "PageUp":
            case "PageDown":
                return e.key
            case "Home":
                return e.ctrlKey || e.metaKey ? "Ctrl+Home" : "Home"
            case "End":
                return e.ctrlKey || e.metaKey ? "Ctrl+End" : "End"
        }
        return null
    }

    function onViewKey(e: KeyboardEvent): void {
        if (e.altKey) return
        let k = viewKeyOf(e)
        if (k) {
            e.preventDefault()
            if (view === "months") {
                monthCursor = stepMonthCursor(monthCursor, k, bounds())
            } else {
                let before = yearStart
                let page = k === "PageUp" ? -1 : k === "PageDown" ? 1 : 0
                yearCursor = stepYearCursor(yearCursor, k, yearStart, bounds())
                yearStart = yearWindowStart(yearCursor, page ? yearStart + page * YEARS_PER_PAGE : yearStart)
                if (yearStart < 1) yearStart = before
            }
            render()
            focusView()
            return
        }
        if (e.key === "Enter" || e.key === " ") {
            e.preventDefault()
            chooseFocused()
        }
    }

    function chooseFocused(): void {
        let cell = panel?.querySelector<HTMLElement>('[role="gridcell"][tabindex="0"]')
        if (cell) chooseCell(cell)
    }

    function chooseCell(cell: HTMLElement): void {
        if (cell.hasAttribute("data-disabled")) return
        let monthKeyAttr = cell.getAttribute("data-yorozu-date-picker-month")
        if (monthKeyAttr) {
            let m = parseMonthKey(monthKeyAttr)
            if (!m) return
            calendar.showMonth(m.year, m.month)
            setViewInternal("days", "day", cell, false)
            return
        }
        let yearAttr = cell.getAttribute("data-yorozu-date-picker-year")
        if (yearAttr) {
            let year = Number(yearAttr)
            yearCursor = year
            monthCursor = clampMonth({ year, month: monthCursor.month }, bounds())
            setViewInternal("months", "cell", cell, false)
        }
    }

    function onViewClick(e: MouseEvent): void {
        let cell = (e.target as Element | null)?.closest?.("[data-yorozu-date-picker-vcell]")
        if (cell instanceof HTMLElement) chooseCell(cell)
    }

    function renderGrid(): void {
        let state = calendar.state()
        let changedMonth = shown.year !== state.year || shown.month !== state.month
        let dir = shown.year < 0 ? 0 : Math.sign(state.year * 12 + state.month - (shown.year * 12 + shown.month))
        shown = { year: state.year, month: state.month }
        let rows: HTMLElement[] = []
        for (let week of calendar.weeks()) {
            if (!week.some((d) => d.inMonth)) continue
            let row = document.createElement("div")
            row.setAttribute("role", "row")
            row.setAttribute("data-yorozu-date-picker-row", "")
            for (let d of week) {
                let cell = document.createElement("span")
                cell.setAttribute("role", "gridcell")
                cell.setAttribute("data-yorozu-date-picker-day", d.key)
                if (!d.inMonth) {
                    cell.setAttribute("data-outside", "")
                    cell.setAttribute("aria-hidden", "true")
                    row.append(cell)
                    continue
                }
                cell.textContent = String(d.day)
                cell.tabIndex = d.focused ? 0 : -1
                cell.setAttribute("aria-label", labels.day(d.date, { today: d.today }))
                cell.setAttribute("aria-selected", String(d.selected))
                if (d.today) {
                    cell.setAttribute("aria-current", "date")
                    cell.setAttribute("data-today", "")
                }
                if (d.selected) cell.setAttribute("data-selected", "")
                if (d.disabled) {
                    cell.setAttribute("aria-disabled", "true")
                    cell.setAttribute("data-disabled", "")
                }
                row.append(cell)
            }
            rows.push(row)
        }
        weeksEl.replaceChildren(...rows)
        if (changedMonth && dir !== 0 && !switching) animateMonth(dir)
    }

    function renderTime(): void {
        if (!hoursEl || !minutesEl) return
        hoursEl.textContent = pad(hours)
        hoursEl.setAttribute("aria-valuenow", String(hours))
        hoursEl.setAttribute("aria-valuetext", pad(hours))
        minutesEl.textContent = pad(minutes)
        minutesEl.setAttribute("aria-valuenow", String(minutes))
        minutesEl.setAttribute("aria-valuetext", pad(minutes))
        for (let b of quickEls) {
            let on = b.getAttribute("data-yorozu-date-picker-chip") === `${pad(hours)}:${pad(minutes)}`
            b.setAttribute("aria-pressed", String(on))
        }
    }

    function renderSummary(): void {
        let err = error()
        summary.textContent = err ?? labels.summary(value(), timeOpts != null)
        if (err) summary.setAttribute("data-error", "")
        else summary.removeAttribute("data-error")
        root.toggleAttribute("data-invalid", err != null)
    }

    function render(): void {
        if (destroyed) return
        finishRunning()
        renderGrid()
        renderHead()
        renderViews()
        renderTime()
        renderSummary()
    }

    function focusDay(): void {
        weeksEl.querySelector<HTMLElement>('[role="gridcell"][tabindex="0"]')?.focus({ preventScroll: true })
    }

    function changed(reason: DatePickerChangeReason): void {
        render()
        config.onChange?.(value(), reason)
    }

    function commit(): void {
        let v = value()
        if (v && error() == null) config.onCommit?.(v)
    }

    function onGridKey(e: KeyboardEvent): void {
        let k: CalendarKey | undefined =
            e.key === "PageUp" && e.shiftKey
                ? "Shift+PageUp"
                : e.key === "PageDown" && e.shiftKey
                  ? "Shift+PageDown"
                  : GRID_KEYS[e.key]
        if (k) {
            e.preventDefault()
            calendar.key(k)
            render()
            focusDay()
            return
        }
        if (e.key === "Enter" || e.key === " ") {
            e.preventDefault()
            let picked = calendar.key(e.key)
            if (!picked) return
            changed("day")
            focusDay()
            if (!timeOpts) commit()
        }
    }

    function onGridClick(e: MouseEvent): void {
        let cell = (e.target as Element | null)?.closest?.("[data-yorozu-date-picker-day]")
        if (!(cell instanceof HTMLElement) || cell.hasAttribute("data-outside") || cell.hasAttribute("data-disabled"))
            return
        let [y, m, d] = (cell.getAttribute("data-yorozu-date-picker-day") ?? "").split("-").map(Number)
        if (!calendar.select(new Date(y!, m! - 1, d!))) return
        changed("day")
        focusDay()
    }

    function onNav(dir: -1 | 1): void {
        if (view === "months") {
            if (viewStepDisabled("months", dir, monthCursor.year, bounds())) return
            monthCursor = clampMonth({ year: monthCursor.year + dir, month: monthCursor.month }, bounds())
            slideView(dir)
            return
        }
        if (view === "years") {
            if (viewStepDisabled("years", dir, yearStart, bounds())) return
            yearCursor = clampYear(yearCursor + dir * YEARS_PER_PAGE, bounds())
            yearStart = yearWindowStart(yearCursor, yearStart + dir * YEARS_PER_PAGE)
            slideView(dir)
            return
        }
        if (monthDisabled(dir)) return
        if (dir < 0) calendar.prevMonth()
        else calendar.nextMonth()
        render()
    }

    function slideView(dir: number): void {
        render()
        if (!panel || reducedMotion() || typeof panel.animate !== "function") return
        let ms = cssMs(root, "--yorozu-date-picker-month-ms", DATE_PICKER_MONTH_MS)
        panel.animate(
            [
                { opacity: 0, transform: `translateX(${dir < 0 ? "-14px" : "14px"})` },
                { opacity: 1, transform: "none" },
            ],
            { duration: ms, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
        )
        titleText.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: ms, easing: "linear" })
    }

    function setTime(h: number, m: number, reason: DatePickerChangeReason): void {
        hours = ((h % 24) + 24) % 24
        minutes = ((m % 60) + 60) % 60
        changed(reason)
    }

    function onSpinKey(e: KeyboardEvent): void {
        let seg = (e.currentTarget as HTMLElement).getAttribute("data-yorozu-date-picker-segment")
        let isH = seg === "hours"
        let cur = isH ? hours : minutes
        let maxV = isH ? 23 : 59
        let next: number | null = null
        if (e.key === "ArrowUp") next = isH ? (cur + 1) % 24 : (Math.floor(cur / step) * step + step) % 60
        else if (e.key === "ArrowDown") next = isH ? (cur + 23) % 24 : (Math.ceil(cur / step) * step - step + 60) % 60
        else if (e.key === "PageUp") next = isH ? (cur + 6) % 24 : (cur + 15) % 60
        else if (e.key === "PageDown") next = isH ? (cur + 18) % 24 : (cur + 45) % 60
        else if (e.key === "Home") next = 0
        else if (e.key === "End") next = maxV
        else if (e.key === "Enter") {
            e.preventDefault()
            commit()
            return
        } else if (/^\d$/.test(e.key)) {
            typed = (typed + e.key).slice(-2)
            let n = Number(typed)
            next = n > maxV ? Number(e.key) : n
            if (typedTimer) clearTimeout(typedTimer)
            typedTimer = setTimeout(() => {
                typed = ""
            }, 1000)
            if (typed.length === 2) typed = ""
        }
        if (next == null) return
        e.preventDefault()
        if (isH) setTime(next, minutes, "time")
        else setTime(hours, next, "time")
    }

    let ac = new AbortController()
    let signal = ac.signal
    if (withViews) {
        title.addEventListener("click", onTitleClick, { signal })
        panel?.addEventListener("keydown", onViewKey, { signal })
        panel?.addEventListener("click", onViewClick, { signal })
        root.addEventListener("keydown", onRootKey, { signal })
    }
    weeksEl.addEventListener("keydown", onGridKey, { signal })
    weeksEl.addEventListener("click", onGridClick, { signal })
    prevBtn.addEventListener("click", () => onNav(-1), { signal })
    nextBtn.addEventListener("click", () => onNav(1), { signal })
    hoursEl?.addEventListener("keydown", onSpinKey, { signal })
    minutesEl?.addEventListener("keydown", onSpinKey, { signal })
    for (let b of quickEls) {
        b.addEventListener(
            "click",
            () => {
                let q = parseHm(b.getAttribute("data-yorozu-date-picker-chip") ?? "")
                if (q) setTime(q.hours, q.minutes, "quick")
            },
            { signal },
        )
    }

    if (view !== "days") {
        let state = calendar.state()
        monthCursor = clampMonth({ year: state.year, month: state.month }, bounds())
        yearCursor = clampYear(monthCursor.year, bounds())
        yearStart = yearWindowStart(yearCursor, null)
    }
    render()

    return {
        root,
        calendar,
        value,
        error,
        setValue(next: Date | null): void {
            if (view !== "days") setViewInternal("days", "none", null, true)
            if (next) {
                calendar.select(next)
                hours = next.getHours()
                minutes = next.getMinutes()
            } else {
                calendar.clear()
            }
            changed("set")
        },
        setBounds(nextMin: Date | null, nextMax: Date | null): void {
            min = nextMin
            max = nextMax
            calendar.setBounds(min, max)
            monthCursor = clampMonth(monthCursor, bounds())
            yearCursor = clampYear(yearCursor, bounds())
            yearStart = yearWindowStart(yearCursor, yearStart)
            render()
        },
        showMonth(year: number, month: number): void {
            if (view !== "days") setViewInternal("days", "none", null, true)
            calendar.showMonth(year, month)
            render()
        },
        view: (): DatePickerView => view,
        setView(next: DatePickerView): void {
            setViewInternal(next, "none", null, false)
        },
        focus: focusDay,
        destroy(): void {
            if (destroyed) return
            destroyed = true
            ac.abort()
            finishRunning()
            if (typedTimer) clearTimeout(typedTimer)
            calendar.destroy()
            root.remove()
        },
    }
}
