export const SCROLL_AREA_THUMB_MIN_PX: number = 32
export const SCROLL_AREA_RAIL_PX: number = 12
export const SCROLL_AREA_INSET_PX: number = 2
export const SCROLL_AREA_MIN_LEN_PX: number = 40
export const SCROLL_AREA_IDLE_MS: number = 900

export type ScrollAreaMode = "native" | "overlay"

export type ScrollMetrics = {
    boxTop: number
    boxRight: number
    boxHeight: number
    boxWidth: number
    clientHeight: number
    scrollHeight: number
    scrollTop: number
    insetTop: number
    insetBottom: number
    pad: number
    rail: number
    thumbMin: number
}

export type ScrollGeom = {
    overflow: boolean
    top: number
    left: number
    len: number
    thumbLen: number
    thumbOffset: number
    max: number
}

export function scrollGeom(m: ScrollMetrics): ScrollGeom {
    let top = m.boxTop + m.insetTop + m.pad
    let len = Math.max(0, m.boxHeight - m.insetTop - m.insetBottom - 2 * m.pad)
    let left = m.boxRight - m.rail - m.pad
    let max = m.scrollHeight - m.clientHeight
    let ratio = m.scrollHeight > 0 ? m.clientHeight / m.scrollHeight : 1
    let thumbLen = Math.max(m.thumbMin, len * ratio)
    let thumbOffset = max > 0 ? (m.scrollTop / max) * (len - thumbLen) : 0
    return {
        overflow: max > 1 && len > SCROLL_AREA_MIN_LEN_PX && m.boxWidth > 0,
        top,
        left,
        len,
        thumbLen,
        thumbOffset,
        max,
    }
}

export function parseCssPx(raw: string, fallback: number): number {
    let s = raw.trim().toLowerCase()
    let n = Number.parseFloat(s)
    if (!Number.isFinite(n)) return fallback
    if (s.endsWith("px")) return n
    if (/[a-z%]/.test(s)) return fallback
    return n
}

export function parseCssMs(raw: string, fallback: number): number {
    let s = raw.trim().toLowerCase()
    let n = Number.parseFloat(s)
    if (!Number.isFinite(n)) return fallback
    if (s.endsWith("ms")) return n
    if (s.endsWith("s")) return n * 1000
    if (/[a-z%]/.test(s)) return fallback
    return n
}

export function scrollDragK(g: ScrollGeom): number {
    return g.max / Math.max(1, g.len - g.thumbLen)
}

function navigatorScrollHint(): string {
    if (typeof navigator === "undefined") return ""
    let nav = navigator as Navigator & { userAgentData?: { platform?: string } }
    return [nav.userAgentData?.platform, nav.platform, nav.userAgent].filter(Boolean).join(" ")
}

export function defaultScrollAreaMode(platform: string = navigatorScrollHint()): ScrollAreaMode {
    return /Mac|iPhone|iPod|iPad|iOS/i.test(platform) ? "native" : "overlay"
}
