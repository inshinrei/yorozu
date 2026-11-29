import { defaultLevel, type AnimationLevel } from "../core/level"
import { MOTION_EASE_OUT, MOTION_UI_MS } from "../core/motion-timing"
import { createPlayback } from "../core/playback"
import { applyStyles, clearStyles } from "../core/styles"
import type { Playback } from "../core/types"
import { animateFrom } from "../property-track/track"

export const POPOVER_MS: number = MOTION_UI_MS
export const POPOVER_EASING: string = MOTION_EASE_OUT

export const POPOVER_ORIGIN: string = "center top"
export const POPOVER_SCALE: number = 0.92

function closedFrame(scale: number): { transform: string; opacity: string } {
    return { transform: `scale(${scale})`, opacity: "0" }
}

const OPEN: { transform: string; opacity: string } = { transform: "scale(1)", opacity: "1" }
const STYLE_KEYS: readonly string[] = ["will-change"]

export type PopoverConfig = {
    scale?: number
    origin?: string
    durationMs?: number
    easing?: string
    level?: () => AnimationLevel
}

export type PopoverPlayOptions = {
    origin?: string
    durationMs?: number
    easing?: string
    scale?: number
}

export type Popover = {
    playOpen: (el: HTMLElement, options?: PopoverPlayOptions) => Playback
    playClose: (el: HTMLElement, options?: PopoverPlayOptions) => Playback
}

function joinPlaybacks(a: Playback, b: Playback): Playback {
    let { playback, resolve } = createPlayback()
    void Promise.all([a.done, b.done]).then((results) => {
        resolve(results[0] === true && results[1] === true)
    })
    let cancel = playback.cancel
    playback.cancel = (): void => {
        a.cancel()
        b.cancel()
        cancel()
    }
    return playback
}

export function createPopover(config?: PopoverConfig): Popover {
    let lastOrigin = config?.origin ?? POPOVER_ORIGIN
    let lastScale = config?.scale ?? POPOVER_SCALE
    let defaultDuration = config?.durationMs ?? POPOVER_MS
    let defaultEasing = config?.easing ?? POPOVER_EASING
    let current: Playback | null = null

    let play = (el: HTMLElement, opening: boolean, options?: PopoverPlayOptions): Playback => {
        let durationMs = options?.durationMs ?? defaultDuration
        let easing = options?.easing ?? defaultEasing
        if (options?.origin != null) lastOrigin = options.origin
        if (options?.scale != null) lastScale = options.scale
        let origin = options?.origin ?? lastOrigin
        let closed = closedFrame(options?.scale ?? lastScale)
        let toTransform = opening ? OPEN.transform : closed.transform
        let toOpacity = opening ? OPEN.opacity : closed.opacity
        let fromTransform = opening ? closed.transform : OPEN.transform
        let fromOpacity = opening ? closed.opacity : OPEN.opacity
        let level = (config?.level ?? defaultLevel)()
        let runMs = level === "low" ? 0 : durationMs

        if (current) {
            let style = getComputedStyle(el)
            if (style.transform) fromTransform = style.transform
            if (style.opacity !== "") fromOpacity = style.opacity
            let fromN = Number(fromOpacity)
            let toN = Number(toOpacity)
            runMs = runMs * (Number.isFinite(fromN) && Number.isFinite(toN) ? Math.abs(toN - fromN) : 1)
            current.cancel()
        }

        applyStyles(el, { "transform-origin": origin })
        if (runMs > 0) applyStyles(el, { "will-change": "transform, opacity" })

        let transformMs = level === "med" ? 0 : runMs
        let transformPlay = animateFrom(el, "transform", toTransform, {
            durationMs: transformMs,
            easing,
            from: fromTransform,
        })
        let opacityPlay = animateFrom(el, "opacity", toOpacity, {
            durationMs: runMs,
            easing,
            from: fromOpacity,
        })
        let run = joinPlaybacks(transformPlay, opacityPlay)
        let clearCurrent = (next: Playback): void => {
            if (current !== next) return
            current = null
            clearStyles(el, STYLE_KEYS)
        }
        let cancel = run.cancel
        run.cancel = (): void => {
            clearCurrent(run)
            cancel()
        }
        current = run
        void run.done.then(() => {
            clearCurrent(run)
        })
        return run
    }

    return {
        playOpen: (el, options) => play(el, true, options),
        playClose: (el, options) => play(el, false, options),
    }
}
