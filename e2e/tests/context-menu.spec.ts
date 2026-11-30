import { expect, test, type Page } from "@playwright/test"
import { waitGone, waitMs, waitOpacity } from "../helpers/wait"

const openMenu = async (page: Page): Promise<void> => {
    await page.goto("/context-menu.html")
    await page.locator("#menu-target").click({ button: "right" })
    await waitOpacity(page.locator("[data-yorozu-menu]").first(), "1")
}

test("K1 right-click shows menu", async ({ page }) => {
    await page.goto("/context-menu.html")
    await page.locator("#menu-target").click({ button: "right" })
    await waitOpacity(page.locator("[data-yorozu-menu]"), "1")
})

test("K2 Escape hides", async ({ page }) => {
    await openMenu(page)
    await page.keyboard.press("Escape")
    await waitGone(page.locator("[data-yorozu-menu]"))
})

test("K3 hover #item-sub opens after delay", async ({ page }) => {
    await openMenu(page)
    await page.locator("#item-sub").dispatchEvent("pointerenter")
    await waitMs(100)
    expect(await page.locator('[data-yorozu-menu][data-menu="sub"]').count()).toBe(0)
    await waitMs(60)
    await waitOpacity(page.locator('[data-yorozu-menu][data-menu="sub"]'), "1")
})

test("K5 click stay keeps menu; click close hides", async ({ page }) => {
    await openMenu(page)
    await page.locator("#item-stay").click()
    await waitOpacity(page.locator("[data-yorozu-menu]"), "1")
    await page.locator("#item-close").click()
    await waitGone(page.locator("[data-yorozu-menu]"))
})

test("K6 outside pointerdown hides; item pointerdown does not", async ({ page }) => {
    await openMenu(page)
    await page.locator("#item-stay").click()
    await waitOpacity(page.locator("[data-yorozu-menu]"), "1")
    await page.mouse.click(8, 8)
    await waitGone(page.locator("[data-yorozu-menu]"))
})

test("ArrowDown from the open menu focuses the first enabled item", async ({ page }) => {
    await openMenu(page)
    await page.keyboard.press("ArrowDown")
    await expect(page.locator("#item-stay")).toBeFocused()
})

test("ArrowDown skips disabled items", async ({ page }) => {
    await openMenu(page)
    await page.keyboard.press("ArrowDown")
    await expect(page.locator("#item-stay")).toBeFocused()
    await page.keyboard.press("ArrowDown")
    await expect(page.locator("#item-close")).toBeFocused()
})

test("keyboard focus paints the hover fill and keeps the menu text color by default", async ({ page }) => {
    await openMenu(page)
    let close = page.locator("#item-close")
    let stay = page.locator("#item-stay")
    await close.hover()
    await expect(close).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
    let hoverBg = await close.evaluate((el) => getComputedStyle(el).backgroundColor)
    await page.mouse.move(0, 0)
    let restColor = await close.evaluate((el) => getComputedStyle(el).color)
    await page.keyboard.press("ArrowDown")
    await expect(stay).toBeFocused()
    await expect(stay).toHaveCSS("background-color", hoverBg)
    await expect(stay).toHaveCSS("color", restColor)
})

test("focus tokens paint keyboard focus apart from hover", async ({ page }) => {
    await openMenu(page)
    let menu = page.locator("[data-yorozu-menu]").first()
    await menu.evaluate((el) => {
        el.style.setProperty("--yorozu-menu-item-hover", "rgb(1, 2, 3)")
        el.style.setProperty("--yorozu-menu-item-focus", "rgb(10, 20, 30)")
        el.style.setProperty("--yorozu-menu-item-focus-color", "rgb(240, 241, 242)")
    })
    let close = page.locator("#item-close")
    let stay = page.locator("#item-stay")
    await close.hover()
    await expect(close).not.toBeFocused()
    await expect(close).toHaveCSS("background-color", "rgb(1, 2, 3)")
    await page.mouse.move(0, 0)
    await page.keyboard.press("ArrowDown")
    await expect(stay).toBeFocused()
    await expect(stay).toHaveCSS("background-color", "rgb(10, 20, 30)")
    await expect(stay).toHaveCSS("color", "rgb(240, 241, 242)")
    await stay.hover()
    await expect(stay).toBeFocused()
    await expect(stay).toHaveCSS("background-color", "rgb(10, 20, 30)")
})

test("reduced motion drops the item press scale", async ({ page }) => {
    const press = async (): Promise<{ active: boolean; transform: string }> => {
        let stay = page.locator("#item-stay")
        await stay.hover()
        await page.mouse.down()
        let pressed = await stay.evaluate((el) => ({
            active: el.matches(":active"),
            transform: getComputedStyle(el).transform,
        }))
        await page.mouse.up()
        return pressed
    }
    await page.emulateMedia({ reducedMotion: "no-preference" })
    await openMenu(page)
    let full = await press()
    expect(full.active).toBe(true)
    expect(full.transform).not.toBe("none")
    expect(full.transform).not.toBe("matrix(1, 0, 0, 1, 0, 0)")
    await page.emulateMedia({ reducedMotion: "reduce" })
    await openMenu(page)
    let reduced = await press()
    expect(reduced.active).toBe(true)
    expect(["none", "matrix(1, 0, 0, 1, 0, 0)"]).toContain(reduced.transform)
})

