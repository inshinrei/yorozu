// Date (and optional time) picker component: renders a month grid on top of createCalendar, with default
// markup, ARIA (APG date-picker grid + spinbuttons), light/dark default styles in default.css and theming via
// --yorozu-date-picker-* custom properties in tokens.css. Focus is a fill; no outlines except under forced-colors.

import {
    createCalendar,
    startOfDay,
    withTime,
    type Calendar,
    type CalendarKey,
    type CalendarWeekStart,
} from "./calendar"

export type DatePickerTimeOpts = {
    // minute step for ArrowUp/ArrowDown on the minutes spinbutton (default 5)
    step?: number
    // quick time chips as "HH:MM" (default 09:00, 13:00, 18:00); [] hides the chips
    quick?: readonly string[]
    // time used before the user picks one, "HH:MM" (default 09:00)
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
}

export type DatePickerChangeReason = "day" | "time" | "quick" | "set"

export type DatePickerConfig = {
    value?: Date | null
    // bounds: days outside are disabled; with the time row the exact instant is validated too
    min?: Date | null
    max?: Date | null
    weekStartsOn?: CalendarWeekStart
    now?: () => Date
    locale?: string
    time?: boolean | DatePickerTimeOpts
    labels?: Partial<DatePickerLabels>
    // "auto" follows prefers-color-scheme and any [data-theme] ancestor; "light"/"dark" pin the theme
    theme?: "auto" | "light" | "dark"
    // "compact" = 40px cells (desktop/web), "touch" = 44px cells (iOS-style sheets)
    size?: "compact" | "touch"
    reducedMotion?: () => boolean
    ariaLabel?: string
    onChange?: (value: Date | null, reason: DatePickerChangeReason) => void
    // Enter on a day (no time row) or Enter on a time spinbutton, when the value is valid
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
    focus(): void
    destroy(): void
}

export const DATE_PICKER_MONTH_MS: number = 220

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

function chevron(dir: "prev" | "next"): SVGSVGElement {
    let svg = document.createElementNS(SVG_NS, "svg")
    svg.setAttribute("viewBox", "0 0 24 24")
    svg.setAttribute("aria-hidden", "true")
    svg.setAttribute("focusable", "false")
    let path = document.createElementNS(SVG_NS, "path")
    path.setAttribute("d", dir === "prev" ? "M14.5 6l-6 6 6 6" : "M9.5 6l6 6-6 6")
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
    // 2024-01-07 is a Sunday: day index 0..6 maps onto 7..13 January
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
    let title = document.createElement("div")
    title.id = `${id}-title`
    title.setAttribute("data-yorozu-date-picker-title", "")
    title.setAttribute("aria-live", "polite")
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

    let grid = document.createElement("div")
    grid.setAttribute("role", "grid")
    grid.setAttribute("aria-labelledby", title.id)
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

    root.append(head, grid)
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
        title.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: ms, easing: "linear" })
    }

    function renderGrid(): void {
        let state = calendar.state()
        let changedMonth = shown.year !== state.year || shown.month !== state.month
        let dir = shown.year < 0 ? 0 : Math.sign(state.year * 12 + state.month - (shown.year * 12 + shown.month))
        shown = { year: state.year, month: state.month }
        title.textContent = labels.month(state.year, state.month)
        prevBtn.setAttribute("aria-disabled", String(monthDisabled(-1)))
        nextBtn.setAttribute("aria-disabled", String(monthDisabled(1)))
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
        if (changedMonth && dir !== 0) animateMonth(dir)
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
        renderGrid()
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
        if (monthDisabled(dir)) return
        if (dir < 0) calendar.prevMonth()
        else calendar.nextMonth()
        render()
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

    render()

    return {
        root,
        calendar,
        value,
        error,
        setValue(next: Date | null): void {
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
            render()
        },
        showMonth(year: number, month: number): void {
            calendar.showMonth(year, month)
            render()
        },
        focus: focusDay,
        destroy(): void {
            if (destroyed) return
            destroyed = true
            ac.abort()
            if (typedTimer) clearTimeout(typedTimer)
            calendar.destroy()
            root.remove()
        },
    }
}
