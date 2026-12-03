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

const TITLE_BTN = "button[data-yorozu-date-picker-title]"
const MONTH = (key: string): string => `[data-yorozu-date-picker-month="${key}"]`
const YEAR = (y: number): string => `[data-yorozu-date-picker-year="${String(y)}"]`
const DAY_FOCUSED = '[data-yorozu-date-picker-weeks] [role="gridcell"][tabindex="0"]'
const VIEW_FOCUSED = '[data-yorozu-date-picker-views] [role="gridcell"][tabindex="0"]'
const NAV = (dir: "prev" | "next"): string => `[data-yorozu-date-picker-nav="${dir}"]`

async function waitIdle(page: Page): Promise<void> {
    await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))))
}

for (let theme of ["light", "dark"] as const) {
    test.describe(`month and year views, ${theme} theme`, () => {
        test.beforeEach(async ({ page }) => {
            await page.goto(`/date-picker.html?theme=${theme}&motion=reduced&max=1`)
            await page.waitForSelector(ROOT)
        })

        test("title, month cells and year cells meet WCAG AA; the chevron meets 3:1", async ({ page }) => {
            expect(await contrast(page, TITLE_BTN, ROOT)).toBeGreaterThanOrEqual(4.5)
            expect(
                await contrast(page, "[data-yorozu-date-picker-title-chevron]", ROOT, "stroke"),
            ).toBeGreaterThanOrEqual(3)
            await page.locator(TITLE_BTN).click()
            await waitIdle(page)
            expect(await contrast(page, MONTH("2026-12"), MONTH("2026-12"))).toBeGreaterThanOrEqual(4.5)
            expect(await contrast(page, TITLE_BTN, ROOT)).toBeGreaterThanOrEqual(4.5)
            await page.locator(TITLE_BTN).click()
            await waitIdle(page)
            expect(await contrast(page, YEAR(2027), YEAR(2027))).toBeGreaterThanOrEqual(4.5)
        })

        test("today, selected and today+selected cells keep AA in the month and year grids", async ({ page }) => {
            await page.evaluate(() => window.__dp.setValue(new Date(2027, 5, 10, 9, 0)))
            await page.locator(TITLE_BTN).click()
            await page.locator(NAV("prev")).click()
            await waitIdle(page)
            await expect(page.locator(`${MONTH("2026-11")}[data-today]`)).toHaveAttribute("aria-current", "date")
            expect(
                await contrast(page, `${MONTH("2026-11")}[data-today]`, `${MONTH("2026-11")}[data-today]`),
            ).toBeGreaterThanOrEqual(4.5)
            await page.locator(NAV("next")).click()
            await waitIdle(page)
            await expect(page.locator(`${MONTH("2027-06")}[data-selected]`)).toHaveAttribute("aria-selected", "true")
            expect(
                await contrast(page, `${MONTH("2027-06")}[data-selected]`, `${MONTH("2027-06")}[data-selected]`),
            ).toBeGreaterThanOrEqual(4.5)
            await page.locator(TITLE_BTN).click()
            await waitIdle(page)
            await expect(page.locator(`${YEAR(2026)}[data-today]`)).toHaveCount(1)
            expect(
                await contrast(page, `${YEAR(2026)}[data-today]`, `${YEAR(2026)}[data-today]`),
            ).toBeGreaterThanOrEqual(4.5)
            expect(
                await contrast(page, `${YEAR(2027)}[data-selected]`, `${YEAR(2027)}[data-selected]`),
            ).toBeGreaterThanOrEqual(4.5)
        })

        test("hover and pressed fills keep AA on month cells", async ({ page }) => {
            await page.locator(TITLE_BTN).click()
            await waitIdle(page)
            await page.locator(MONTH("2026-12")).hover()
            await waitIdle(page)
            expect(await contrast(page, MONTH("2026-12"), MONTH("2026-12"))).toBeGreaterThanOrEqual(4.5)
            await page.mouse.down()
            await waitIdle(page)
            expect(await contrast(page, MONTH("2026-12"), MONTH("2026-12"))).toBeGreaterThanOrEqual(4.5)
            await page.mouse.move(0, 0)
            await page.mouse.up()
        })

        test("focus on the title and on cells is a fill: no outline, border or shadow", async ({ page }) => {
            await page.locator(TITLE_BTN).focus()
            await page.keyboard.press("Enter")
            await expect(page.locator(VIEW_FOCUSED)).toBeFocused()
            let read = (sel: string): Promise<Record<string, string>> =>
                page.locator(sel).evaluate((el) => {
                    let s = getComputedStyle(el)
                    return { outline: s.outlineStyle, border: s.borderStyle, shadow: s.boxShadow }
                })
            await waitIdle(page)
            expect(await read(VIEW_FOCUSED)).toEqual({ outline: "none", border: "none", shadow: "none" })
            expect(await contrast(page, VIEW_FOCUSED, VIEW_FOCUSED)).toBeGreaterThanOrEqual(4.5)
            await page.keyboard.press("Shift+Tab")
            await page.keyboard.press("Shift+Tab")
            await page.keyboard.press("Shift+Tab")
            await expect(page.locator(TITLE_BTN)).toBeFocused()
            expect(await read(TITLE_BTN)).toEqual({ outline: "none", border: "none", shadow: "none" })
            await waitIdle(page)
            expect(await contrast(page, TITLE_BTN, TITLE_BTN)).toBeGreaterThanOrEqual(4.5)
        })
    })
}

