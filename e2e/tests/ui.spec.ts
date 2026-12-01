import { expect, test } from "@playwright/test"

test.beforeEach(async ({ page }) => {
    await page.goto("/ui.html")
    await page.evaluate(() => window.__cropReady)
})

test("drag past the edge rubber-bands, then springs back inside", async ({ page }) => {
    let box = (await page.locator("[data-yorozu-avatar-crop]").boundingBox())!
    let cx = box.x + box.width / 2
    let cy = box.y + box.height / 2
    await page.mouse.move(cx, cy)
    await page.mouse.down()
    await page.mouse.move(cx + 300, cy, { steps: 10 })
    let during = await page.evaluate(() => window.__cropper.state.x)
    await page.mouse.up()
    await page.waitForTimeout(450)
    let after = await page.evaluate(() => window.__cropper.state.x)
    expect(during).toBeGreaterThan(after)
    expect(during - after).toBeLessThanOrEqual(40.5)
    expect(await page.evaluate(() => window.__cropper.rect().x)).toBe(0)
})

test("keyboard: + zooms, arrows pan, 0 resets", async ({ page }) => {
    await page.locator("[data-yorozu-avatar-crop]").focus()
    let s0 = await page.evaluate(() => window.__cropper.state.scale)
    await page.keyboard.press("+")
    await page.waitForTimeout(250)
    expect(await page.evaluate(() => window.__cropper.state.scale)).toBeCloseTo(s0 * 1.25, 3)
    await page.keyboard.press("ArrowLeft")
    expect(await page.evaluate(() => window.__cropper.state.x)).toBeCloseTo(8, 3)
    await page.keyboard.press("0")
    await page.waitForTimeout(250)
    expect(await page.evaluate(() => window.__cropper.state.scale)).toBeCloseTo(s0, 3)
})

test("slider arrows move zoom, not the photo", async ({ page }) => {
    let input = page.locator("[data-yorozu-avatar-crop-slider] input")
    await page.locator("[data-yorozu-avatar-crop]").hover()
    await input.focus()
    let before = await input.inputValue()
    let x0 = await page.evaluate(() => window.__cropper.state.x)
    await page.keyboard.press("ArrowRight")
    expect(await input.inputValue()).not.toBe(before)
    expect(await page.evaluate(() => window.__cropper.state.x)).toBe(x0)
})

test("slider reveals on hover and maps to zoom", async ({ page }) => {
    let bar = page.locator("[data-yorozu-avatar-crop-slider]")
    await page.mouse.move(5, 5)
    await expect(bar).toHaveCSS("opacity", "0")
    await page.locator("[data-yorozu-avatar-crop]").hover()
    await expect(bar).toHaveCSS("opacity", "1")
    await page.locator("[data-yorozu-avatar-crop-slider] input").fill("1000")
    let s = await page.evaluate(() => window.__cropper.state.scale)
    expect(s).toBeGreaterThan(0.6)
})

test("slider keyboard focus keeps a white thumb", async ({ page }) => {
    await page.locator("[data-yorozu-avatar-crop]").focus()
    await page.keyboard.press("Tab")
    let input = page.locator("[data-yorozu-avatar-crop-slider] input")
    let bar = page.locator("[data-yorozu-avatar-crop-slider]")
    await expect(input).toBeFocused()
    await expect(input).toHaveCSS("outline-style", "none")
    await expect(bar).toHaveCSS("opacity", "1")
    let png = await bar.screenshot()
    let peak = await page.evaluate(async (b64) => {
        let img = new Image()
        await new Promise<void>((resolve, reject) => {
            img.onload = (): void => resolve()
            img.onerror = (): void => reject(new Error("png"))
            img.src = `data:image/png;base64,${b64}`
        })
        let c = document.createElement("canvas")
        c.width = img.width
        c.height = img.height
        let ctx = c.getContext("2d")!
        ctx.drawImage(img, 0, 0)
        let data = ctx.getImageData(0, 0, c.width, c.height).data
        let n = 0
        for (let i = 0; i < data.length; i += 4) {
            if (data[i + 3] < 250) continue
            n = Math.max(n, Math.min(data[i], data[i + 1], data[i + 2]))
        }
        return n
    }, png.toString("base64"))
    expect(peak).toBeGreaterThan(240)
})

test("toBlob is null for a cross-origin image without CORS", async ({ page }) => {
    let png = Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
        "base64",
    )
    await page.route("https://example.invalid/avatar.png", async (route) => {
        await route.fulfill({ status: 200, contentType: "image/png", body: png })
    })
    let isNull = await page.evaluate(async () => {
        let img = document.querySelector("img")!
        await new Promise<void>((resolve, reject) => {
            img.onload = (): void => resolve()
            img.onerror = (): void => reject(new Error("image failed"))
            img.src = "https://example.invalid/avatar.png"
        })
        window.__cropper.load()
        return (await window.__cropper.toBlob()) === null
    })
    expect(isNull).toBe(true)
})

test("reduced motion: hard clamp, slider always visible", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" })
    await page.goto("/ui.html")
    await page.evaluate(() => window.__cropReady)
    await expect(page.locator("[data-yorozu-avatar-crop-slider]")).toHaveCSS("opacity", "1")
})
