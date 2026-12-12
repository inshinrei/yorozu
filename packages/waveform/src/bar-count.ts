import { barsForWidth } from "./fit"

export const WAVEFORM_BAR_PX: number = 3
export const WAVEFORM_GAP_PX: number = 2

function lengthPx(raw: string, fallback: number): number {
    let value = Number.parseFloat(raw)
    if (!Number.isFinite(value) || value < 0) return fallback
    return value
}

export function barCountFor(el: HTMLElement): number {
    let style = getComputedStyle(el)
    let bar = lengthPx(style.getPropertyValue("--yorozu-waveform-bar"), WAVEFORM_BAR_PX)
    let gap = lengthPx(style.getPropertyValue("--yorozu-waveform-gap"), WAVEFORM_GAP_PX)
    let padLeft = lengthPx(style.paddingLeft, 0)
    let padRight = lengthPx(style.paddingRight, 0)
    let width = Math.max(0, el.clientWidth - padLeft - padRight)
    if (bar + gap <= 0) return 1
    return barsForWidth(width, bar, gap)
}