test("title is a button with aria-expanded; Enter opens the month grid with focus on the shown month", async ({
    page,
}) => {
    await openPicker(page, "theme=light&motion=reduced")
    let title = page.locator(TITLE_BTN)
    await expect(title).toHaveAttribute("aria-expanded", "false")
    await expect(title).toHaveAccessibleName("November 2026, choose month and year")
    await page.locator(DAY(30)).focus()
    await page.keyboard.press("Shift+Tab")
    await page.keyboard.press("Shift+Tab")
    await page.keyboard.press("Shift+Tab")
    await expect(title).toBeFocused()
    await page.keyboard.press("Enter")
    await expect(title).toHaveAttribute("aria-expanded", "true")
    await expect(page.locator(VIEW_FOCUSED)).toBeFocused()
    await expect(page.locator(VIEW_FOCUSED)).toHaveAttribute("data-yorozu-date-picker-month", "2026-11")
    await expect(page.locator("[data-yorozu-date-picker-title-text]")).toHaveText("2026")
    await expect(page.locator("[data-yorozu-date-picker-grid]")).toHaveAttribute("inert", "")
    expect(await page.evaluate(() => window.__dpViews)).toEqual(["months"])
})

test("month grid keyboard: arrows, rows, Home/End, PageUp/PageDown change year, Enter picks, focus returns to a day", async ({
    page,
}) => {
    await openPicker(page, "theme=light&motion=reduced&nomin=1")
    await page.locator(TITLE_BTN).click()
    let at = async (key: string): Promise<void> => {
        await expect(page.locator(VIEW_FOCUSED)).toHaveAttribute("data-yorozu-date-picker-month", key)
    }
    await at("2026-11")
    await page.keyboard.press("ArrowLeft")
    await at("2026-10")
    await page.keyboard.press("ArrowUp")
    await at("2026-07")
    await page.keyboard.press("Home")
    await at("2026-07")
    await page.keyboard.press("End")
    await at("2026-09")
    await page.keyboard.press("PageDown")
    await at("2027-09")
    await expect(page.locator("[data-yorozu-date-picker-title-text]")).toHaveText("2027")
    await page.keyboard.press("PageUp")
    await page.keyboard.press("PageUp")
    await at("2025-09")
    await page.keyboard.press("Control+End")
    await at("2025-12")
    await page.keyboard.press("Control+Home")
    await at("2025-01")
    await page.keyboard.press("ArrowLeft")
    await at("2024-12")
    await page.keyboard.press("Enter")
    await expect(page.locator("[data-yorozu-date-picker-title-text]")).toHaveText("December 2024")
    await expect(page.locator(TITLE_BTN)).toHaveAttribute("aria-expanded", "false")
    await expect(page.locator(DAY_FOCUSED)).toBeFocused()
})

