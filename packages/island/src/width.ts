export const ISLAND_REST_PX: number = 40

export function computeIslandWidth(opts: {
    anchor: DOMRect
    maxWidth: number
    viewportWidth: number
    marginPx?: number
}): number {
    let marginPx = opts.marginPx ?? 16
    let available = opts.viewportWidth - opts.anchor.left - marginPx
    return Math.min(opts.maxWidth, Math.max(ISLAND_REST_PX, available))
}
