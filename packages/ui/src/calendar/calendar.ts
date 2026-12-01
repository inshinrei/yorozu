// Headless calendar for a date (and optional time) picker: month grid, min/max, today, selection,
// roving focus and the W3C APG datepicker keyboard model. No DOM; hosts render the grid.

export type CalendarWeekStart = 0 | 1 | 2 | 3 | 4 | 5 | 6

export type CalendarDay = {
    date: Date
    key: string
    day: number
    inMonth: boolean
    today: boolean
    selected: boolean
    focused: boolean
    disabled: boolean
}

export type CalendarState = {
    year: number
    month: number
    focused: Date
    selected: Date | null
}

export type CalendarKey =
    | "ArrowLeft"
    | "ArrowRight"
    | "ArrowUp"
    | "ArrowDown"
    | "Home"
    | "End"
    | "PageUp"
    | "PageDown"
    | "Shift+PageUp"
    | "Shift+PageDown"
    | "Enter"
    | " "

export type CalendarConfig = {
    value?: Date | null
    min?: Date | null
    max?: Date | null
    weekStartsOn?: CalendarWeekStart
    now?: () => Date
    onChange?: (state: CalendarState) => void
}

export type Calendar = {
    state(): CalendarState
    weeks(): CalendarDay[][]
    weekdays(): number[]
    isDisabled(date: Date): boolean
    select(date: Date): boolean
    clear(): void
    focus(date: Date): void
    key(key: CalendarKey): boolean
    showMonth(year: number, month: number): void
    nextMonth(): void
    prevMonth(): void
    setBounds(min: Date | null, max: Date | null): void
    destroy(): void
}

export function startOfDay(d: Date): Date {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

export function sameDay(a: Date | null, b: Date | null): boolean {
    if (!a || !b) return false
    return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

export function addDays(d: Date, n: number): Date {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
}

export function addMonths(d: Date, n: number): Date {
    let target = new Date(d.getFullYear(), d.getMonth() + n, 1)
    let last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate()
    return new Date(target.getFullYear(), target.getMonth(), Math.min(d.getDate(), last))
}

export function dayKey(d: Date): string {
    let m = String(d.getMonth() + 1).padStart(2, "0")
    let day = String(d.getDate()).padStart(2, "0")
    return `${d.getFullYear()}-${m}-${day}`
}

export function withTime(day: Date, hours: number, minutes: number): Date {
    return new Date(day.getFullYear(), day.getMonth(), day.getDate(), hours, minutes, 0, 0)
}

// Step a time by `step` minutes, wrapping inside the day (spinbutton behaviour).
export function stepMinutes(hours: number, minutes: number, step: number): { hours: number; minutes: number } {
    let total = (((hours * 60 + minutes + step) % 1440) + 1440) % 1440
    return { hours: Math.floor(total / 60), minutes: total % 60 }
}

export function createCalendar(config: CalendarConfig = {}): Calendar {
    let now = config.now ?? ((): Date => new Date())
    let weekStartsOn: CalendarWeekStart = config.weekStartsOn ?? 1
    let min = config.min ? startOfDay(config.min) : null
    let max = config.max ? startOfDay(config.max) : null
    let selected = config.value ? startOfDay(config.value) : null
    let focused = clamp(selected ?? startOfDay(now()))
    let year = focused.getFullYear()
    let month = focused.getMonth()
    let destroyed = false

    function clamp(d: Date): Date {
        if (min && d < min) return min
        if (max && d > max) return max
        return d
    }

    function isDisabled(date: Date): boolean {
        let d = startOfDay(date)
        return (min !== null && d < min) || (max !== null && d > max)
    }

    function emit(): void {
        if (!destroyed) config.onChange?.(state())
    }

    function state(): CalendarState {
        return { year, month, focused, selected }
    }

    function follow(d: Date): void {
        year = d.getFullYear()
        month = d.getMonth()
    }

    function focus(date: Date): void {
        focused = clamp(startOfDay(date))
        follow(focused)
        emit()
    }

    function select(date: Date): boolean {
        if (isDisabled(date)) return false
        selected = startOfDay(date)
        focused = selected
        follow(focused)
        emit()
        return true
    }

    function weekdays(): number[] {
        return Array.from({ length: 7 }, (_, i) => (weekStartsOn + i) % 7)
    }

    function weeks(): CalendarDay[][] {
        let first = new Date(year, month, 1)
        let lead = (first.getDay() - weekStartsOn + 7) % 7
        let start = addDays(first, -lead)
        let today = startOfDay(now())
        let out: CalendarDay[][] = []
        for (let w = 0; w < 6; w++) {
            let row: CalendarDay[] = []
            for (let i = 0; i < 7; i++) {
                let date = addDays(start, w * 7 + i)
                row.push({
                    date,
                    key: dayKey(date),
                    day: date.getDate(),
                    inMonth: date.getMonth() === month,
                    today: sameDay(date, today),
                    selected: sameDay(date, selected),
                    focused: sameDay(date, focused),
                    disabled: isDisabled(date),
                })
            }
            out.push(row)
        }
        return out
    }

    function key(k: CalendarKey): boolean {
        let d = focused
        let lead = (d.getDay() - weekStartsOn + 7) % 7
        switch (k) {
            case "ArrowLeft":
                focus(addDays(d, -1))
                return true
            case "ArrowRight":
                focus(addDays(d, 1))
                return true
            case "ArrowUp":
                focus(addDays(d, -7))
                return true
            case "ArrowDown":
                focus(addDays(d, 7))
                return true
            case "Home":
                focus(addDays(d, -lead))
                return true
            case "End":
                focus(addDays(d, 6 - lead))
                return true
            case "PageUp":
                focus(addMonths(d, -1))
                return true
            case "PageDown":
                focus(addMonths(d, 1))
                return true
            case "Shift+PageUp":
                focus(addMonths(d, -12))
                return true
            case "Shift+PageDown":
                focus(addMonths(d, 12))
                return true
            case "Enter":
            case " ":
                return select(d)
        }
        return false
    }

    function showMonth(y: number, m: number): void {
        let first = new Date(y, m, 1)
        year = first.getFullYear()
        month = first.getMonth()
        // keep the focused day in the visible month (same day number, clamped to month length and bounds)
        let last = new Date(year, month + 1, 0).getDate()
        focused = clamp(new Date(year, month, Math.min(focused.getDate(), last)))
        emit()
    }

    return {
        state,
        weeks,
        weekdays,
        isDisabled,
        select,
        clear(): void {
            selected = null
            emit()
        },
        focus,
        key,
        showMonth,
        nextMonth: (): void => showMonth(year, month + 1),
        prevMonth: (): void => showMonth(year, month - 1),
        setBounds(nextMin: Date | null, nextMax: Date | null): void {
            min = nextMin ? startOfDay(nextMin) : null
            max = nextMax ? startOfDay(nextMax) : null
            focused = clamp(focused)
            if (selected && isDisabled(selected)) selected = null
            follow(focused)
            emit()
        },
        destroy(): void {
            destroyed = true
        },
    }
}
