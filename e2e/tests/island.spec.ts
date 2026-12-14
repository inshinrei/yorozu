import { expect, test } from "@playwright/test"

declare global {
    interface Window {
        __yorozuHistory: {
            createActionIsland: typeof import("@yorozu/island").createActionIsland
            createMenuSession: typeof import("@yorozu/context-menu").createMenuSession
        }
        __yorozuHistoryCloses: string[]
        __yorozuHistoryClose: () => void
    }
}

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

test("action island Escape closes", async ({ page }) => {
    await page.goto("/island.html")
    await page.locator("[data-action-island-open]").click()
    await expect(page.locator("[data-action-island]")).toHaveAttribute("data-phase", "open")
    await page.keyboard.press("Escape")
    await expect(page.locator("[data-action-island]")).toHaveAttribute("data-phase", "closed")
})

test("action island outside click does not activate the element below", async ({ page }) => {
    await page.goto("/island.html")
    await page.locator("[data-action-island-open]").click()
    await expect(page.locator("[data-action-island]")).toHaveAttribute("data-phase", "open")
    let under = page.locator("[data-action-island-under]")
    let box = await under.boundingBox()
    expect(box).not.toBeNull()
    await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2)
    await expect(under).toHaveAttribute("data-clicks", "0")
    await expect(page.locator("[data-action-island]")).toHaveAttribute("data-phase", "closed")
})

test("replacing an action island keeps the new one open and returns focus outside it", async ({ page }) => {
    await page.goto("/island.html")
    await page.evaluate(() => {
        let el = document.querySelector("[data-action-island]")
        let row = document.querySelector("[data-action-island-open]")
        if (!(el instanceof HTMLElement) || !(row instanceof HTMLButtonElement)) {
            throw new Error("missing action island markup")
        }
        el.style.display = "block"
        row.focus()
        let closes: string[] = []
        let source = (): DOMRect => new DOMRect(20, 20, 40, 40)
        let opts = {
            el,
            source,
            width: 280,
            height: (): number => 160,
            level: (): "low" => "low",
        }
        window.__yorozuHistory.createActionIsland({
            ...opts,
            point: { x: 40, y: 40 },
            label: "A",
            onClose: (reason) => {
                closes.push(`a:${reason}`)
            },
        })
        window.__yorozuHistory.createActionIsland({
            ...opts,
            point: { x: 40, y: 80 },
            label: "B",
            onClose: (reason) => {
                closes.push(`b:${reason}`)
            },
        })
        window.__yorozuHistoryCloses = closes
    })
    await page.waitForTimeout(300)
    await expect(page.locator("[data-action-island]")).toHaveAttribute("data-phase", "open")
    await expect.poll(() => page.evaluate(() => window.__yorozuHistoryCloses.slice())).toEqual([])
    await page.goBack()
    await expect(page.locator("[data-action-island]")).toHaveAttribute("data-phase", "closed")
    await expect.poll(() => page.evaluate(() => window.__yorozuHistoryCloses.slice())).toEqual(["b:history"])
    await expect(page.locator("[data-action-island-open]")).toBeFocused()
    await expect(page).toHaveURL(/island\.html/)
})

test("opening an island while a menu is closing does not orphan the menu history entry", async ({ page }) => {
    await page.goto("/island.html")
    await page.evaluate(() => {
        let el = document.querySelector("[data-action-island]")
        if (!(el instanceof HTMLElement)) throw new Error("missing action island markup")
        el.style.display = "block"
        let menu = document.createElement("div")
        menu.setAttribute("data-yorozu-menu", "")
        menu.tabIndex = -1
        menu.style.position = "fixed"
        document.body.append(menu)
        let closes: string[] = []
        let session = window.__yorozuHistory.createMenuSession({
            onClose: () => {},
            getDurationMs: () => 0,
            level: () => "low",
        })
        session.attach(menu)
        session.close("select")
        let island = window.__yorozuHistory.createActionIsland({
            el,
            point: { x: 40, y: 40 },
            width: 280,
            height: () => 160,
            label: "From menu",
            level: () => "low",
            onClose: (reason) => {
                closes.push(reason)
            },
        })
        window.__yorozuHistoryCloses = closes
        window.__yorozuHistoryClose = (): void => {
            island.close("button")
        }
    })
    await page.waitForTimeout(300)
    await expect(page.locator("[data-action-island]")).toHaveAttribute("data-phase", "open")
    await expect.poll(() => page.evaluate(() => window.__yorozuHistoryCloses.slice())).toEqual([])
    await page.evaluate(() => {
        window.__yorozuHistoryClose()
    })
    await expect(page.locator("[data-action-island]")).toHaveAttribute("data-phase", "closed")
    await expect.poll(() => page.evaluate(() => history.state)).toEqual(null)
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

test("backdropPassive: the dim backdrop lets pointer events through, outside press still closes", async ({ page }) => {
    await page.goto("/island.html?passive=1")
    await page.locator("[data-yorozu-island-trigger]").click()
    await expect(page.locator("[data-yorozu-island]")).toHaveAttribute("data-phase", "open")
    await expect(page.locator("[data-yorozu-island-backdrop]")).toHaveCSS("pointer-events", "none")
    let under = page.locator("[data-action-island-under]")
    let hit = await under.evaluate((el) => {
        let r = el.getBoundingClientRect()
        return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === el
    })
    expect(hit).toBe(true)
    await under.click()
    await expect(page.locator("[data-yorozu-island]")).toHaveAttribute("data-phase", "closed")
    await expect(under).toHaveAttribute("data-clicks", "1")
})

test("non-modal Escape outside leaves the island open and focus on the page", async ({ page }) => {
    await page.goto("/island.html?modal=0")
    await page.locator("[data-yorozu-island-trigger]").click()
    let island = page.locator("[data-yorozu-island]")
    await expect(island).toHaveAttribute("data-phase", "open")
    await expect(island).toHaveAttribute("aria-modal", "false")
    let pageButton = page.locator("[data-action-island-under]")
    await pageButton.focus()
    await page.keyboard.press("Escape")
    await expect(island).toHaveAttribute("data-phase", "open")
    await expect(pageButton).toBeFocused()
    await page.locator("[data-yorozu-island] input").focus()
    await page.keyboard.press("Escape")
    await expect(island).toHaveAttribute("data-phase", "closed")
})

test("default backdrop still takes pointer events while open", async ({ page }) => {
    await page.goto("/island.html")
    await page.locator("[data-yorozu-island-trigger]").click()
    await expect(page.locator("[data-yorozu-island]")).toHaveAttribute("data-phase", "open")
    await expect(page.locator("[data-yorozu-island-backdrop]")).toHaveCSS("pointer-events", "auto")
})
