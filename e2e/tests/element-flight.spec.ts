import { expect, test } from "@playwright/test"

declare global {
    interface Window {
        __flightInk: () => { dx: number; dy: number; ids: number }
    }
}

test("the flight glyph is centered in the ghost and does not copy its id", async ({ page }) => {
    await page.goto("/element-flight.html")
    let delta = await page.evaluate(() => window.__flightInk())
    expect(Math.abs(delta.dx)).toBeLessThan(1)
    expect(Math.abs(delta.dy)).toBeLessThan(1)
    expect(delta.ids).toBe(1)
})
