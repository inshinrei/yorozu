import { expect, test, type Page } from "@playwright/test"

test.use({ hasTouch: true })

const touchDrag = async (page: Page, from: { x: number; y: number }, to: { x: number; y: number }): Promise<void> => {
    let client = await page.context().newCDPSession(page)
    let steps = 8
    await client.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [{ x: from.x, y: from.y, id: 0 }],
    })
    for (let i = 1; i <= steps; i += 1) {
        await client.send("Input.dispatchTouchEvent", {
            type: "touchMove",
            touchPoints: [
                {
                    x: from.x + ((to.x - from.x) * i) / steps,
                    y: from.y + ((to.y - from.y) * i) / steps,
                    id: 0,
                },
            ],
        })
    }
    await client.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
    })
    await client.detach()
}

test("a touch drag on the handle moves the panel and does not scroll the page", async ({ page }) => {
    await page.goto("/floating-panel.html")
    await page.locator("[data-open]").click()
    let panel = page.locator("[data-yorozu-floating-panel]")
    await expect(panel).toHaveAttribute("data-phase", "open")
    let handle = page.locator("[data-yorozu-floating-panel-handle]")
    await expect(handle).toHaveCSS("touch-action", "none")
    let box = await handle.boundingBox()
    expect(box).not.toBeNull()
    if (!box) return
    let from = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
    let before = await panel.evaluate((el) => el.getBoundingClientRect().top)
    await touchDrag(page, from, { x: from.x, y: from.y + 80 })
    await expect.poll(async () => panel.evaluate((el) => el.getBoundingClientRect().top)).toBeCloseTo(before + 80, 0)
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
})
