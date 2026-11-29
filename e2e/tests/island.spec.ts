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
