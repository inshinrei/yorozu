export type SnapEdge = "left" | "right" | "top" | "bottom"
export type PanelDock = "top-left" | "top-right" | "bottom-left" | "bottom-right"
export type PanelBox = { x: number; y: number; w: number; h: number }
export type PanelAxisKey = "ArrowLeft" | "ArrowRight" | "ArrowUp" | "ArrowDown"
export type BoxContainer = { x: number; y: number; width: number; height: number }
export type PanelInsets = { top: number; right: number; bottom: number; left: number }

export const DEFAULT_DOCK: PanelDock = "top-right"
export const DEFAULT_INSET: PanelInsets = { top: 76, right: 24, bottom: 0, left: 0 }
export const DEFAULT_SIZE: { w: number; h: number } = { w: 400, h: 640 }
export const DEFAULT_MARGIN: number = 16
export const DEFAULT_SNAP_THRESHOLD: number = 48
export const DEFAULT_MIN_SIZE: { w: number; h: number } = { w: 360, h: 420 }
export const DEFAULT_NARROW_BELOW: number = 900
export const DEFAULT_NARROW_HEIGHT: number = 0.72

export function initialBox(input: {
    container: BoxContainer
    dock?: PanelDock
    explicitDock: boolean
    direction: "ltr" | "rtl"
    inset?: Partial<PanelInsets>
    size?: { w: number; h: number }
}): PanelBox {
    let dock = input.dock ?? DEFAULT_DOCK
    let inset: PanelInsets = {
        top: input.inset?.top ?? DEFAULT_INSET.top,
        right: input.inset?.right ?? DEFAULT_INSET.right,
        bottom: input.inset?.bottom ?? DEFAULT_INSET.bottom,
        left: input.inset?.left ?? DEFAULT_INSET.left,
    }
    let size = input.size ?? DEFAULT_SIZE
    if (input.direction === "rtl" && !input.explicitDock) {
        dock = mirrorDock(dock)
        inset = { top: inset.top, bottom: inset.bottom, left: inset.right, right: inset.left }
    }
    return dockedBox(input.container, dock, inset, size)
}

export function clampBox(
    box: PanelBox,
    container: BoxContainer,
    margin: number,
    minSize: { w: number; h: number },
): PanelBox {
    let innerW = Math.max(0, container.width - margin * 2)
    let innerH = Math.max(0, container.height - margin * 2)
    let w = Math.min(Math.max(box.w, minSize.w), innerW)
    let h = Math.min(Math.max(box.h, minSize.h), innerH)
    if (innerW < minSize.w) w = innerW
    if (innerH < minSize.h) h = innerH
    let minX = container.x + margin
    let minY = container.y + margin
    let maxX = container.x + container.width - margin - w
    let maxY = container.y + container.height - margin - h
    return {
        x: Math.min(Math.max(box.x, minX), Math.max(minX, maxX)),
        y: Math.min(Math.max(box.y, minY), Math.max(minY, maxY)),
        w,
        h,
    }
}

export function snapBox(
    box: PanelBox,
    container: BoxContainer,
    margin: number,
    threshold: number,
    minSize: { w: number; h: number },
): { box: PanelBox; edges: SnapEdge[] } {
    let leftLine = container.x + margin
    let rightLine = container.x + container.width - margin
    let topLine = container.y + margin
    let bottomLine = container.y + container.height - margin
    let next: PanelBox = { x: box.x, y: box.y, w: box.w, h: box.h }
    let edges: SnapEdge[] = []
    let leftDist = Math.abs(box.x - leftLine)
    let rightDist = Math.abs(box.x + box.w - rightLine)
    if (leftDist <= threshold && leftDist <= rightDist) {
        next.x = leftLine
        edges.push("left")
    } else if (rightDist <= threshold) {
        next.x = rightLine - box.w
        edges.push("right")
    }
    let topDist = Math.abs(box.y - topLine)
    let bottomDist = Math.abs(box.y + box.h - bottomLine)
    if (topDist <= threshold && topDist <= bottomDist) {
        next.y = topLine
        edges.push("top")
    } else if (bottomDist <= threshold) {
        next.y = bottomLine - box.h
        edges.push("bottom")
    }
    return { box: clampBox(next, container, margin, minSize), edges }
}

/** Edges whose margin line the box touches (within half a pixel). No movement: keyboard moves report edges without snapping. */
export function edgesAt(box: PanelBox, container: BoxContainer, margin: number): SnapEdge[] {
    let edges: SnapEdge[] = []
    if (Math.abs(box.x - (container.x + margin)) < 0.5) edges.push("left")
    else if (Math.abs(box.x + box.w - (container.x + container.width - margin)) < 0.5) edges.push("right")
    if (Math.abs(box.y - (container.y + margin)) < 0.5) edges.push("top")
    else if (Math.abs(box.y + box.h - (container.y + container.height - margin)) < 0.5) edges.push("bottom")
    return edges
}

export function moveBox(box: PanelBox, key: PanelAxisKey, step: number): PanelBox {
    if (key === "ArrowLeft") return { x: box.x - step, y: box.y, w: box.w, h: box.h }
    if (key === "ArrowRight") return { x: box.x + step, y: box.y, w: box.w, h: box.h }
    if (key === "ArrowUp") return { x: box.x, y: box.y - step, w: box.w, h: box.h }
    return { x: box.x, y: box.y + step, w: box.w, h: box.h }
}

export function resizeBox(box: PanelBox, key: PanelAxisKey, step: number, minSize: { w: number; h: number }): PanelBox {
    let w = box.w
    let h = box.h
    if (key === "ArrowLeft") w -= step
    if (key === "ArrowRight") w += step
    if (key === "ArrowUp") h -= step
    if (key === "ArrowDown") h += step
    return { x: box.x, y: box.y, w: Math.max(minSize.w, w), h: Math.max(minSize.h, h) }
}

export function narrowBox(container: BoxContainer, margin: number, height: number): PanelBox {
    let h = container.height * height
    return {
        x: container.x + margin,
        y: container.y + container.height - margin - h,
        w: Math.max(0, container.width - margin * 2),
        h,
    }
}

export function parsePanelBox(raw: string | null): PanelBox | null {
    if (raw == null) return null
    let value: unknown
    try {
        value = JSON.parse(raw)
    } catch {
        return null
    }
    if (value == null || typeof value !== "object" || Array.isArray(value)) return null
    let record = value as Record<string, unknown>
    if (
        !isFiniteNumber(record.x) ||
        !isFiniteNumber(record.y) ||
        !isFiniteNumber(record.w) ||
        !isFiniteNumber(record.h)
    ) {
        return null
    }
    return { x: record.x, y: record.y, w: record.w, h: record.h }
}

function mirrorDock(dock: PanelDock): PanelDock {
    if (dock === "top-right") return "top-left"
    if (dock === "top-left") return "top-right"
    if (dock === "bottom-right") return "bottom-left"
    return "bottom-right"
}

function dockedBox(
    container: BoxContainer,
    dock: PanelDock,
    inset: PanelInsets,
    size: { w: number; h: number },
): PanelBox {
    let x =
        dock === "top-right" || dock === "bottom-right"
            ? container.x + container.width - inset.right - size.w
            : container.x + inset.left
    let y =
        dock === "bottom-left" || dock === "bottom-right"
            ? container.y + container.height - inset.bottom - size.h
            : container.y + inset.top
    return { x, y, w: size.w, h: size.h }
}

function isFiniteNumber(value: unknown): value is number {
    return typeof value === "number" && Number.isFinite(value)
}
