import { expect, test, type Page } from "@playwright/test"

async function contrast(
    page: Page,
    fgSel: string,
    bgSel: string,
    fgProp = "color",
    bgProp = "background-color",
): Promise<number> {
    return page.evaluate(
        ([fgSel, bgSel, fgProp, bgProp]) => {
            let root = document.querySelector<HTMLElement>("[data-yorozu-date-picker]")!
            let fgEl = document.querySelector<HTMLElement>(fgSel)!
            let bgEl = document.querySelector<HTMLElement>(bgSel)!
            let c = document.createElement("canvas")
            c.width = c.height = 1
            let ctx = c.getContext("2d", { willReadFrequently: true })!
            let paint = (layers: string[]): number[] => {
                ctx.clearRect(0, 0, 1, 1)
                ctx.fillStyle = "#808080"
                for (let l of layers) {
                    ctx.fillStyle = l
                    ctx.fillRect(0, 0, 1, 1)
                }
                return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3)
            }
            let surface = getComputedStyle(root).backgroundColor
            let bgLayer = getComputedStyle(bgEl).getPropertyValue(bgProp)
            let bg = paint([surface, bgLayer])
            let fg = paint([surface, bgLayer, getComputedStyle(fgEl).getPropertyValue(fgProp)])
            let lum = (rgb: number[]): number => {
                let [r, g, b] = rgb.map((v) => {
                    let s = v / 255
                    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
                })
                return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
            }
            let [hi, lo] = [lum(fg), lum(bg)].sort((a, b) => b - a)
            return (hi! + 0.05) / (lo! + 0.05)
        },
        [fgSel, bgSel, fgProp, bgProp],
    )
}

const DAY = (d: number): string => `[data-yorozu-date-picker-day="2026-11-${String(d).padStart(2, "0")}"]`
const CELL = (iso: string): string => `[data-yorozu-date-picker-day="${iso}"]`
const ROOT = "[data-yorozu-date-picker]"
const TITLE = "[data-yorozu-date-picker-title]"
const FOCUSED = '[role="gridcell"][tabindex="0"]'
const HOURS = '[data-yorozu-date-picker-segment="hours"]'
const MINUTES = '[data-yorozu-date-picker-segment="minutes"]'

async function openPicker(page: Page, query = "theme=light"): Promise<void> {
    await page.goto(`/date-picker.html?${query}`)
    await page.waitForSelector(ROOT)
}

for (let theme of ["light", "dark"] as const) {
    test.describe(`${theme} theme`, () => {
        test.beforeEach(async ({ page }) => {
            await page.goto(`/date-picker.html?theme=${theme}`)
            await page.waitForSelector(ROOT)
        })

        test("text meets WCAG AA (4.5:1) for days, weekdays, today, selected, summary and chips", async ({ page }) => {
            expect(await contrast(page, DAY(30), ROOT)).toBeGreaterThanOrEqual(4.5)
            expect(await contrast(page, DAY(29), ROOT)).toBeGreaterThanOrEqual(4.5)
            expect(await contrast(page, "[data-yorozu-date-picker-weekday]", ROOT)).toBeGreaterThanOrEqual(4.5)
            expect(
                await contrast(page, `${DAY(30)}[data-selected]`, `${DAY(30)}[data-selected]`),
            ).toBeGreaterThanOrEqual(4.5)
            expect(await contrast(page, "[data-yorozu-date-picker-summary]", ROOT)).toBeGreaterThanOrEqual(4.5)
            expect(await contrast(page, "[data-yorozu-date-picker-time-label]", ROOT)).toBeGreaterThanOrEqual(4.5)
            expect(
                await contrast(page, "[data-yorozu-date-picker-chip]", "[data-yorozu-date-picker-chip]"),
            ).toBeGreaterThanOrEqual(4.5)
            expect(
                await contrast(page, "[data-yorozu-date-picker-segment]", "[data-yorozu-date-picker-time-field]"),
            ).toBeGreaterThanOrEqual(4.5)
        })

        test("focus is a fill with AA text, and there is no outline", async ({ page }) => {
            await page.locator(DAY(30)).focus()
            await page.keyboard.press("ArrowRight")
            let cell = page.locator('[role="gridcell"][tabindex="0"]')
            await expect(cell).toBeFocused()
            await cell.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished.catch(() => undefined))))
            let style = await cell.evaluate((el) => {
                let s = getComputedStyle(el)
                return { outline: s.outlineStyle, border: s.borderStyle, shadow: s.boxShadow }
            })
            expect(style).toEqual({ outline: "none", border: "none", shadow: "none" })
            expect(
                await contrast(page, '[role="gridcell"][tabindex="0"]', '[role="gridcell"][tabindex="0"]'),
            ).toBeGreaterThanOrEqual(4.5)
        })

        test("error line meets AA", async ({ page }) => {
            await page.locator(DAY(30)).focus()
            await page.keyboard.press("ArrowLeft")
            await page.keyboard.press("Enter")
            await expect(page.locator("[data-yorozu-date-picker-summary][data-error]")).toBeVisible()
            expect(await contrast(page, "[data-yorozu-date-picker-summary]", ROOT)).toBeGreaterThanOrEqual(4.5)
        })
    })
}

