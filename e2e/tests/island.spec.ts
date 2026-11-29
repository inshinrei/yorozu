import { expect, test } from "@playwright/test"

test("clicking the trigger opens the island and focuses the input", async ({ page }) => {
    await page.goto("/island.html")
    await page.locator("[data-yorozu-island-trigger]").click()
    await expect(page.locator("[data-yorozu-island]")).toHaveAttribute("data-phase", "open")
    await expect(page.locator("[data-yorozu-island] input")).toBeFocused()
})

test("Escape on an empty input closes", async ({ page }) => {
    await page.goto("/island.html")
    await page.locator("[data-yorozu-island-trigger]").click()
    await expect(page.locator("[data-yorozu-island]")).toHaveAttribute("data-phase", "open")
    await page.keyboard.press("Escape")
    await expect(page.locator("[data-yorozu-island]")).toHaveAttribute("data-phase", "closed")
})

test("clicking outside closes", async ({ page }) => {
    await page.goto("/island.html")
    await page.locator("[data-yorozu-island-trigger]").click()
    await expect(page.locator("[data-yorozu-island]")).toHaveAttribute("data-phase", "open")
    await page.mouse.click(8, 8)
    await expect(page.locator("[data-yorozu-island]")).toHaveAttribute("data-phase", "closed")
})

test("open panel sits under the shell", async ({ page }) => {
    await page.goto("/island.html")
    await page.locator("[data-yorozu-island-trigger]").click()
    await expect(page.locator("[data-yorozu-island]")).toHaveAttribute("data-phase", "open")
    let shellBox = await page.locator("[data-yorozu-island-shell]").boundingBox()
    let panelBox = await page.locator("[data-yorozu-island-panel]").boundingBox()
    expect(shellBox).not.toBeNull()
    expect(panelBox).not.toBeNull()
    expect(Math.abs(panelBox!.x - shellBox!.x)).toBeLessThanOrEqual(1)
    expect(Math.abs(panelBox!.width - shellBox!.width)).toBeLessThanOrEqual(1)
    expect(Math.abs(panelBox!.y - (shellBox!.y + shellBox!.height + 8))).toBeLessThanOrEqual(1)
})
