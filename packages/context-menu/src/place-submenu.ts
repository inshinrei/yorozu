import { MENU_VIEW_MARGIN_PX } from "./place-fixed"

export const MENU_SUBMENU_OFFSET_PX: number = -6

export type PlaceSubmenuInput = {
    item: DOMRect
    parent: DOMRect
    width: number
    height: number
    viewportWidth: number
    viewportHeight: number
    margin?: number
    offset?: number
}

export type PlaceSubmenuResult = {
    left: number
    top: number
    side: "right" | "left"
    origin: string
}

function clamp(n: number, min: number, max: number): number {
    if (max < min) return min
    return Math.min(Math.max(n, min), max)
}

export function placeSubmenu(input: PlaceSubmenuInput): PlaceSubmenuResult {
    let margin = input.margin ?? MENU_VIEW_MARGIN_PX
    let offset = input.offset ?? MENU_SUBMENU_OFFSET_PX
    let side: "right" | "left" = "right"
    let left = input.parent.right + offset + 4
    if (left + input.width > input.viewportWidth - margin) {
        side = "left"
        left = input.parent.left - input.width - offset - 4
    }
    left = clamp(left, margin, input.viewportWidth - input.width - margin)
    let top = clamp(input.item.top + offset, margin, input.viewportHeight - input.height - margin)
    return {
        left,
        top,
        side,
        origin: side === "right" ? "left top" : "right top",
    }
}