test("prefers-color-scheme picks the theme; a page [data-theme] overrides it", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" })
    await page.goto("/date-picker.html")
    let bg = (): Promise<string> => page.locator(ROOT).evaluate((el) => getComputedStyle(el).backgroundColor)
    expect(await bg()).toBe("rgb(27, 27, 27)")
    await page.goto("/date-picker.html?page-theme=light")
    expect(await bg()).toBe("rgb(255, 255, 255)")
    await page.emulateMedia({ colorScheme: "light" })
    await page.goto("/date-picker.html?page-theme=dark")
    expect(await bg()).toBe("rgb(27, 27, 27)")
})

test("keyboard: APG grid moves, month paging, Enter selects, Tab reaches the time row", async ({ page }) => {
    await page.goto("/date-picker.html?theme=light")
    await page.locator(DAY(30)).focus()
    await page.keyboard.press("ArrowDown")
    await expect(page.locator("[data-yorozu-date-picker-title]")).toHaveText("December 2026")
    await expect(page.locator('[role="gridcell"][tabindex="0"]')).toHaveText("7")
    await page.keyboard.press("Shift+PageDown")
    await expect(page.locator("[data-yorozu-date-picker-title]")).toHaveText("December 2027")
    await page.keyboard.press("Shift+PageUp")
    await expect(page.locator("[data-yorozu-date-picker-title]")).toHaveText("December 2026")
    await page.keyboard.press("Home")
    await expect(page.locator('[role="gridcell"][tabindex="0"]')).toHaveText("7")
    await page.keyboard.press("End")
    await page.keyboard.press("Enter")
    await expect(page.locator('[aria-selected="true"]')).toHaveText("13")
    await page.keyboard.press("Tab")
    await expect(page.locator('[data-yorozu-date-picker-segment="hours"]')).toBeFocused()
    await page.keyboard.press("ArrowUp")
    await page.keyboard.press("Tab")
    await page.keyboard.press("ArrowUp")
    await page.keyboard.press("Enter")
    let commits = await page.evaluate(() => window.__dpCommits)
    expect(commits).toHaveLength(1)
    expect(await page.evaluate(() => window.__dp.value()?.getHours())).toBe(10)
    expect(await page.evaluate(() => window.__dp.value()?.getMinutes())).toBe(15)
})

test("past days are disabled and cannot be picked; prev month is disabled at min", async ({ page }) => {
    await page.goto("/date-picker.html?theme=light&empty=1")
    await page.locator(DAY(12)).click({ force: true })
    expect(await page.evaluate(() => window.__dp.value())).toBeNull()
    await expect(page.locator(DAY(12))).toHaveAttribute("aria-disabled", "true")
    await expect(page.locator('[data-yorozu-date-picker-nav="prev"]')).toHaveAttribute("aria-disabled", "true")
})

test("month transition animates with full motion and is instant with reduced motion", async ({ page }) => {
    await page.goto("/date-picker.html?theme=light")
    await page.locator('[data-yorozu-date-picker-nav="next"]').click()
    expect(await page.evaluate(() => document.getAnimations().length)).toBeGreaterThan(0)
    await page.emulateMedia({ reducedMotion: "reduce" })
    await page.goto("/date-picker.html?theme=light")
    await page.locator('[data-yorozu-date-picker-nav="next"]').click()
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
    await expect(page.locator("[data-yorozu-date-picker-title]")).toHaveText("December 2026")
})

test("forced colors: focus gets a real outline", async ({ page }) => {
    await page.emulateMedia({ forcedColors: "active" })
    await page.goto("/date-picker.html?theme=light")
    await page.locator(DAY(30)).focus()
    await page.keyboard.press("ArrowRight")
    let outline = await page
        .locator('[role="gridcell"][tabindex="0"]')
        .evaluate((el) => getComputedStyle(el).outlineStyle)
    expect(outline).toBe("solid")
})

test("arrows step one day and clamp at min; PageDown and PageUp change month; Space selects", async ({ page }) => {
    await openPicker(page)
    await page.locator(DAY(30)).focus()
    await page.keyboard.press("ArrowLeft")
    await expect(page.locator(FOCUSED)).toHaveAttribute("data-yorozu-date-picker-day", "2026-11-29")
    await page.keyboard.press("ArrowLeft")
    await expect(page.locator(FOCUSED)).toHaveAttribute("data-yorozu-date-picker-day", "2026-11-29")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(FOCUSED)).toHaveAttribute("data-yorozu-date-picker-day", "2026-11-30")
    await page.keyboard.press("PageDown")
    await expect(page.locator(TITLE)).toHaveText("December 2026")
    await expect(page.locator(FOCUSED)).toHaveText("30")
    await page.keyboard.press("PageUp")
    await expect(page.locator(TITLE)).toHaveText("November 2026")
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press("Space")
    await expect(page.locator('[aria-selected="true"]')).toHaveText("7")
    expect(await page.evaluate(() => window.__dpCommits)).toHaveLength(0)
})

