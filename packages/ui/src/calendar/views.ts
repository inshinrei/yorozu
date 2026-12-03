import { startOfDay } from "./calendar"

export type DatePickerView = "days" | "months" | "years"

export const DATE_PICKER_VIEWS: readonly DatePickerView[] = ["days", "months", "years"]

export const MONTH_COLUMNS: number = 3
export const YEARS_PER_PAGE: number = 12

export type ViewBounds = { min: Date | null; max: Date | null }

export type MonthCursor = { year: number; month: number }

export type MonthCell = {
    year: number
    month: number
    key: string
    today: boolean
    selected: boolean
    focused: boolean
    disabled: boolean
}

export type YearCell = {
    year: number
    key: string
    today: boolean
    selected: boolean
    focused: boolean
    disabled: boolean
}

export type ViewKey =
    | "ArrowLeft"
    | "ArrowRight"
    | "ArrowUp"
    | "ArrowDown"
    | "Home"
    | "End"
    | "Ctrl+Home"
    | "Ctrl+End"
    | "PageUp"
    | "PageDown"

const MIN_YEAR = 100
const MAX_YEAR = 9999

function pad(n: number, width: number): string {
    return String(n).padStart(width, "0")
}

export function monthKey(year: number, month: number): string {
    return `${pad(year, 4)}-${pad(month + 1, 2)}`
}

export function parseMonthKey(key: string): MonthCursor | null {
    let m = /^(\d{4})-(\d{2})$/.exec(key)
    if (!m) return null
    let month = Number(m[2]) - 1
    if (month < 0 || month > 11) return null
    return { year: Number(m[1]), month }
}

function index(year: number, month: number): number {
    return year * 12 + month
}

function fromIndex(i: number): MonthCursor {
    let year = Math.floor(i / 12)
    return { year, month: i - year * 12 }
}

function lo(bounds: ViewBounds): number {
    if (!bounds.min) return MIN_YEAR * 12
    return Math.max(MIN_YEAR * 12, index(bounds.min.getFullYear(), bounds.min.getMonth()))
}

function hi(bounds: ViewBounds): number {
    if (!bounds.max) return MAX_YEAR * 12 + 11
    return Math.min(MAX_YEAR * 12 + 11, index(bounds.max.getFullYear(), bounds.max.getMonth()))
}

function clampIndex(i: number, bounds: ViewBounds): number {
    let a = lo(bounds)
    let b = Math.max(a, hi(bounds))
    return Math.min(b, Math.max(a, i))
}

export function monthDisabledIn(year: number, month: number, bounds: ViewBounds): boolean {
    let i = index(year, month)
    if (bounds.min && i < index(startOfDay(bounds.min).getFullYear(), startOfDay(bounds.min).getMonth())) return true
    if (bounds.max && i > index(startOfDay(bounds.max).getFullYear(), startOfDay(bounds.max).getMonth())) return true
    return false
}

export function yearDisabledIn(year: number, bounds: ViewBounds): boolean {
    if (year < MIN_YEAR || year > MAX_YEAR) return true
    if (bounds.min && year < bounds.min.getFullYear()) return true
    if (bounds.max && year > bounds.max.getFullYear()) return true
    return false
}

export function clampMonth(cursor: MonthCursor, bounds: ViewBounds): MonthCursor {
    return fromIndex(clampIndex(index(cursor.year, cursor.month), bounds))
}

export function clampYear(year: number, bounds: ViewBounds): number {
    let a = Math.max(MIN_YEAR, bounds.min ? bounds.min.getFullYear() : MIN_YEAR)
    let b = Math.max(a, Math.min(MAX_YEAR, bounds.max ? bounds.max.getFullYear() : MAX_YEAR))
    return Math.min(b, Math.max(a, year))
}

export function stepMonthCursor(cursor: MonthCursor, key: ViewKey, bounds: ViewBounds): MonthCursor {
    let i = index(cursor.year, cursor.month)
    let row = cursor.month - (cursor.month % MONTH_COLUMNS)
    let next = i
    switch (key) {
        case "ArrowLeft":
            next = i - 1
            break
        case "ArrowRight":
            next = i + 1
            break
        case "ArrowUp":
            next = i - MONTH_COLUMNS
            break
        case "ArrowDown":
            next = i + MONTH_COLUMNS
            break
        case "Home":
            next = index(cursor.year, row)
            break
        case "End":
            next = index(cursor.year, row + MONTH_COLUMNS - 1)
            break
        case "Ctrl+Home":
            next = index(cursor.year, 0)
            break
        case "Ctrl+End":
            next = index(cursor.year, 11)
            break
        case "PageUp":
            next = i - 12
            break
        case "PageDown":
            next = i + 12
            break
    }
    return fromIndex(clampIndex(next, bounds))
}

