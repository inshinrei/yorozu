import { COMPOSER_MENU_GAP_PX, type ViewportBox } from "./place-above"

export const ANCHORED_MARGIN_PX: number = 8
export const ANCHORED_ORIGIN_INSET_PX: number = 8

export type AnchorRect = {
    top: number
    left: number
    right: number
    bottom: number
}

export type PanelSize = {
    width: number
    height: number
}

export type AnchoredSide = "below" | "above"
export type AnchoredAlign = "start" | "center" | "end"

export type AnchoredPlacement = {
    top: number
    left: number
    side: AnchoredSide
    originX: number
    origin: string
}

export type PlaceAnchoredOptions = {
    side?: AnchoredSide
    align?: AnchoredAlign
    gapPx?: number
    marginPx?: number
    viewport?: ViewportBox
}

export function placeAnchored(anchor: AnchorRect, panel: PanelSize, options?: PlaceAnchoredOptions): AnchoredPlacement {
    let viewport = options?.viewport ?? { width: window.innerWidth, height: window.innerHeight }
    let gap = options?.gapPx ?? COMPOSER_MENU_GAP_PX
    let margin = options?.marginPx ?? ANCHORED_MARGIN_PX
    let requested = options?.side ?? "below"
    let align = options?.align ?? "center"
    let fitsBelow = anchor.bottom + gap + panel.height <= viewport.height - margin
    let fitsAbove = anchor.top - gap - panel.height >= margin
    let side: AnchoredSide = requested
    if (requested === "below" && !fitsBelow && fitsAbove) side = "above"
    if (requested === "above" && !fitsAbove && fitsBelow) side = "below"

    let top = side === "below" ? anchor.bottom + gap : anchor.top - gap - panel.height
    let anchorCenter = (anchor.left + anchor.right) / 2
    let rawLeft = anchorCenter - panel.width / 2
    if (align === "start") rawLeft = anchor.left
    if (align === "end") rawLeft = anchor.right - panel.width

    let maxLeft = viewport.width - margin - panel.width
    let left = maxLeft < margin ? margin : Math.min(Math.max(rawLeft, margin), maxLeft)

    let inset = panel.width >= 16 ? ANCHORED_ORIGIN_INSET_PX : 0
    let rawOrigin = anchorCenter - left
    let originX = panel.width === 0 ? 0 : Math.min(Math.max(rawOrigin, inset), panel.width - inset)
    let origin = side === "below" ? `${originX}px 0` : `${originX}px 100%`

    return { top, left, side, originX, origin }
}
