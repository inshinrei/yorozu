import { expect, test, type Page } from "@playwright/test"
import { waitGone, waitOpacity } from "../helpers/wait"

const openConfirm = async (page: Page): Promise<{ x: number; y: number }> => {
    await page.goto("/confirm-tooltip.html")
    let trigger = page.locator("#open-confirm")
    let triggerBox = await trigger.boundingBox()
    expect(triggerBox).not.toBeNull()
    let x = triggerBox!.x + triggerBox!.width / 2
    let y = triggerBox!.y + triggerBox!.height / 2
    await trigger.click()
    await waitOpacity(page.locator("[data-yorozu-confirm]"), "1")
    return { x, y }
}

test("C1 panel shows below click, horizontally centered", async ({ page }) => {
    let click = await openConfirm(page)
    let box = await page.locator("[data-yorozu-confirm]").boundingBox()
    expect(box).not.toBeNull()
    expect(Math.abs(box!.y - click.y)).toBeLessThanOrEqual(12)
    expect(Math.abs(box!.x + box!.width / 2 - click.x)).toBeLessThanOrEqual(16)
})

test("C2 danger click hides", async ({ page }) => {
    await openConfirm(page)
    await page.locator("[data-yorozu-confirm-danger]").click()
    await waitGone(page.locator("[data-yorozu-confirm]"))
})

test("danger keyboard focus outline is none in both motion modes", async ({ page }) => {
    await openConfirm(page)
    await page.keyboard.press("Tab")
    let danger = page.locator("[data-yorozu-confirm-danger]")
    await expect(danger).toBeFocused()
    let read = (): Promise<{ style: string; width: string }> =>
        danger.evaluate((el) => {
            let style = getComputedStyle(el)
            return { style: style.outlineStyle, width: style.outlineWidth }
        })
    await page.emulateMedia({ reducedMotion: "no-preference" })
    let full = await read()
    expect(full.style).toBe("none")
    expect(full.width).toBe("0px")
    await page.emulateMedia({ reducedMotion: "reduce" })
    let reduced = await read()
    expect(reduced.style).toBe("none")
    expect(reduced.width).toBe("0px")
})

test("forced colors outlines the focused danger button", async ({ page }) => {
    await page.emulateMedia({ forcedColors: "active" })
    await openConfirm(page)
    await page.keyboard.press("Tab")
    let danger = page.locator("[data-yorozu-confirm-danger]")
    await expect(danger).toBeFocused()
    let outline = await danger.evaluate((el) => {
        let style = getComputedStyle(el)
        return { style: style.outlineStyle, width: style.outlineWidth }
    })
    expect(outline.style).not.toBe("none")
    expect(outline.width).not.toBe("0px")
})

test("C3 Tab to danger + Enter hides", async ({ page }) => {
    await openConfirm(page)
    await page.keyboard.press("Tab")
    await page.keyboard.press("Enter")
    await waitGone(page.locator("[data-yorozu-confirm]"))
})

test("C4 Escape hides", async ({ page }) => {
    await openConfirm(page)
    await page.keyboard.press("Escape")
    await waitGone(page.locator("[data-yorozu-confirm]"))
})

test("C5 outside pointerdown hides; inside does not", async ({ page }) => {
    await openConfirm(page)
    await page.locator("[data-yorozu-confirm-title]").click()
    await waitOpacity(page.locator("[data-yorozu-confirm]"), "1")
    await page.mouse.click(8, 8)
    await waitGone(page.locator("[data-yorozu-confirm]"))
})

test("Escape does not close when listenEsc is omitted", async ({ page }) => {
    await page.goto("/confirm-tooltip.html?esc=0")
    await page.locator("#open-confirm").click()
    await waitOpacity(page.locator("[data-yorozu-confirm]"), "1")
    await page.keyboard.press("Escape")
    await waitOpacity(page.locator("[data-yorozu-confirm]"), "1")
})

test("working lock ignores outside pointer, Escape, and history-back", async ({ page }) => {
    await page.goto("/confirm-tooltip.html?lock=1")
    await page.locator("#open-confirm").click()
    await waitOpacity(page.locator("[data-yorozu-confirm]"), "1")
    await page.mouse.click(8, 8)
    await waitOpacity(page.locator("[data-yorozu-confirm]"), "1")
    await page.keyboard.press("Escape")
    await waitOpacity(page.locator("[data-yorozu-confirm]"), "1")
    await page.goBack()
    await waitOpacity(page.locator("[data-yorozu-confirm]"), "1")
})

test("history-back hides the panel", async ({ page }) => {
    await openConfirm(page)
    await page.goBack()
    await waitGone(page.locator("[data-yorozu-confirm]"))
})

test("clamp near the corner stays in the viewport and does not flip above the pointer", async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 600 })
    await page.goto("/confirm-tooltip.html")
    let trigger = page.locator("#open-confirm-corner")
    let triggerBox = await trigger.boundingBox()
    expect(triggerBox).not.toBeNull()
    let clickY = triggerBox!.y + triggerBox!.height / 2
    await trigger.click()
    let panel = page.locator("[data-yorozu-confirm]")
    await waitOpacity(panel, "1")
    let box = await panel.boundingBox()
    expect(box).not.toBeNull()
    expect(box!.x).toBeGreaterThanOrEqual(16)
    expect(box!.y).toBeGreaterThanOrEqual(16)
    expect(box!.x + box!.width).toBeLessThanOrEqual(800 - 16)
    expect(box!.y + box!.height).toBeLessThanOrEqual(600 - 16)
    expect(box!.y).toBeLessThanOrEqual(clickY)
})
