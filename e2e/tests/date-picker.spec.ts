import { expect, test, type Page } from "@playwright/test"

// Resolves a CSS colour (any syntax the browser computes, incl. color-mix) to sRGB by painting it, optionally
// composited over another colour, and returns the WCAG contrast ratio of fg over bg (bg over the picker surface).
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
const ROOT = "[data-yorozu-date-picker]"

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
            // let the 120ms background transition settle before sampling colours
            await page.waitForTimeout(250)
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
            // 29 Nov 09:00 is before min (16:40)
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
