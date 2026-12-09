import { expect, test, type Page } from "@playwright/test"
import { waitGone, waitMs, waitOpacity } from "../helpers/wait"

const menu = (page: Page) => page.locator("[data-yorozu-menu]")
const plusCenter = async (page: Page): Promise<{ x: number; y: number }> => {
    const r = await page.locator("#plus").boundingBox()
    if (r == null) throw new Error("no #plus")
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
}

test.beforeEach(async ({ page }) => {
    await page.goto("/context-menu-hover.html")
})

test("H1 hover opens after the intent delay and keeps focus where it was", async ({ page }) => {
    await page.locator("#field").focus()
    const c = await plusCenter(page)
    await page.mouse.move(c.x, c.y)
    await waitMs(80)
    expect(await menu(page).count()).toBe(0)
    await waitMs(140)
    await waitOpacity(menu(page), "1")
    await expect(page.locator("#field")).toBeFocused()
    await expect(page.locator("#plus")).toHaveAttribute("aria-expanded", "true")
})

test("H2 a quick pass over the plus opens nothing", async ({ page }) => {
    const c = await plusCenter(page)
    await page.mouse.move(c.x, c.y)
    await waitMs(60)
    await page.mouse.move(c.x + 300, c.y)
    await waitMs(250)
    expect(await menu(page).count()).toBe(0)
})

test("H3 moving up through the gap into the menu keeps it open", async ({ page }) => {
    const c = await plusCenter(page)
    await page.mouse.move(c.x, c.y)
    await waitOpacity(menu(page), "1")
    const item = await page.locator("#item-file").boundingBox()
    if (item == null) throw new Error("no item")
    await page.mouse.move(item.x + 20, item.y + item.height / 2, { steps: 12 })
    await waitMs(450)
    await waitOpacity(menu(page), "1")
})

test("H4 leaving closes after the grace, not before", async ({ page }) => {
    const c = await plusCenter(page)
    await page.mouse.move(c.x, c.y)
    await waitOpacity(menu(page), "1")
    await page.mouse.move(c.x + 400, c.y - 300)
    await waitMs(200)
    expect(await menu(page).count()).toBe(1)
    await waitGone(menu(page))
})

test("H5 click pins a hover-opened menu, second click closes", async ({ page }) => {
    const c = await plusCenter(page)
    await page.mouse.move(c.x, c.y)
    await waitOpacity(menu(page), "1")
    await page.mouse.click(c.x, c.y)
    await page.mouse.move(c.x + 400, c.y - 300)
    await waitMs(400)
    expect(await menu(page).count()).toBe(1)
    await page.mouse.move(c.x, c.y)
    await page.mouse.click(c.x, c.y)
    await waitGone(menu(page))
})

test("H6 keyboard opens on Enter with focus on the first item; disabled items are stops; Escape returns focus", async ({
    page,
}) => {
    await page.locator("#plus").focus()
    await page.keyboard.press("Enter")
    await expect(page.locator("#item-media")).toBeFocused()
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press("ArrowDown")
    await expect(page.locator("#item-poll")).toBeFocused()
    await page.keyboard.press("Enter")
    expect(await menu(page).count()).toBe(1)
    await page.keyboard.press("Escape")
    await waitGone(menu(page))
    await expect(page.locator("#plus")).toBeFocused()
})

test("H7 a programmatic click opens the menu", async ({ page }) => {
    await page.locator("#plus").evaluate((el) => (el as HTMLElement).click())
    await waitOpacity(menu(page), "1")
    await expect(page.locator("#item-media")).toBeFocused()
})

test("disabled focus fill is the same with and without reduced motion", async ({ page }) => {
    await page.locator("#plus").focus()
    await page.keyboard.press("Enter")
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press("ArrowDown")
    let poll = page.locator("#item-poll")
    await expect(poll).toBeFocused()
    let read = (): Promise<{ background: string; color: string }> =>
        poll.evaluate((el) => {
            let style = getComputedStyle(el)
            return { background: style.backgroundColor, color: style.color }
        })
    await page.emulateMedia({ reducedMotion: "no-preference" })
    let full = await read()
    expect(full.background).not.toBe("rgba(0, 0, 0, 0)")
    await page.emulateMedia({ reducedMotion: "reduce" })
    expect(await read()).toEqual(full)
})

test("forced colors outlines a focused disabled item", async ({ page }) => {
    await page.emulateMedia({ forcedColors: "active" })
    await page.locator("#plus").focus()
    await page.keyboard.press("Enter")
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press("ArrowDown")
    let poll = page.locator("#item-poll")
    await expect(poll).toBeFocused()
    let outline = await poll.evaluate((el) => {
        let style = getComputedStyle(el)
        return { style: style.outlineStyle, width: style.outlineWidth }
    })
    expect(outline.style).not.toBe("none")
    expect(outline.width).not.toBe("0px")
})

test("disabled focus tokens paint a focused disabled item", async ({ page }) => {
    await page.locator("#plus").focus()
    await page.keyboard.press("Enter")
    await waitOpacity(menu(page), "1")
    await page.locator("[data-yorozu-menu]").evaluate((el) => {
        el.style.setProperty("--yorozu-menu-item-disabled-focus", "rgb(10, 20, 30)")
        el.style.setProperty("--yorozu-menu-item-disabled-focus-color", "rgb(240, 241, 242)")
    })
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press("ArrowDown")
    let poll = page.locator("#item-poll")
    await expect(poll).toBeFocused()
    await expect(poll).toHaveCSS("background-color", "rgb(10, 20, 30)")
    await expect(poll).toHaveCSS("color", "rgb(240, 241, 242)")
})

test("H8 leaving the viewport closes after the grace", async ({ page }) => {
    const c = await plusCenter(page)
    await page.mouse.move(c.x, c.y)
    await waitOpacity(menu(page), "1")
    await page.evaluate(() => {
        document.documentElement.dispatchEvent(new PointerEvent("pointerleave", { pointerType: "mouse" }))
    })
    await waitMs(400)
    expect(await menu(page).count()).toBe(0)
})