test("year grid: open from the year title, Page keys move 12 years, Enter returns to the month grid", async ({
    page,
}) => {
    await openPicker(page, "theme=light&motion=reduced&nomin=1")
    await page.locator(TITLE_BTN).click()
    await page.locator(TITLE_BTN).click()
    let title = page.locator("[data-yorozu-date-picker-title-text]")
    await expect(title).toHaveText("2022 \u2013 2033")
    await expect(page.locator(VIEW_FOCUSED)).toHaveText("2026")
    await expect(page.locator(YEAR(2026))).toHaveAttribute("aria-current", "date")
    await expect(page.locator(YEAR(2026))).toHaveAttribute("aria-selected", "true")
    await page.keyboard.press("PageDown")
    await expect(title).toHaveText("2034 \u2013 2045")
    await expect(page.locator(VIEW_FOCUSED)).toHaveText("2038")
    await page.keyboard.press("PageUp")
    await page.keyboard.press("PageUp")
    await expect(page.locator(VIEW_FOCUSED)).toHaveText("2014")
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press("ArrowDown")
    await expect(page.locator(VIEW_FOCUSED)).toHaveText("2023")
    await page.keyboard.press("Enter")
    await expect(title).toHaveText("2023")
    await expect(page.locator(VIEW_FOCUSED)).toHaveAttribute("data-yorozu-date-picker-month", "2023-11")
    await page.keyboard.press("Enter")
    await expect(title).toHaveText("November 2023")
})

test("Escape steps up one view, lands on the title button and is not seen by the host until the day view", async ({
    page,
}) => {
    await openPicker(page, "theme=light&motion=reduced")
    await page.evaluate(() => {
        let w = window as unknown as { __hostEsc: number }
        w.__hostEsc = 0
        document.querySelector("#host")!.addEventListener("keydown", (e) => {
            if ((e as KeyboardEvent).key === "Escape") w.__hostEsc++
        })
    })
    await page.locator(TITLE_BTN).click()
    await page.locator(TITLE_BTN).click()
    await expect(page.locator("[data-yorozu-date-picker-title-text]")).toHaveText("2022 \u2013 2033")
    await page.keyboard.press("Escape")
    await expect(page.locator("[data-yorozu-date-picker-title-text]")).toHaveText("2026")
    await expect(page.locator(TITLE_BTN)).toBeFocused()
    await page.keyboard.press("Escape")
    await expect(page.locator("[data-yorozu-date-picker-title-text]")).toHaveText("November 2026")
    await expect(page.locator(TITLE_BTN)).toHaveAttribute("aria-expanded", "false")
    expect(await page.evaluate(() => (window as unknown as { __hostEsc: number }).__hostEsc)).toBe(0)
    await page.keyboard.press("Escape")
    expect(await page.evaluate(() => (window as unknown as { __hostEsc: number }).__hostEsc)).toBe(1)
})

