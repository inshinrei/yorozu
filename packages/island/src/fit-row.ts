// "+N" overflow math for a single row of variable-width items (attachment tiles, avatars, chips) inside an island
// or a shelf: show as many items as fit; when some don't, reserve room for the overflow tile ("+N") and drop
// items from the end until it fits too. Pure; the host measures widths and renders.

export type FitRowInput = {
    // item widths in px, in display order
    widths: readonly number[]
    // row width available to items + overflow tile, in px
    available: number
    // gap between neighbours, in px
    gap?: number
    // width of the overflow tile; a function gets the hidden count (e.g. "+9" vs "+12")
    overflow: number | ((hidden: number) => number)
    // keep at least this many items visible even if the overflow tile then overflows (default 0)
    minVisible?: number
}

export type FitRowResult = {
    visible: number
    hidden: number
    // px used by the visible items, gaps and the overflow tile (if any)
    used: number
}

export function fitRow(input: FitRowInput): FitRowResult {
    let gap = Math.max(0, input.gap ?? 0)
    let n = input.widths.length
    let avail = Math.max(0, input.available)
    let minVisible = Math.max(0, Math.min(n, Math.floor(input.minVisible ?? 0)))
    let overflowW = (hidden: number): number =>
        typeof input.overflow === "function" ? input.overflow(hidden) : input.overflow

    let span = (count: number): number => {
        let w = 0
        for (let i = 0; i < count; i++) w += Math.max(0, input.widths[i] ?? 0)
        return w + gap * Math.max(0, count - 1)
    }

    if (span(n) <= avail) return { visible: n, hidden: 0, used: span(n) }

    let visible = n - 1
    for (; visible > minVisible; visible--) {
        let used = span(visible) + (visible > 0 ? gap : 0) + overflowW(n - visible)
        if (used <= avail) break
    }
    let used = span(visible) + (visible > 0 ? gap : 0) + overflowW(n - visible)
    return { visible, hidden: n - visible, used }
}