test("destructive text keeps its color on keyboard focus", async ({ page }) => {
    await openMenu(page)
    let menu = page.locator("[data-yorozu-menu]").first()
    let stay = page.locator("#item-stay")
    let close = page.locator("#item-close")
    await stay.evaluate((el) => {
        el.classList.add("destructive")
    })
    await menu.evaluate((el) => {
        el.style.setProperty("--yorozu-menu-item-focus", "rgb(10, 20, 30)")
        el.style.setProperty("--yorozu-menu-item-focus-color", "rgb(255, 255, 255)")
    })
    await page.keyboard.press("ArrowDown")
    await expect(stay).toBeFocused()
    await expect(stay).toHaveCSS("color", "rgb(229, 57, 53)")
    await expect(stay).toHaveCSS("background-color", "rgb(10, 20, 30)")
    await page.keyboard.press("ArrowDown")
    await expect(close).toBeFocused()
    await expect(close).toHaveCSS("background-color", "rgb(10, 20, 30)")
})

test("destructive focus tokens paint the same static fill with and without reduced motion", async ({ page }) => {
    const focusDestructive = async (): Promise<{ background: string; color: string }> => {
        await openMenu(page)
        let menu = page.locator("[data-yorozu-menu]").first()
        let stay = page.locator("#item-stay")
        await stay.evaluate((el) => {
            el.classList.add("destructive")
        })
        await menu.evaluate((el) => {
            el.style.setProperty("--yorozu-menu-destructive-focus", "rgb(198, 40, 40)")
            el.style.setProperty("--yorozu-menu-destructive-focus-color", "rgb(255, 255, 255)")
        })
        await page.keyboard.press("ArrowDown")
        await expect(stay).toBeFocused()
        return stay.evaluate((el) => {
            let style = getComputedStyle(el)
            return { background: style.backgroundColor, color: style.color }
        })
    }
    let painted = { background: "rgb(198, 40, 40)", color: "rgb(255, 255, 255)" }
    await page.emulateMedia({ reducedMotion: "no-preference" })
    expect(await focusDestructive()).toEqual(painted)
    await page.emulateMedia({ reducedMotion: "reduce" })
    expect(await focusDestructive()).toEqual(painted)
})

test("destructive hover token paints hover and the focus fill wins once focused", async ({ page }) => {
    await openMenu(page)
    let menu = page.locator("[data-yorozu-menu]").first()
    let stay = page.locator("#item-stay")
    await stay.evaluate((el) => {
        el.classList.add("destructive")
    })
    await menu.evaluate((el) => {
        el.style.setProperty("--yorozu-menu-destructive-hover", "rgb(253, 236, 234)")
        el.style.setProperty("--yorozu-menu-destructive-focus", "rgb(198, 40, 40)")
    })
    await stay.hover()
    await expect(stay).not.toBeFocused()
    await expect(stay).toHaveCSS("background-color", "rgb(253, 236, 234)")
    await page.keyboard.press("ArrowDown")
    await expect(stay).toBeFocused()
    await expect(stay).toHaveCSS("background-color", "rgb(198, 40, 40)")
})

test("a disabled destructive item stays transparent with destructive tokens set", async ({ page }) => {
    await openMenu(page)
    let menu = page.locator("[data-yorozu-menu]").first()
    let disabled = page.locator("#item-disabled")
    await disabled.evaluate((el) => {
        el.classList.add("destructive")
    })
    await menu.evaluate((el) => {
        el.style.setProperty("--yorozu-menu-destructive-hover", "rgb(253, 236, 234)")
        el.style.setProperty("--yorozu-menu-destructive-focus", "rgb(198, 40, 40)")
    })
    await page.keyboard.press("ArrowDown")
    await expect(page.locator("#item-stay")).toBeFocused()
    await page.keyboard.press("ArrowDown")
    await expect(page.locator("#item-close")).toBeFocused()
    await expect(disabled).toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
})

test("keyboard focus outline is none in both motion modes", async ({ page }) => {
    await openMenu(page)
    await page.keyboard.press("ArrowDown")
    let stay = page.locator("#item-stay")
    await expect(stay).toBeFocused()
    let read = (): Promise<{ style: string; width: string }> =>
        stay.evaluate((el) => {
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

test("forced colors outlines the keyboard-focused item", async ({ page }) => {
    await page.emulateMedia({ forcedColors: "active" })
    await openMenu(page)
    await page.keyboard.press("ArrowDown")
    let stay = page.locator("#item-stay")
    await expect(stay).toBeFocused()
    let outline = await stay.evaluate((el) => {
        let style = getComputedStyle(el)
        return { style: style.outlineStyle, width: style.outlineWidth }
    })
    expect(outline.style).not.toBe("none")
    expect(outline.width).not.toBe("0px")
})

test("Escape does not close when listenEsc is false", async ({ page }) => {
    await page.goto("/context-menu.html?esc=0")
    await page.locator("#menu-target").click({ button: "right" })
    await waitOpacity(page.locator("[data-yorozu-menu]").first(), "1")
    await page.keyboard.press("Escape")
    await waitOpacity(page.locator("[data-yorozu-menu]").first(), "1")
})

test("viewport flip near the corner keeps the menu on screen", async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 600 })
    await page.goto("/context-menu.html")
    let trigger = page.locator("#menu-target-corner")
    let triggerBox = await trigger.boundingBox()
    expect(triggerBox).not.toBeNull()
    let clickX = triggerBox!.x + triggerBox!.width / 2
    let clickY = triggerBox!.y + triggerBox!.height / 2
    await trigger.click({ button: "right" })
    let menu = page.locator("[data-yorozu-menu]").first()
    await waitOpacity(menu, "1")
    let box = await menu.boundingBox()
    expect(box).not.toBeNull()
    expect(box!.x).toBeGreaterThanOrEqual(16)
    expect(box!.y).toBeGreaterThanOrEqual(16)
    expect(box!.x + box!.width).toBeLessThanOrEqual(800 - 16)
    expect(box!.y + box!.height).toBeLessThanOrEqual(600 - 16)
    expect(box!.x).toBeLessThan(clickX)
    expect(box!.y).toBeLessThan(clickY)
})