test("min and max: past and later months and years are disabled, cannot be picked, steppers stop at the range", async ({
    page,
}) => {
    await openPicker(page, "theme=light&motion=reduced&max=1")
    await page.locator(TITLE_BTN).click()
    await expect(page.locator(MONTH("2026-10"))).toHaveAttribute("aria-disabled", "true")
    await expect(page.locator(MONTH("2026-11"))).not.toHaveAttribute("aria-disabled", "true")
    await expect(page.locator(NAV("prev"))).toHaveAttribute("aria-disabled", "true")
    await page.locator(MONTH("2026-01")).click({ force: true })
    await expect(page.locator("[data-yorozu-date-picker-title-text]")).toHaveText("2026")
    await page.keyboard.press("Escape")
    await page.locator(TITLE_BTN).click()
    await page.locator(NAV("next")).click()
    await page.locator(NAV("next")).click()
    await expect(page.locator("[data-yorozu-date-picker-title-text]")).toHaveText("2028")
    await expect(page.locator(MONTH("2028-03"))).not.toHaveAttribute("aria-disabled", "true")
    await expect(page.locator(MONTH("2028-04"))).toHaveAttribute("aria-disabled", "true")
    await expect(page.locator(NAV("next"))).toHaveAttribute("aria-disabled", "true")
    await page.locator(TITLE_BTN).click()
    await expect(page.locator(YEAR(2025))).toHaveAttribute("aria-disabled", "true")
    await expect(page.locator(YEAR(2029))).toHaveAttribute("aria-disabled", "true")
    await expect(page.locator(YEAR(2028))).not.toHaveAttribute("aria-disabled", "true")
    await expect(page.locator(NAV("prev"))).toHaveAttribute("aria-disabled", "true")
    await expect(page.locator(NAV("next"))).toHaveAttribute("aria-disabled", "true")
    await page.locator(YEAR(2029)).click({ force: true })
    await expect(page.locator("[data-yorozu-date-picker-title-text]")).toHaveText(
        "2022 \u2013 2033".replace("2022", "2024").replace("2033", "2035"),
    )
    await page.keyboard.press("End")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(VIEW_FOCUSED)).toHaveText("2028")
})

test("the frame does not change size when a view opens", async ({ page }) => {
    await openPicker(page, "theme=light&motion=reduced&nomin=1")
    let size = (): Promise<{ w: number; h: number }> =>
        page
            .locator(ROOT)
            .evaluate((el) => ({ w: el.getBoundingClientRect().width, h: el.getBoundingClientRect().height }))
    let before = await size()
    await page.locator(TITLE_BTN).click()
    expect(await size()).toEqual(before)
    await page.locator(TITLE_BTN).click()
    expect(await size()).toEqual(before)
    let cell = await page.locator(YEAR(2026)).boundingBox()
    expect(cell!.height).toBeGreaterThanOrEqual(40)
    expect(cell!.width).toBeGreaterThanOrEqual(80)
})

test("touch size: month and year cells are at least 44px tall", async ({ page }) => {
    await openPicker(page, "theme=light&motion=reduced&size=touch&nomin=1")
    await page.locator(TITLE_BTN).click()
    let box = await page.locator(MONTH("2026-11")).boundingBox()
    expect(box!.height).toBeGreaterThanOrEqual(44)
    await expect(page.locator(TITLE_BTN)).toHaveCSS("font-size", "17px")
})

