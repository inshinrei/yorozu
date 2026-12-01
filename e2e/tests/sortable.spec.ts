import { expect, test, type Locator, type Page } from "@playwright/test"
import { waitMs } from "../helpers/wait"

type Point = { x: number; y: number }

const boxCenter = (box: { x: number; y: number; width: number; height: number }): Point => ({
    x: box.x + box.width / 2,
    y: box.y + box.height / 2,
})

const joinDataKeys = async (list: Locator): Promise<string> => {
    return list
        .locator("[data-key]")
        .evaluateAll((nodes) => nodes.map((n) => (n as HTMLElement).dataset.key ?? "").join(","))
}

const itemTransforms = async (list: Locator): Promise<Array<{ key: string; transform: string }>> => {
    return list.locator("[data-key]").evaluateAll((nodes) =>
        nodes.map((n) => {
            let el = n as HTMLElement
            return { key: el.dataset.key ?? "", transform: el.style.transform }
        }),
    )
}

const parseTranslate3d = (transform: string): { x: number; y: number } | null => {
    let m = transform.match(/translate3d\(\s*(-?[\d.]+)px,\s*(-?[\d.]+)px/)
    if (m == null) return null
    return { x: Number(m[1]), y: Number(m[2]) }
}

const transformsCleared = (rows: Array<{ transform: string }>): boolean => {
    return rows.every((row) => {
        if (row.transform === "" || row.transform === "none") return true
        if (/scale\(1\.05\)/.test(row.transform)) return false
        let t = parseTranslate3d(row.transform)
        if (t == null) return !/translate/.test(row.transform)
        return t.x === 0 && t.y === 0
    })
}

const captureCenters = async (list: Locator): Promise<{ from: Point; to: Point }> => {
    let a = list.locator('[data-key="a"]')
    let c = list.locator('[data-key="c"]')
    await expect(a).toHaveCount(1)
    await expect(c).toHaveCount(1)
    let aBox = await a.boundingBox()
    let cBox = await c.boundingBox()
    expect(aBox).not.toBeNull()
    expect(cBox).not.toBeNull()
    return { from: boxCenter(aBox!), to: boxCenter(cBox!) }
}

const dragTowardWithoutUp = async (page: Page, from: Point, to: Point, first: Point): Promise<void> => {
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(first.x, first.y)
    await page.mouse.move(to.x, to.y, { steps: 12 })
}

const assertPreview = async (list: Locator, axis: "x" | "y" | "both"): Promise<void> => {
    expect(await joinDataKeys(list)).toBe("a,b,c,d")
    let rows = await itemTransforms(list)
    let dragged = rows.find((row) => row.key === "a")
    expect(dragged).toBeDefined()
    expect(dragged!.transform).toMatch(/scale\(1\.05\)/)
    let siblingShifted = rows.some((row) => {
        if (row.key === "a") return false
        let t = parseTranslate3d(row.transform)
        if (t == null) return false
        if (axis === "y") return t.y !== 0
        if (axis === "x") return t.x !== 0
        return t.x !== 0 || t.y !== 0
    })
    expect(siblingShifted).toBe(true)
}

test("S1 vertical drag a past c previews Y transforms then commits", async ({ page }) => {
    await page.goto("/sortable.html")
    let list = page.locator("#list-y")
    let { from, to } = await captureCenters(list)
    expect(to.y - from.y).toBeGreaterThanOrEqual(10)

    await dragTowardWithoutUp(page, from, to, { x: from.x, y: from.y + 12 })
    await assertPreview(list, "y")

    await page.mouse.up()
    await expect(page.locator("#order-y")).not.toHaveText("a,b,c,d")
    expect(await joinDataKeys(list)).not.toBe("a,b,c,d")
    expect(transformsCleared(await itemTransforms(list))).toBe(true)
})

test("S2 horizontal drag a past c previews X transforms then commits", async ({ page }) => {
    await page.goto("/sortable.html")
    let list = page.locator("#list-x")
    let { from, to } = await captureCenters(list)
    expect(to.x - from.x).toBeGreaterThanOrEqual(10)

    await dragTowardWithoutUp(page, from, to, { x: from.x + 12, y: from.y })
    await assertPreview(list, "x")

    await page.mouse.up()
    await expect(page.locator("#order-x")).not.toHaveText("a,b,c,d")
    expect(await joinDataKeys(list)).not.toBe("a,b,c,d")
    expect(transformsCleared(await itemTransforms(list))).toBe(true)
})

test("S3 both-axis wrap drag into the second row previews then commits", async ({ page }) => {
    await page.goto("/sortable.html")
    let list = page.locator("#list-both")
    let { from, to } = await captureCenters(list)
    expect(to.y).toBeGreaterThan(from.y)
    expect(Math.hypot(to.x - from.x, to.y - from.y)).toBeGreaterThanOrEqual(10)

    await dragTowardWithoutUp(page, from, to, { x: from.x, y: from.y + 12 })
    await assertPreview(list, "both")

    await page.mouse.up()
    await expect(page.locator("#order-both")).not.toHaveText("a,b,c,d")
    expect(await joinDataKeys(list)).not.toBe("a,b,c,d")
    expect(transformsCleared(await itemTransforms(list))).toBe(true)
})

test("click without 10px move does not change #order-y", async ({ page }) => {
    await page.goto("/sortable.html")
    await expect(page.locator("#order-y")).toHaveText("a,b,c,d")
    let item = page.locator('#list-y [data-key="a"]')
    let box = await item.boundingBox()
    expect(box).not.toBeNull()
    let from = boxCenter(box!)
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(from.x + 2, from.y + 2)
    await page.mouse.up()
    await expect(page.locator("#order-y")).toHaveText("a,b,c,d")
})

test("pointercancel restores order and transforms", async ({ page }) => {
    await page.goto("/sortable.html")
    let list = page.locator("#list-y")
    let { from, to } = await captureCenters(list)
    await dragTowardWithoutUp(page, from, to, { x: from.x, y: from.y + 12 })
    await assertPreview(list, "y")
    await page.evaluate(() => {
        document.dispatchEvent(
            new PointerEvent("pointercancel", {
                bubbles: true,
                cancelable: true,
                pointerId: 1,
                isPrimary: true,
            }),
        )
    })
    await expect(page.locator("#order-y")).toHaveText("a,b,c,d")
    expect(await joinDataKeys(list)).toBe("a,b,c,d")
    expect(transformsCleared(await itemTransforms(list))).toBe(true)
})

test("HOLD activation: early move does not reorder; still press then drag does", async ({ page }) => {
    await page.goto("/sortable.html")
    await expect(page.locator("#order-hold")).toHaveText("a,b,c,d,e,f,g,h")
    let list = page.locator("#list-hold")
    let a = list.locator('[data-key="a"]')
    let c = list.locator('[data-key="c"]')
    let aBox = await a.boundingBox()
    let cBox = await c.boundingBox()
    expect(aBox).not.toBeNull()
    expect(cBox).not.toBeNull()
    let from = boxCenter(aBox!)
    let to = boxCenter(cBox!)

    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(from.x + 8, from.y)
    await page.mouse.up()
    await expect(page.locator("#order-hold")).toHaveText("a,b,c,d,e,f,g,h")

    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await waitMs(220)
    await page.mouse.move(to.x, to.y, { steps: 12 })
    await page.mouse.up()
    await expect(page.locator("#order-hold")).not.toHaveText("a,b,c,d,e,f,g,h")
})

test("keyboard grab ArrowDown drop reorders #list-y", async ({ page }) => {
    await page.goto("/sortable.html")
    let list = page.locator("#list-y")
    await page.locator('#list-y [data-key="a"]').focus()
    await page.keyboard.press("Space")
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press("Space")
    await expect(page.locator("#order-y")).toHaveText("b,c,d,a")
    expect(transformsCleared(await itemTransforms(list))).toBe(true)
})

test("keyboard grab Escape restores #list-y", async ({ page }) => {
    await page.goto("/sortable.html")
    await page.locator('#list-y [data-key="a"]').focus()
    await page.keyboard.press("Space")
    await page.keyboard.press("Escape")
    await expect(page.locator("#order-y")).toHaveText("a,b,c,d")
})

test("pointer preview Escape restores without a host listener", async ({ page }) => {
    await page.goto("/sortable.html")
    let list = page.locator("#list-y")
    let { from, to } = await captureCenters(list)
    await dragTowardWithoutUp(page, from, to, { x: from.x, y: from.y + 12 })
    await assertPreview(list, "y")
    await page.keyboard.press("Escape")
    await expect(page.locator("#order-y")).toHaveText("a,b,c,d")
    expect(await joinDataKeys(list)).toBe("a,b,c,d")
    expect(transformsCleared(await itemTransforms(list))).toBe(true)
})

test("keyboard grab drop reorders #list-both", async ({ page }) => {
    await page.goto("/sortable.html")
    await page.locator('#list-both [data-key="a"]').focus()
    await page.keyboard.press("Space")
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press("Space")
    await expect(page.locator("#order-both")).not.toHaveText("a,b,c,d")
})

test("keyboard grab Tab away cancels #list-y", async ({ page }) => {
    await page.goto("/sortable.html")
    await page.locator('#list-y [data-key="a"]').focus()
    await page.keyboard.press("Space")
    await page.keyboard.press("Tab")
    await expect(page.locator("#order-y")).toHaveText("a,b,c,d")
})

test("pinned block: a drag past the last pinned row stays inside the block", async ({ page }) => {
    await page.goto("/sortable.html")
    let list = page.locator("#list-pins")
    let p1 = list.locator('[data-key="p1"]')
    let u1 = list.locator('[data-key="u1"]')
    let u1Before = await u1.boundingBox()
    let p3Before = await list.locator('[data-key="p3"]').boundingBox()
    let from = boxCenter((await p1.boundingBox())!)
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(from.x, from.y + 14)
    await page.mouse.move(from.x, from.y + 400, { steps: 12 })
    let dragged = await p1.boundingBox()
    let liftPad = Math.ceil(p3Before!.height * (1.05 - 1))
    expect(dragged!.y + dragged!.height).toBeLessThanOrEqual(p3Before!.y + p3Before!.height + liftPad)
    expect(dragged!.y + dragged!.height).toBeLessThanOrEqual(u1Before!.y + liftPad)
    await page.mouse.up()
    await expect(page.locator("#order-pins")).toHaveText("p2,p3,p1,u1,u2")
    expect((await u1.boundingBox())!.y).toBe(u1Before!.y)
})

test("pinned block: Escape cancels a pointer drag", async ({ page }) => {
    await page.goto("/sortable.html")
    let list = page.locator("#list-pins")
    let from = boxCenter((await list.locator('[data-key="p1"]').boundingBox())!)
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(from.x, from.y + 14)
    await page.mouse.move(from.x, from.y + 80, { steps: 8 })
    await page.keyboard.press("Escape")
    await page.mouse.up()
    await expect(page.locator("#order-pins")).toHaveText("p1,p2,p3,u1,u2")
})

test("pinned block: Enter on a row button still clicks it, Alt+Arrow moves it with moveBy", async ({ page }) => {
    await page.goto("/sortable.html")
    let list = page.locator("#list-pins")
    await list.locator('[data-key="p1"]').focus()
    await page.keyboard.press("Enter")
    await expect(page.locator("#clicks-pins")).toHaveText("1")
    await expect(page.locator("#order-pins")).toHaveText("p1,p2,p3,u1,u2")
    await page.keyboard.press("Alt+ArrowDown")
    await expect(page.locator("#order-pins")).toHaveText("p2,p1,p3,u1,u2")
    await page.keyboard.press("Alt+ArrowDown")
    await page.keyboard.press("Alt+ArrowDown")
    await expect(page.locator("#order-pins")).toHaveText("p2,p3,p1,u1,u2")
    await page.keyboard.press("Alt+ArrowUp")
    await expect(page.locator("#order-pins")).toHaveText("p2,p1,p3,u1,u2")
})
