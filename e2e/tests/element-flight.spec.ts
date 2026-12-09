import { expect, test } from "@playwright/test"

declare global {
    interface Window {
        __flightInk: () => { dx: number; dy: number; rootIds: number; childIds: number }
    }
}

test("the flight glyph lands on the target and the clone drops nested ids", async ({ page }) => {
    await page.goto("/element-flight.html")
    let delta = await page.evaluate(() => window.__flightInk())
    expect(Math.abs(delta.dx)).toBeLessThan(1)
    expect(Math.abs(delta.dy)).toBeLessThan(1)
    expect(delta.rootIds).toBe(1)
    expect(delta.childIds).toBe(1)
})
