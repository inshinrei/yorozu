import { expect, test } from "@playwright/test"

test.beforeEach(async ({ page }) => {
    await page.goto("/scroll-area.html")
    await page.locator("#scroller").waitFor()
})

test("overlay rail is visible after scroll", async ({ page }) => {
    let rail = page.locator("[data-yorozu-scroll-rail]")
    await expect(rail).toHaveCSS("opacity", "0")
    await page.locator("#scroller").evaluate((el) => {
        el.scrollTop = 80
    })
    await expect(rail).toHaveCSS("opacity", "1")
})

test("dragging the thumb changes scrollTop", async ({ page }) => {
    await page.locator("#scroller").evaluate((el) => {
        el.scrollTop = 80
    })
    let rail = page.locator("[data-yorozu-scroll-rail]")
    await expect(rail).toHaveCSS("opacity", "1")
    let t0 = await page.locator("#scroller").evaluate((el) => el.scrollTop)
    let box = (await page.locator("[data-yorozu-scroll-thumb]").boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 48, { steps: 8 })
    await page.mouse.up()
    let t1 = await page.locator("#scroller").evaluate((el) => el.scrollTop)
    expect(t1).toBeGreaterThan(t0)
})

test("native mode has no visible rail", async ({ page }) => {
    await page.locator("#scroller").evaluate((el) => {
        el.scrollTop = 80
    })
    await expect(page.locator("[data-yorozu-scroll-rail]")).toHaveCSS("opacity", "1")
    await page.evaluate(() => window.__sa.setMode("native"))
    await expect(page.locator("[data-yorozu-scroll-rail]")).toBeHidden()
})

test("hovering the rail grows the thumb", async ({ page }) => {
    await page.locator("#scroller").evaluate((el) => {
        el.scrollTop = 80
    })
    let rail = page.locator("[data-yorozu-scroll-rail]")
    let thumb = page.locator("[data-yorozu-scroll-thumb]")
    await expect(rail).toHaveCSS("opacity", "1")
    await expect(thumb).toHaveCSS("width", "4px")
    let box = (await rail.boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + box.height - 8)
    await expect(thumb).toHaveCSS("width", "8px")
})

test("destroy leaves no rail", async ({ page }) => {
    await expect(page.locator("[data-yorozu-scroll-rail]")).toHaveCount(1)
    await page.evaluate(() => window.__sa.destroy())
    await expect(page.locator("[data-yorozu-scroll-rail]")).toHaveCount(0)
})

test("wheel over the rail scrolls once, not twice", async ({ page }) => {
    await page.mouse.move(5, 5)
    await page.locator("#scroller").evaluate((el) => {
        el.scrollTop = 100
    })
    let rail = page.locator("[data-yorozu-scroll-rail]")
    await expect(rail).toHaveCSS("opacity", "1")
    let box = (await rail.boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + box.height - 8)
    await page.mouse.wheel(0, 100)
    await expect.poll(() => page.locator("#scroller").evaluate((el) => el.scrollTop)).toBe(200)
    await page.waitForTimeout(300)
    expect(await page.locator("#scroller").evaluate((el) => el.scrollTop)).toBe(200)
})

test("track click jumps under prefers-reduced-motion and glides otherwise", async ({ page }) => {
    for (let reduced of [true, false]) {
        await page.emulateMedia({ reducedMotion: reduced ? "reduce" : "no-preference" })
        await page.goto("/scroll-area.html")
        await page.mouse.move(5, 5)
        await page.locator("#scroller").evaluate((el) => {
            el.scrollTop = 1
            el.scrollTop = 0
        })
        let rail = page.locator("[data-yorozu-scroll-rail]")
        await expect(rail).toHaveCSS("opacity", "1")
        let box = (await rail.boundingBox())!
        await page.mouse.click(box.x + box.width / 2, box.y + box.height - 10)
        await page.waitForTimeout(40)
        let early = await page.locator("#scroller").evaluate((el) => el.scrollTop)
        if (reduced) expect(early).toBe(216)
        else expect(early).toBeLessThan(216)
    }
})

test("appending children re-measures the thumb without a scroll", async ({ page }) => {
    await page.locator("#scroller").evaluate((el) => {
        el.scrollTop = 40
    })
    await expect(page.locator("[data-yorozu-scroll-rail]")).toHaveCSS("opacity", "1")
    let thumb = page.locator("[data-yorozu-scroll-thumb]")
    let h0 = (await thumb.boundingBox())!.height
    await page.locator("#scroller").evaluate((el) => {
        let d = document.createElement("div")
        d.style.height = "4000px"
        el.append(d)
    })
    await expect.poll(async () => (await thumb.boundingBox())!.height).toBeLessThan(h0 - 5)
})

