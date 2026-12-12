export function fitBars(src: ArrayLike<number>, count: number): Float32Array {
    let n = src.length
    let c = Math.max(0, Math.floor(count))
    let out = new Float32Array(c)
    if (!n || !c) return out
    for (let i = 0; i < c; i++) {
        if (n >= c) {
            let a = Math.floor((i * n) / c)
            let b = Math.max(a + 1, Math.floor(((i + 1) * n) / c))
            let m = 0
            for (let k = a; k < b; k++) {
                let sample = src[k] ?? 0
                if (sample > m) m = sample
            }
            out[i] = m
        } else {
            let p = ((i + 0.5) * n) / c - 0.5
            let a = Math.max(0, Math.floor(p))
            let b = Math.min(n - 1, a + 1)
            let t = Math.min(1, Math.max(0, p - a))
            out[i] = (src[a] ?? 0) * (1 - t) + (src[b] ?? 0) * t
        }
    }
    return out
}

export function barsForWidth(widthPx: number, barPx: number, gapPx: number): number {
    if (!Number.isFinite(widthPx) || !(barPx + gapPx > 0)) return 1
    return Math.max(1, Math.floor((widthPx + gapPx) / (barPx + gapPx)))
}
