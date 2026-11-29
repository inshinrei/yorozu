export type ActionIslandMode = "below" | "docked"

export type PlaceActionIslandInput = {
    point: { x: number; y: number }
    width: number
    height: number
    viewportWidth: number
    viewportHeight: number
    cursorOffset?: number
    cursorInset?: number
    margin?: number
    bottomDock?: number
    minHeight?: number
    maxHeight?: number
    prevMode?: ActionIslandMode | null
}

export type PlaceActionIslandResult = {
    left: number
    top: number | null
    bottom: number | null
    width: number
    mode: ActionIslandMode
    height: number
}

export const ACTION_ISLAND_CURSOR_OFFSET_PX: number = 8
export const ACTION_ISLAND_CURSOR_INSET_PX: number = 20
export const ACTION_ISLAND_MARGIN_PX: number = 12
export const ACTION_ISLAND_BOTTOM_DOCK_PX: number = 16
export const ACTION_ISLAND_MIN_HEIGHT_PX: number = 280
export const ACTION_ISLAND_MAX_HEIGHT_PX: number = 600

function clamp(n: number, min: number, max: number): number {
    if (max < min) return min
    return Math.min(Math.max(n, min), max)
}

export function placeActionIsland(input: PlaceActionIslandInput): PlaceActionIslandResult {
    let margin = input.margin ?? ACTION_ISLAND_MARGIN_PX
    let inset = input.cursorInset ?? ACTION_ISLAND_CURSOR_INSET_PX
    let offset = input.cursorOffset ?? ACTION_ISLAND_CURSOR_OFFSET_PX
    let bottomDock = input.bottomDock ?? ACTION_ISLAND_BOTTOM_DOCK_PX
    let minHeight = input.minHeight ?? ACTION_ISLAND_MIN_HEIGHT_PX
    let maxHeight = input.maxHeight ?? ACTION_ISLAND_MAX_HEIGHT_PX
    let vw = input.viewportWidth
    let vh = input.viewportHeight

    let width = Math.min(input.width, vw - 2 * margin)
    let left = clamp(input.point.x - inset, margin, vw - margin - width)
    let floor = Math.min(minHeight, vh - 2 * margin)
    let H0 = Math.max(floor, Math.min(input.height, maxHeight))
    let topCandidate = input.point.y + offset
    let mode: ActionIslandMode = topCandidate + H0 <= vh - margin ? "below" : "docked"
    if (input.prevMode === "docked") mode = "docked"

    let available = mode === "below" ? vh - topCandidate - margin : vh - bottomDock - margin
    let height = Math.round(Math.max(Math.min(minHeight, vh - 2 * margin), Math.min(H0, available)))

    if (mode === "below") {
        return { left, top: topCandidate, bottom: null, width, mode, height }
    }
    return { left, top: null, bottom: bottomDock, width, mode, height }
}