test("click selects an enabled day; outside-month cells are hidden and do not select", async ({ page }) => {
    await openPicker(page)
    let before = await page.evaluate(() => window.__dp.value()?.toISOString() ?? null)
    let outside = page.locator("[data-yorozu-date-picker-day][data-outside]").first()
    await expect(outside).toHaveAttribute("aria-hidden", "true")
    await outside.click({ force: true })
    expect(await page.evaluate(() => window.__dp.value()?.toISOString() ?? null)).toBe(before)
    await page.locator('[data-yorozu-date-picker-nav="next"]').click()
    await page.locator(CELL("2026-12-15")).click()
    await expect(page.locator('[aria-selected="true"]')).toHaveAttribute("data-yorozu-date-picker-day", "2026-12-15")
    expect(await page.evaluate(() => window.__dp.value()?.getDate())).toBe(15)
})

test("max bound disables later days and the next-month button", async ({ page }) => {
    await openPicker(page)
    await page.evaluate(() => {
        window.__dp.setBounds(new Date(2026, 10, 29, 16, 40), new Date(2026, 11, 5, 23, 59))
    })
    await page.locator('[data-yorozu-date-picker-nav="next"]').click()
    await expect(page.locator(TITLE)).toHaveText("December 2026")
    await expect(page.locator('[data-yorozu-date-picker-nav="next"]')).toHaveAttribute("aria-disabled", "true")
    await expect(page.locator(CELL("2026-12-06"))).toHaveAttribute("aria-disabled", "true")
    await page.locator(CELL("2026-12-06")).click({ force: true })
    expect(await page.evaluate(() => window.__dp.value()?.getDate())).toBe(30)
    await page.locator(CELL("2026-12-05")).click()
    await expect(page.locator('[aria-selected="true"]')).toHaveAttribute("data-yorozu-date-picker-day", "2026-12-05")
    await page.locator(CELL("2026-12-05")).focus()
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(FOCUSED)).toHaveAttribute("data-yorozu-date-picker-day", "2026-12-05")
})

test("next month from 31 Jan lands on 28 Feb", async ({ page }) => {
    await openPicker(page)
    await page.evaluate(() => {
        window.__dp.setValue(new Date(2027, 0, 31, 9, 0))
    })
    await expect(page.locator(TITLE)).toHaveText("January 2027")
    await page.locator('[data-yorozu-date-picker-nav="next"]').click()
    await expect(page.locator(TITLE)).toHaveText("February 2027")
    await expect(page.locator(FOCUSED)).toHaveText("28")
})

test("time chips, digit typing, wrap, and spinbutton keys", async ({ page }) => {
    await openPicker(page)
    await page.locator('[data-yorozu-date-picker-chip="13:00"]').click()
    expect(await page.evaluate(() => window.__dp.value()?.getHours())).toBe(13)
    expect(await page.evaluate(() => window.__dp.value()?.getMinutes())).toBe(0)
    await expect(page.locator('[data-yorozu-date-picker-chip="13:00"]')).toHaveAttribute("aria-pressed", "true")
    let hours = page.locator(HOURS)
    let minutes = page.locator(MINUTES)
    await hours.focus()
    await hours.press("1")
    await hours.press("8")
    await expect(hours).toHaveText("18")
    await hours.press("End")
    await expect(hours).toHaveAttribute("aria-valuenow", "23")
    await hours.press("ArrowUp")
    await expect(hours).toHaveAttribute("aria-valuenow", "0")
    await hours.press("ArrowDown")
    await expect(hours).toHaveAttribute("aria-valuenow", "23")
    await hours.press("Home")
    await expect(hours).toHaveAttribute("aria-valuenow", "0")
    await hours.press("PageUp")
    await expect(hours).toHaveAttribute("aria-valuenow", "6")
    await hours.press("PageDown")
    await expect(hours).toHaveAttribute("aria-valuenow", "0")
    await minutes.focus()
    await minutes.press("End")
    await expect(minutes).toHaveAttribute("aria-valuenow", "59")
    await minutes.press("ArrowUp")
    await expect(minutes).toHaveAttribute("aria-valuenow", "0")
    await minutes.press("PageUp")
    await expect(minutes).toHaveAttribute("aria-valuenow", "15")
    await minutes.press("PageDown")
    await expect(minutes).toHaveAttribute("aria-valuenow", "0")
})

test("without a time row Enter and Space commit the day", async ({ page }) => {
    await openPicker(page, "theme=light&time=0")
    await expect(page.locator("[data-yorozu-date-picker-time]")).toHaveCount(0)
    await page.locator(DAY(30)).focus()
    await page.keyboard.press("Enter")
    expect(await page.evaluate(() => window.__dpCommits)).toHaveLength(1)
    expect(await page.evaluate(() => window.__dp.value()?.getHours())).toBe(0)
    await page.keyboard.press("ArrowLeft")
    await expect(page.locator(FOCUSED)).toHaveAttribute("data-yorozu-date-picker-day", "2026-11-29")
    await page.keyboard.press("Space")
    expect(await page.evaluate(() => window.__dpCommits)).toHaveLength(2)
    expect(await page.evaluate(() => window.__dp.value()?.getDate())).toBe(29)
})
