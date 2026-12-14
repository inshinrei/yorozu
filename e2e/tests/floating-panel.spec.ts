import { expect, test } from "@playwright/test"

declare global {
    interface Window {
        __panel: {
            moveTo: (x: number, y: number) => void
            box: () => { x: number; y: number; w: number; h: number }
            close: () => void
        }
    }
}

test("arrow keys leave a snapped edge", async ({ page }) => {
    await page.goto("/floating-panel.html")
    await page.locator("[data-open]").click()
    let panel = page.locator("[data-yorozu-floating-panel]")
    await expect(panel).toHaveAttribute("data-phase", "open")
    let edge = await page.evaluate(() => {
        let x = window.innerWidth - 16 - 400
        window.__panel.moveTo(x, 76)
        return x
    })
    await page.locator("[data-yorozu-floating-panel-handle]").focus()
    await page.keyboard.press("ArrowLeft")
    await expect(panel).toHaveCSS("left", `${String(edge - 24)}px`)
    await expect(panel).not.toHaveAttribute("data-snap", /right/)
    await page.keyboard.press("ArrowRight")
    await expect(panel).toHaveCSS("left", `${String(edge)}px`)
    await expect(panel).toHaveAttribute("data-snap", /right/)
})

test("a closed panel is not the hit target", async ({ page }) => {
    await page.goto("/floating-panel.html")
    await page.locator("[data-open]").click()
    let panel = page.locator("[data-yorozu-floating-panel]")
    await expect(panel).toHaveAttribute("data-phase", "open")
    let box = await panel.boundingBox()
    expect(box).not.toBeNull()
    if (!box) return
    await page.locator("[data-close]").click()
    await expect(panel).toHaveAttribute("data-phase", "closed")
    await expect(panel).toHaveCSS("visibility", "hidden")
    let hit = await page.evaluate(
        ({ x, y }) => {
            let node = document.elementFromPoint(x, y)
            let root = document.querySelector("[data-yorozu-floating-panel]")
            return root != null && node != null && (node === root || root.contains(node))
        },
        { x: box.x + box.width / 2, y: box.y + 24 },
    )
    expect(hit).toBe(false)
})

test("Escape inside moves focus to returnFocus", async ({ page }) => {
    await page.goto("/floating-panel.html")
    await page.locator("[data-open]").click()
    let panel = page.locator("[data-yorozu-floating-panel]")
    await expect(panel).toHaveAttribute("data-phase", "open")
    await page.locator("[data-yorozu-floating-panel-handle]").focus()
    await page.keyboard.press("Escape")
    await expect(panel).toHaveAttribute("data-phase", "closed")
    await expect(page.locator("[data-return]")).toBeFocused()
})

test("close leaves focus outside the panel", async ({ page }) => {
    await page.goto("/floating-panel.html")
    await page.locator("[data-open]").click()
    let panel = page.locator("[data-yorozu-floating-panel]")
    await expect(panel).toHaveAttribute("data-phase", "open")
    let back = page.locator("[data-return]")
    await back.focus()
    await page.evaluate(() => {
        window.__panel.close()
    })
    await expect(panel).toHaveAttribute("data-phase", "closed")
    await expect(back).toBeFocused()
})
