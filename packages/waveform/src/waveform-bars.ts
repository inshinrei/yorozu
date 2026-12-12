import type { AnimationLevel } from "@yorozu/animations"
import { barCountFor } from "./bar-count"
import { fitBars } from "./fit"
import { syncReduced } from "./level-cache"

export type WaveformBarsOptions = {
    el: HTMLElement
    bars: ArrayLike<number>
    durationMs: number
    position?: number
    variant?: "in" | "out"
    onSeek?: (p: number) => void
    label?: string
    seekStepMs?: number
    valueText?: (ms: number, durationMs: number) => string
    level?: () => AnimationLevel
}

export type WaveformBars = {
    setPosition: (p: number) => void
    setBars: (bars: ArrayLike<number>) => void
    destroy: () => void
}

const DEFAULT_SEEK_STEP_MS: number = 5000
const DEFAULT_LABEL: string = "Voice message"

function clock(ms: number): string {
    let s = Math.max(0, Math.round(ms / 1000))
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`
}

function defaultValueText(ms: number, durationMs: number): string {
    return `${clock(ms)} of ${clock(durationMs)}`
}

export function createWaveformBars(opts: WaveformBarsOptions): WaveformBars {
    let el = opts.el
    let source: ArrayLike<number> = opts.bars
    let position = 0
    let alive = true
    let scrubbing = false
    let observer: ResizeObserver | null = null
    let rest = document.createElement("div")
    let played = document.createElement("div")
    rest.className = "yorozu-waveform__rest"
    played.className = "yorozu-waveform__played"

    el.classList.add("yorozu-waveform")
    el.setAttribute("data-variant", opts.variant === "out" ? "out" : "in")
    el.setAttribute("role", "slider")
    el.tabIndex = 0
    el.setAttribute("aria-valuemin", "0")
    el.setAttribute("aria-valuemax", String(opts.durationMs))
    el.setAttribute("aria-label", opts.label ?? DEFAULT_LABEL)
    el.append(rest, played)

    function canSeek(): boolean {
        return opts.durationMs > 0
    }

    function writePosition(): void {
        el.style.setProperty("--yorozu-waveform-p", String(position))
        let ms = canSeek() ? Math.round(position * opts.durationMs) : 0
        el.setAttribute("aria-valuenow", String(ms))
        el.setAttribute("aria-valuetext", (opts.valueText ?? defaultValueText)(ms, opts.durationMs))
    }

    function readLevel(): void {
        syncReduced(el, opts.level, () => alive)
    }

    function setPosition(p: number): void {
        if (!alive) return
        if (!canSeek() || !Number.isFinite(p)) position = 0
        else position = Math.min(1, Math.max(0, p))
        writePosition()
        readLevel()
    }

    function seekTo(p: number): void {
        setPosition(p)
        opts.onSeek?.(position)
    }

    function fill(layer: HTMLElement, fitted: Float32Array): void {
        layer.replaceChildren()
        for (let i = 0; i < fitted.length; i++) {
            let bar = document.createElement("i")
            bar.style.setProperty("--h", String(fitted[i] ?? 0))
            layer.append(bar)
        }
    }

    function refit(): void {
        if (!alive) return
        let fitted = fitBars(source, barCountFor(el))
        fill(rest, fitted)
        fill(played, fitted)
    }

    function positionFromPointer(event: PointerEvent): number {
        let rect = el.getBoundingClientRect()
        if (rect.width <= 0) return position
        let t = (event.clientX - rect.left) / rect.width
        if (getComputedStyle(el).direction === "rtl") t = 1 - t
        return t
    }

    function onKey(event: KeyboardEvent): void {
        if (!canSeek()) return
        if (event.ctrlKey || event.altKey || event.metaKey) return
        let step = (opts.seekStepMs ?? DEFAULT_SEEK_STEP_MS) / opts.durationMs
        let dir = getComputedStyle(el).direction === "rtl" ? -1 : 1
        let next = position
        if (event.key === "ArrowRight") next = position + dir * step
        else if (event.key === "ArrowLeft") next = position - dir * step
        else if (event.key === "Home") next = 0
        else if (event.key === "End") next = 1
        else return
        event.preventDefault()
        seekTo(next)
    }

    function onPointerDown(event: PointerEvent): void {
        if (!canSeek() || event.button !== 0) return
        scrubbing = true
        el.setAttribute("data-scrubbing", "")
        if (typeof el.setPointerCapture === "function") el.setPointerCapture(event.pointerId)
        seekTo(positionFromPointer(event))
    }

    function onPointerMove(event: PointerEvent): void {
        if (!scrubbing) return
        seekTo(positionFromPointer(event))
    }

    function endScrub(event: PointerEvent): void {
        if (!scrubbing) return
        scrubbing = false
        el.removeAttribute("data-scrubbing")
        if (typeof el.hasPointerCapture === "function" && el.hasPointerCapture(event.pointerId)) {
            el.releasePointerCapture(event.pointerId)
        }
    }

    function onPointerUp(event: PointerEvent): void {
        if (!scrubbing) return
        seekTo(positionFromPointer(event))
        endScrub(event)
    }

    el.addEventListener("keydown", onKey)
    el.addEventListener("pointerdown", onPointerDown)
    el.addEventListener("pointermove", onPointerMove)
    el.addEventListener("pointerup", onPointerUp)
    el.addEventListener("pointercancel", endScrub)

    if (typeof ResizeObserver === "function") {
        observer = new ResizeObserver(() => {
            refit()
        })
        observer.observe(el)
    }

    setPosition(opts.position ?? 0)
    refit()

    function clearWidget(): void {
        el.classList.remove("yorozu-waveform")
        el.removeAttribute("role")
        el.removeAttribute("tabindex")
        el.removeAttribute("aria-valuemin")
        el.removeAttribute("aria-valuemax")
        el.removeAttribute("aria-valuenow")
        el.removeAttribute("aria-valuetext")
        el.removeAttribute("aria-label")
        el.removeAttribute("data-variant")
        el.removeAttribute("data-reduced")
        el.removeAttribute("data-scrubbing")
        el.style.removeProperty("--yorozu-waveform-p")
    }

    return {
        setPosition,
        setBars(bars: ArrayLike<number>): void {
            if (!alive) return
            source = bars
            refit()
        },
        destroy(): void {
            alive = false
            scrubbing = false
            observer?.disconnect()
            observer = null
            el.removeEventListener("keydown", onKey)
            el.removeEventListener("pointerdown", onPointerDown)
            el.removeEventListener("pointermove", onPointerMove)
            el.removeEventListener("pointerup", onPointerUp)
            el.removeEventListener("pointercancel", endScrub)
            el.removeAttribute("data-scrubbing")
            rest.remove()
            played.remove()
            clearWidget()
        },
    }
}
