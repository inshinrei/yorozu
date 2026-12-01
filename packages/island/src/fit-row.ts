export type FitRowInput = {
    widths: readonly number[]
    available: number
    gap?: number
    overflow: number | ((hidden: number) => number)
    minVisible?: number
}

export type FitRowResult = {
    visible: number
    hidden: number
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
