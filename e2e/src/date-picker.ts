import "@yorozu/ui/default.css"
import { createDatePicker, type DatePicker } from "@yorozu/ui"

declare global {
    interface Window {
        __dp: DatePicker
        __dpChanges: (string | null)[]
        __dpCommits: string[]
    }
}

let qs = new URLSearchParams(location.search)
let now = new Date(2026, 10, 29, 16, 40)
let theme = qs.get("theme")
let pageTheme = qs.get("page-theme")
if (pageTheme) document.documentElement.setAttribute("data-theme", pageTheme)
window.__dpChanges = []
window.__dpCommits = []
window.__dp = createDatePicker(document.querySelector<HTMLElement>("#host")!, {
    now: () => now,
    min: now,
    value: qs.get("empty") ? null : new Date(2026, 10, 30, 9, 0),
    time: qs.get("time") === "0" ? false : { step: 15 },
    theme: theme === "light" || theme === "dark" ? theme : "auto",
    locale: "en-GB",
    onChange: (v) => window.__dpChanges.push(v ? v.toISOString() : null),
    onCommit: (v) => window.__dpCommits.push(v.toISOString()),
})
