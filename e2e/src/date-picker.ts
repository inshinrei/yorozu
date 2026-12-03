import "@yorozu/ui/default.css"
import { createDatePicker, type DatePicker } from "@yorozu/ui"

declare global {
    interface Window {
        __dp: DatePicker
        __dpChanges: (string | null)[]
        __dpCommits: string[]
        __dpViews: string[]
    }
}

let qs = new URLSearchParams(location.search)
let now = new Date(2026, 10, 29, 16, 40)
let views = qs.get("views")
let theme = qs.get("theme")
let pageTheme = qs.get("page-theme")
if (pageTheme) document.documentElement.setAttribute("data-theme", pageTheme)
window.__dpChanges = []
window.__dpCommits = []
window.__dpViews = []
window.__dp = createDatePicker(document.querySelector<HTMLElement>("#host")!, {
    now: () => now,
    min: qs.get("nomin") ? null : now,
    max: qs.get("max") ? new Date(2028, 2, 14) : null,
    size: qs.get("size") === "touch" ? "touch" : "compact",
    views: views === "days" ? ["days"] : views === "months" ? ["days", "months"] : undefined,
    initialView: qs.get("initial") === "months" ? "months" : undefined,
    reducedMotion: qs.get("motion") === "reduced" ? () => true : qs.get("motion") === "full" ? () => false : undefined,
    onViewChange: (v) => window.__dpViews.push(v),
    value: qs.get("empty") ? null : new Date(2026, 10, 30, 9, 0),
    time: qs.get("time") === "0" ? false : { step: 15 },
    theme: theme === "light" || theme === "dark" ? theme : "auto",
    locale: "en-GB",
    onChange: (v) => window.__dpChanges.push(v ? v.toISOString() : null),
    onCommit: (v) => window.__dpCommits.push(v.toISOString()),
})
