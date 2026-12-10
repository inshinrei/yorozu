import { expect, test } from "@playwright/test"

type R217 = {
    session: { show: (c: unknown, d?: unknown) => string }
    mount: (closeButton: boolean) => () => void
}

declare global {
    interface Window {
        __r217: R217
    }
}

test.beforeEach(async ({ page }) => {
    await page.goto("/host-hooks.html")
    await page.locator("#scope").waitFor()
})

test("toast closeButton false: no ×, no gutter; default keeps both", async ({ page }) => {
    await page.evaluate(() => {
        window.__r217.mount(false)
        window.__r217.session.show({ text: "Saved", actions: [{ label: "Undo", run: () => {} }] }, 60_000)
    })
    let toast = page.locator("[data-yorozu-toast]")
    await expect(toast).toHaveAttribute("data-no-close", "")
    await expect(toast.locator("[data-yorozu-toast-close]")).toHaveCount(0)
    let pad = await toast.evaluate((el) => getComputedStyle(el).paddingInlineEnd)
    expect(pad).toBe("20px")
    await page.evaluate(() => {
        let b = document.querySelector("#toasts")!
        b.replaceChildren()
    })
    await page.reload()
    await page.evaluate(() => {
        window.__r217.mount(true)
        window.__r217.session.show("Saved", 60_000)
    })
    let padClose = await page.locator("[data-yorozu-toast]").evaluate((el) => getComputedStyle(el).paddingInlineEnd)
    await expect(page.locator("[data-yorozu-toast-close]")).toHaveCount(1)
    expect(parseFloat(padClose)).toBeGreaterThan(parseFloat(pad))
})

test("toast action skin tokens fill the action and draw no outline or border", async ({ page }) => {
    await page.evaluate(() => {
        let style = document.createElement("style")
        style.textContent = `[data-yorozu-toast] {
            --yorozu-toast-action-bg: rgb(10, 20, 30);
            --yorozu-toast-action-color: rgb(250, 250, 250);
            --yorozu-toast-action-radius: 999px;
            --yorozu-toast-action-hover-bg: rgb(40, 50, 60);
        }`
        document.head.append(style)
        window.__r217.mount(false)
        window.__r217.session.show({ text: "Saved", actions: [{ label: "Undo", run: () => {} }] }, 60_000)
    })
    let action = page.locator("[data-yorozu-toast-action]")
    await expect(action).toHaveCSS("background-color", "rgb(10, 20, 30)")
    await expect(action).toHaveCSS("color", "rgb(250, 250, 250)")
    await expect(action).toHaveCSS("border-top-left-radius", "999px")
    await action.hover()
    await expect(action).toHaveCSS("background-color", "rgb(40, 50, 60)")
    await expect(action).toHaveCSS("outline-style", "none")
})

test("toast: a host rule on [data-yorozu-toast] or the action keeps winning over the package defaults", async ({
    page,
}) => {
    await page.evaluate(() => {
        let style = document.createElement("style")
        style.textContent = `[data-yorozu-toast] { padding-inline-end: 4rem; }
        [data-yorozu-toast-action] { background: rgb(1, 2, 3); }`
        document.head.append(style)
        window.__r217.mount(true)
        window.__r217.session.show({ text: "Saved", actions: [{ label: "Undo", run: () => {} }] }, 60_000)
    })
    let toast = page.locator("[data-yorozu-toast]")
    let action = page.locator("[data-yorozu-toast-action]")
    await expect(toast).toHaveCSS("padding-inline-end", "64px")
    await expect(action).toHaveCSS("background-color", "rgb(1, 2, 3)")
    await action.hover()
    await expect(action).toHaveCSS("background-color", "rgb(1, 2, 3)")
})

test("toast: a host padding-inline-end wins on a toast with no close button", async ({ page }) => {
    await page.evaluate(() => {
        let style = document.createElement("style")
        style.textContent = `[data-yorozu-toast] { padding-inline-end: 4rem; }`
        document.head.append(style)
        window.__r217.mount(false)
        window.__r217.session.show("Saved", 60_000)
    })
    let toast = page.locator("[data-yorozu-toast]")
    await expect(toast).toHaveAttribute("data-no-close", "")
    await expect(toast).toHaveCSS("padding-inline-end", "64px")
})

test("menu rests at opacity 0 by default and honours --yorozu-menu-rest-opacity", async ({ page }) => {
    await expect(page.locator("#menu")).toHaveCSS("opacity", "0")
    await page
        .locator("#menu")
        .evaluate((el) => (el as HTMLElement).style.setProperty("--yorozu-menu-rest-opacity", "1"))
    await expect(page.locator("#menu")).toHaveCSS("opacity", "1")
})

test("[data-reduced] applies the reduced-motion block without the OS preference", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" })
    let slider = page.locator("#slider")
    let before = await slider.evaluate((el) => getComputedStyle(el).pointerEvents)
    await page.evaluate(() => document.documentElement.setAttribute("data-reduced", ""))
    await expect(slider).toHaveCSS("opacity", "1")
    await expect(slider).toHaveCSS("pointer-events", "auto")
    await expect(slider).toHaveCSS("transition-duration", "0s")
    expect(before).toBe("none")
    await page.evaluate(() => document.documentElement.removeAttribute("data-reduced"))
    await expect(slider).toHaveCSS("pointer-events", "none")
})

