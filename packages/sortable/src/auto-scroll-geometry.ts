import { edgeDelta1d, type EdgeRange } from "@yorozu/interactions"

export type { EdgeRange }
export type ViewportRect = { top: number; bottom: number }

export function computeAutoScrollDelta1d(pointer: number, range: EdgeRange, zone: number, maxStep: number): number {
    return edgeDelta1d(pointer, range, zone, maxStep, "stop")
}

export function computeAutoScrollDelta(pointerY: number, rect: ViewportRect, zone: number, maxStep: number): number {
    return computeAutoScrollDelta1d(pointerY, { start: rect.top, end: rect.bottom }, zone, maxStep)
}

export function computeAutoScrollDeltaX(
    pointerX: number,
    rect: { left: number; right: number },
    zone: number,
    maxStep: number,
): number {
    return computeAutoScrollDelta1d(pointerX, { start: rect.left, end: rect.right }, zone, maxStep)
}