test("removing the scroller removes the rail", async ({ page }) => {
    await expect(page.locator("[data-yorozu-scroll-rail]")).toHaveCount(1)
    await page.locator("#scroller").evaluate((el) => {
        el.remove()
    })
    await expect(page.locator("[data-yorozu-scroll-rail]")).toHaveCount(0)
})

test.describe("touch", () => {
    test.use({ hasTouch: true })

    test("tap on a menu over the rail clicks the menu", async ({ page }) => {
        await page.mouse.move(5, 5)
        await page.locator("#scroller").evaluate((el) => {
            el.scrollTop = 80
        })
        let rail = page.locator("[data-yorozu-scroll-rail]")
        await expect(rail).toHaveCSS("opacity", "1")
        let box = (await rail.boundingBox())!
        let x = box.x + box.width / 2
        let y = box.y + box.height - 8
        await page.evaluate(
            ({ x, y }) => {
                let menu = document.createElement("div")
                menu.id = "edge-menu"
                menu.setAttribute("data-yorozu-menu", "")
                menu.style.cssText = `position:fixed;left:${x - 6}px;top:${y - 6}px;width:12px;height:12px`
                menu.addEventListener("pointerdown", () => {
                    menu.dataset.hit = "1"
                })
                document.body.append(menu)
            },
            { x, y },
        )
        let t0 = await page.locator("#scroller").evaluate((el) => el.scrollTop)
        await page.touchscreen.tap(x, y)
        expect(await page.locator("#edge-menu").getAttribute("data-hit")).toBe("1")
        expect(await page.locator("#scroller").evaluate((el) => el.scrollTop)).toBe(t0)
    })
})

test("theme: 'dark' on the session paints the dark thumb under a light page", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" })
    let bg = await page.evaluate(() => {
        let host = document.createElement("div")
        host.style.cssText = "height:100px;overflow:auto"
        document.body.append(host)
        let sa = (window as unknown as { __mk: (el: HTMLElement) => { rail: HTMLElement } }).__mk(host)
        return getComputedStyle(sa.rail).getPropertyValue("--yorozu-scroll-thumb-bg").trim()
    })
    expect(bg).toBe("rgba(255, 255, 255, 0.24)")
})

test("a click on a button under the shown rail reaches the button and does not page", async ({ page }) => {
    await page.locator("#scroller").evaluate((el) => {
        let b = document.createElement("button")
        b.id = "row-btn"
        b.textContent = "row"
        b.style.cssText = "display:block;width:100%;height:48px;position:relative;top:250px"
        b.addEventListener("click", () => b.setAttribute("data-clicked", ""))
        el.firstElementChild!.prepend(b)
        el.scrollTop = 100
    })
    let rail = page.locator("[data-yorozu-scroll-rail]")
    await expect(rail).toHaveCSS("opacity", "1")
    let r = (await rail.boundingBox())!
    let th = (await page.locator("[data-yorozu-scroll-thumb]").boundingBox())!
    let btn = (await page.locator("#row-btn").boundingBox())!
    let x = r.x + r.width / 2
    let y = btn.y + btn.height / 2
    expect(y > th.y + th.height || y < th.y).toBe(true)
    await page.mouse.move(x, y, { steps: 4 })
    await page.mouse.down()
    await page.mouse.up()
    await expect(page.locator("#row-btn")).toHaveAttribute("data-clicked", "")
    expect(await page.locator("#scroller").evaluate((el) => el.scrollTop)).toBe(100)
})

test("the empty track under the rail still pages", async ({ page }) => {
    await page.locator("#scroller").evaluate((el) => {
        el.scrollTop = 1
    })
    let rail = page.locator("[data-yorozu-scroll-rail]")
    await expect(rail).toHaveCSS("opacity", "1")
    let r = (await rail.boundingBox())!
    await page.mouse.move(r.x + r.width / 2, r.y + r.height - 10, { steps: 4 })
    await page.mouse.down()
    await page.mouse.up()
    await expect.poll(() => page.locator("#scroller").evaluate((el) => el.scrollTop)).toBeGreaterThan(100)
})