function pageStart(year: number, start: number): number {
    let fitted = Math.min(MAX_YEAR - YEARS_PER_PAGE + 1, Math.max(MIN_YEAR, start))
    if (year < fitted) return year
    if (year >= fitted + YEARS_PER_PAGE) return year - YEARS_PER_PAGE + 1
    return fitted
}

export function yearWindowStart(year: number, previous: number | null): number {
    if (previous != null && year >= previous && year < previous + YEARS_PER_PAGE) return pageStart(year, previous)
    if (previous != null) {
        let rows = Math.ceil((previous - year) / MONTH_COLUMNS)
        if (year < previous) return pageStart(year, previous - rows * MONTH_COLUMNS)
        let over = year - (previous + YEARS_PER_PAGE) + 1
        return pageStart(year, previous + Math.ceil(over / MONTH_COLUMNS) * MONTH_COLUMNS)
    }
    return pageStart(year, year - MONTH_COLUMNS - 1)
}

export function stepYearCursor(year: number, key: ViewKey, start: number, bounds: ViewBounds): number {
    let next = year
    let col = (year - start) % MONTH_COLUMNS
    switch (key) {
        case "ArrowLeft":
            next = year - 1
            break
        case "ArrowRight":
            next = year + 1
            break
        case "ArrowUp":
            next = year - MONTH_COLUMNS
            break
        case "ArrowDown":
            next = year + MONTH_COLUMNS
            break
        case "Home":
            next = year - col
            break
        case "End":
            next = year - col + MONTH_COLUMNS - 1
            break
        case "Ctrl+Home":
            next = start
            break
        case "Ctrl+End":
            next = start + YEARS_PER_PAGE - 1
            break
        case "PageUp":
            next = year - YEARS_PER_PAGE
            break
        case "PageDown":
            next = year + YEARS_PER_PAGE
            break
    }
    return clampYear(next, bounds)
}

export type ViewContext = {
    bounds: ViewBounds
    today: Date
    selected: Date | null
}

export function monthRows(year: number, cursor: MonthCursor, ctx: ViewContext): MonthCell[][] {
    let rows: MonthCell[][] = []
    for (let r = 0; r < 12 / MONTH_COLUMNS; r++) {
        let row: MonthCell[] = []
        for (let c = 0; c < MONTH_COLUMNS; c++) {
            let month = r * MONTH_COLUMNS + c
            row.push({
                year,
                month,
                key: monthKey(year, month),
                today: ctx.today.getFullYear() === year && ctx.today.getMonth() === month,
                selected:
                    ctx.selected != null && ctx.selected.getFullYear() === year && ctx.selected.getMonth() === month,
                focused: cursor.year === year && cursor.month === month,
                disabled: monthDisabledIn(year, month, ctx.bounds),
            })
        }
        rows.push(row)
    }
    return rows
}

export function yearRows(start: number, focused: number, ctx: ViewContext): YearCell[][] {
    let rows: YearCell[][] = []
    for (let r = 0; r < YEARS_PER_PAGE / MONTH_COLUMNS; r++) {
        let row: YearCell[] = []
        for (let c = 0; c < MONTH_COLUMNS; c++) {
            let year = start + r * MONTH_COLUMNS + c
            row.push({
                year,
                key: pad(year, 4),
                today: ctx.today.getFullYear() === year,
                selected: ctx.selected != null && ctx.selected.getFullYear() === year,
                focused: year === focused,
                disabled: yearDisabledIn(year, ctx.bounds),
            })
        }
        rows.push(row)
    }
    return rows
}

export function viewStepDisabled(view: "months" | "years", dir: -1 | 1, shown: number, bounds: ViewBounds): boolean {
    if (view === "months") return yearDisabledIn(shown + dir, bounds)
    let first = shown + dir * YEARS_PER_PAGE
    for (let y = first; y < first + YEARS_PER_PAGE; y++) if (!yearDisabledIn(y, bounds)) return false
    return true
}
