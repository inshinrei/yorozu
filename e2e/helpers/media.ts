import { expect, type Page } from "@playwright/test"
import { mouseDrag } from "./pointer"

export const viewer = (page: Page) => page.locator("[data-yorozu-media-viewer]")
export const openViewer = (page: Page) => page.locator('[data-yorozu-media-viewer][data-phase="open"]')
export const activeStage = (page: Page) => page.locator("[data-side=active] [data-yorozu-media-stage]")
export const activeZoom = (page: Page) => page.locator("[data-side=active] [data-yorozu-media-zoom]")
export const currentThumb = (page: Page) => page.locator("[data-yorozu-media-thumb][data-current]")

export const MEDIA_FILMSTRIP_MOBILE_MAX_PX: number = 640
export const MEDIA_FILMSTRIP_CURRENT_GAP_PX: number = 8

export async function waitOpen(page: Page): Promise<void> {
    await expect(openViewer(page)).toHaveCount(1)
}

export const MEDIA_CHROME_IDLE_E2E_MS: number = 80

export async function openMediaViewer(
    page: Page,
    id: string,
    opts?: {
        motion?: boolean
        ghost?: boolean
        strip?: "short"
        viewport?: { width: number; height: number }
        chromeIdleMs?: number
    },
): Promise<void> {
    let params = new URLSearchParams()
    if (opts?.motion) params.set("motion", "1")
    if (opts?.ghost) params.set("ghost", "1")
    if (opts?.strip === "short") params.set("strip", "short")
    if (opts?.chromeIdleMs != null) params.set("chromeIdle", String(opts.chromeIdleMs))
    let qs = params.toString()
    if (opts?.viewport) await page.setViewportSize(opts.viewport)
    await page.emulateMedia({ reducedMotion: opts?.motion ? "no-preference" : "reduce" })
    await page.goto(qs ? `/media-viewer.html?${qs}` : "/media-viewer.html")
    await page.locator(`[data-id="${id}"]`).click()
    await waitOpen(page)
}

export async function openFromThumb(page: Page, id: string, opts?: { motion?: boolean }): Promise<void> {
    await openMediaViewer(page, id, opts)
}

export async function dispatchViewportPointer(
    page: Page,
    type: "pointerdown" | "pointermove",
    pointerType: "mouse" | "touch",
): Promise<void> {
    await page.locator("[data-yorozu-media-viewport]").evaluate(
        (node, opts) => {
            node.dispatchEvent(
                new PointerEvent(opts.type, {
                    bubbles: true,
                    cancelable: true,
                    pointerId: 1,
                    pointerType: opts.pointerType,
                    isPrimary: true,
                    clientX: 200,
                    clientY: 200,
                    button: 0,
                    buttons: opts.type === "pointerdown" ? 1 : 0,
                }),
            )
        },
        { type, pointerType },
    )
}

export async function expectIndex(page: Page, index: number): Promise<void> {
    await expect(page.locator("[data-yorozu-media-thumb][data-current]")).toHaveCount(1)
    await expect(currentThumb(page)).toHaveAttribute("data-index", String(index))
}

export async function viewportCenter(page: Page): Promise<{ x: number; y: number }> {
    let box = await page.locator("[data-yorozu-media-viewport]").boundingBox()
    expect(box).not.toBeNull()
    return { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 }
}

export async function swipeViewport(page: Page, dx: number, dy: number): Promise<void> {
    let from = await viewportCenter(page)
    await mouseDrag(page, from, { x: from.x + dx, y: from.y + dy })
}

export async function swipeViewportHold(page: Page, dx: number, dy: number): Promise<void> {
    let from = await viewportCenter(page)
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(from.x + dx, from.y + dy, { steps: 12 })
}

export const MEDIA_VIEWER_WHEEL_RELEASE_MS: number = 140
export const MEDIA_VIEWER_SETTLE_MS: number = 250

export async function wheelViewport(page: Page, deltaX: number, deltaY: number): Promise<void> {
    await page.locator("[data-yorozu-media-viewport]").hover()
    await page.mouse.wheel(deltaX, deltaY)
}

export async function expectIndexNow(page: Page, index: number): Promise<void> {
    expect(await currentThumb(page).getAttribute("data-index")).toBe(String(index))
}

export async function thumbCenterDelta(page: Page): Promise<number | null> {
    let clip = await page.locator("[data-yorozu-media-filmstrip-clip]").boundingBox()
    let thumb = await currentThumb(page).boundingBox()
    if (clip == null || thumb == null) return null
    let clipCenter = clip.x + clip.width / 2
    let thumbCenter = thumb.x + thumb.width / 2
    return thumbCenter - clipCenter
}