test("confirm scope: tokens in light, dark media, and data-theme override", async ({ page }) => {
    let scope = page.locator("#scope")
    await page.emulateMedia({ colorScheme: "light" })
    await expect(scope).toHaveCSS("background-color", "rgba(255, 255, 255, 0.72)")
    await expect(scope).toHaveCSS("outline-style", "none")
    await expect(scope).toHaveCSS("border-top-style", "none")
    await page.emulateMedia({ colorScheme: "dark" })
    let dark = await scope.evaluate((el) => getComputedStyle(el).backgroundColor)
    expect(dark).not.toBe("rgba(255, 255, 255, 0.72)")
    await page.emulateMedia({ colorScheme: "light" })
    await scope.evaluate((el) => el.setAttribute("data-theme", "dark"))
    await expect(scope).toHaveCSS("background-color", dark)
    await page.emulateMedia({ colorScheme: "dark" })
    await scope.evaluate((el) => el.setAttribute("data-theme", "light"))
    await expect(scope).toHaveCSS("background-color", "rgba(255, 255, 255, 0.72)")
})

test("confirm scope: danger button focus is a fill, not an outline", async ({ page }) => {
    await page.locator("[data-yorozu-confirm-danger]").focus()
    await page.keyboard.press("Shift+Tab")
    await page.keyboard.press("Tab")
    let btn = page.locator("[data-yorozu-confirm-danger]")
    await expect(btn).toHaveCSS("outline-style", "none")
})

test("playShake: high moves with the translate property, med dips opacity, low does nothing", async ({ page }) => {
    let r = await page.evaluate(async () => {
        let el = document.querySelector<HTMLElement>("#scope")!
        let out: Record<string, unknown> = {}
        for (let level of ["high", "med", "low"] as const) {
            let pb = window.__r217motion.playShake(el, { level: () => level })
            let anims = el.getAnimations()
            out[level] = {
                count: anims.length,
                props: anims.flatMap((a) =>
                    ((a.effect as KeyframeEffect).getKeyframes() as Keyframe[]).flatMap((k) =>
                        Object.keys(k).filter((n) => ["translate", "opacity", "transform"].includes(n)),
                    ),
                ),
            }
            await pb.done
            out[level + "After"] = el.getAnimations().length
        }
        return out
    })
    expect(r.high).toMatchObject({ count: 1 })
    expect((r.high as { props: string[] }).props).toContain("translate")
    expect((r.high as { props: string[] }).props).not.toContain("transform")
    expect((r.med as { props: string[] }).props).toContain("opacity")
    expect((r.med as { props: string[] }).props).not.toContain("translate")
    expect(r.low).toMatchObject({ count: 0 })
    expect([r.highAfter, r.medAfter, r.lowAfter]).toEqual([0, 0, 0])
})

test("playStagger cleanup leaves no animations on the rows", async ({ page }) => {
    let r = await page.evaluate(async () => {
        let makeRows = () =>
            Array.from({ length: 4 }, () => {
                let d = document.createElement("div")
                d.textContent = "row"
                document.body.append(d)
                return d
            })
        let run = async (cleanup: boolean) => {
            let rows = makeRows()
            let pb = window.__r217motion.playStagger(
                rows,
                [
                    { opacity: 0, translate: "0 8px" },
                    { opacity: 1, translate: "0 0" },
                ],
                { durationMs: 60, stepMs: 10, level: () => "high", cleanup },
            )
            await pb.done
            return rows.reduce((n, el) => n + el.getAnimations().length, 0)
        }
        return { kept: await run(false), cleaned: await run(true) }
    })
    expect(r.kept).toBe(4)
    expect(r.cleaned).toBe(0)
})

test("confirm actions: the gap above the actions row is 12px from the default token", async ({ page }) => {
    let gap = await page.evaluate(() => {
        let desc = document.querySelector<HTMLElement>("#scope [data-yorozu-confirm-desc]")!
        let actions = document.querySelector<HTMLElement>("#scope [data-yorozu-confirm-actions]")!
        return {
            start: getComputedStyle(actions).marginBlockStart,
            between: actions.getBoundingClientRect().top - desc.getBoundingClientRect().bottom,
        }
    })
    expect(gap.start).toBe("12px")
    expect(gap.between).toBeCloseTo(12, 1)
})

test("confirm actions: a host that sets the token to a single length keeps its own gap (host 6px)", async ({
    page,
}) => {
    let v = await page.evaluate(() => {
        let s = document.querySelector<HTMLElement>("#scope")!
        s.style.setProperty("--yorozu-confirm-actions-margin", "6px")
        let actions = document.querySelector<HTMLElement>("#scope [data-yorozu-confirm-actions]")!
        return [getComputedStyle(actions).marginBlockStart, getComputedStyle(actions).marginBlockEnd]
    })
    expect(v).toEqual(["6px", "0px"])
})