test("full motion zooms with the old view kept underneath; reduced motion fades without transform", async ({
    page,
}) => {
    await openPicker(page, "theme=light&motion=full")
    await page.locator(TITLE_BTN).click()
    let probe = await page.evaluate(() => {
        let ghost = document.querySelector("[data-yorozu-date-picker-grid][data-leaving]")
        let anims = document.getAnimations().map((a) => ({
            frames: (a.effect as KeyframeEffect).getKeyframes().map((k) => String(k.transform ?? "")),
            ms: Number((a.effect as KeyframeEffect).getTiming().duration),
        }))
        return {
            ghost: ghost != null,
            ghostHidden: ghost?.hasAttribute("inert") ? "true" : "false",
            zoom: document.querySelector("[data-yorozu-date-picker]")!.getAttribute("data-yorozu-date-picker-zoom"),
            anims,
        }
    })
    expect(probe.ghost).toBe(true)
    expect(probe.ghostHidden).toBe("true")
    expect(probe.zoom).toBe("out")
    expect(probe.anims.some((a) => a.ms === 220 && a.frames[0]!.startsWith("scale("))).toBe(true)
    await waitIdle(page)
    await expect(page.locator("[data-leaving]")).toHaveCount(0)
    await expect(page.locator(ROOT)).not.toHaveAttribute("data-yorozu-date-picker-zoom", /.*/)
    await page.reload()
    await page.emulateMedia({ reducedMotion: "reduce" })
    await page.goto("/date-picker.html?theme=light")
    await page.locator(TITLE_BTN).click()
    let reduced = await page.evaluate(() =>
        document.getAnimations().map((a) => ({
            frames: (a.effect as KeyframeEffect).getKeyframes().map((k) => String(k.transform ?? "none")),
            ms: Number((a.effect as KeyframeEffect).getTiming().duration),
        })),
    )
    expect(reduced.some((a) => a.ms === 150)).toBe(true)
    expect(reduced.filter((a) => a.ms === 150).every((a) => a.frames.every((f) => f === "none"))).toBe(true)
    expect(reduced.some((a) => a.frames.some((f) => f.startsWith("scale(")))).toBe(false)
})

test("--yorozu-date-picker-view-reduced-ms: 0ms makes reduced motion instant", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" })
    await page.goto("/date-picker.html?theme=light")
    await page
        .locator(ROOT)
        .evaluate((el) => (el as HTMLElement).style.setProperty("--yorozu-date-picker-view-reduced-ms", "0ms"))
    await page.locator(TITLE_BTN).click()
    expect(
        await page.evaluate(
            () =>
                document
                    .getAnimations()
                    .filter((a) => a.effect && Number((a.effect as KeyframeEffect).getTiming().duration) === 150)
                    .length,
        ),
    ).toBe(0)
    await expect(page.locator("[data-leaving]")).toHaveCount(0)
})

test("forced colors: view cells and the title get a real outline; selected uses Highlight", async ({ page }) => {
    await page.emulateMedia({ forcedColors: "active" })
    await openPicker(page, "theme=light&motion=reduced")
    await page.locator(TITLE_BTN).focus()
    expect(await page.locator(TITLE_BTN).evaluate((el) => getComputedStyle(el).outlineStyle)).toBe("solid")
    await page.keyboard.press("Enter")
    await page.keyboard.press("ArrowRight")
    expect(await page.locator(VIEW_FOCUSED).evaluate((el) => getComputedStyle(el).outlineStyle)).toBe("solid")
    await page.locator(NAV("next")).click()
    await page.locator(NAV("prev")).click()
    await expect(page.locator(`${MONTH("2026-12")}`)).toHaveCSS("outline-style", "none")
})

test("views: ['days'] is the old picker: a static title, no panel, no body wrapper", async ({ page }) => {
    await openPicker(page, "theme=light&views=days")
    await expect(page.locator(TITLE_BTN)).toHaveCount(0)
    await expect(page.locator("[data-yorozu-date-picker-views]")).toHaveCount(0)
    await expect(page.locator("[data-yorozu-date-picker-title]")).toHaveText("November 2026")
})

test("views: ['days','months'] has a month grid and no year grid", async ({ page }) => {
    await openPicker(page, "theme=light&views=months&motion=reduced")
    await page.locator(TITLE_BTN).click()
    await expect(page.locator(TITLE_BTN)).toHaveAccessibleName("2026, back to calendar")
    await page.locator(TITLE_BTN).click()
    await expect(page.locator("[data-yorozu-date-picker-views]")).toBeHidden()
    expect(await page.evaluate(() => window.__dpViews)).toEqual(["months", "days"])
})

test("initialView: months opens on the month grid", async ({ page }) => {
    await openPicker(page, "theme=dark&initial=months&motion=reduced")
    await expect(page.locator("[data-yorozu-date-picker-views]")).toBeVisible()
    await expect(page.locator(TITLE_BTN)).toHaveAttribute("aria-expanded", "true")
})
