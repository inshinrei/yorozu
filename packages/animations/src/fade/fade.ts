import { defaultLevel, type AnimationLevel } from "../core/level"
import { MOTION_EASE, MOTION_UI_MS } from "../core/motion-timing"
import { createPlayback } from "../core/playback"
import { applyStyles, clearStyles } from "../core/styles"
import type { Playback } from "../core/types"
import { animateFrom } from "../property-track/track"

export const FADE_MS: number = MOTION_UI_MS
export const FADE_EASING: string = MOTION_EASE

const STYLE_KEYS: readonly string[] = ["will-change"]

export type FadeOptions = {
    durationMs?: number
    easing?: string
    level?: () => AnimationLevel
}

export type Fade = {
    setVisible: (visible: boolean) => Playback
    destroy: () => void
}

export function createFade(el: HTMLElement, options?: FadeOptions): Fade {
    let durationMs = options?.durationMs ?? FADE_MS
    let easing = options?.easing ?? FADE_EASING
    let lastVisible: boolean | undefined
    let current: Playback | null = null

    let clearCurrent = (run: Playback): void => {
        if (current !== run) return
        current = null
        clearStyles(el, STYLE_KEYS)
    }

    let setVisible = (visible: boolean): Playback => {
        if (lastVisible === visible) {
            if (current) return current
            let { playback, resolve } = createPlayback()
            resolve(true)
            return playback
        }

        let to = visible ? "1" : "0"
        let from = visible ? "0" : "1"
        let runMs = (options?.level ?? defaultLevel)() === "low" ? 0 : durationMs

        if (current) {
            let computed = getComputedStyle(el).opacity
            from = computed === "" ? from : computed
            let fromN = Number(from)
            let toN = Number(to)
            if (Number.isFinite(fromN) && Number.isFinite(toN)) {
                runMs = runMs * Math.abs(toN - fromN)
            }
        }

        lastVisible = visible
        if (runMs > 0) applyStyles(el, { "will-change": "opacity" })
        let run = animateFrom(el, "opacity", to, {
            durationMs: runMs,
            easing,
            from,
        })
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

    let destroy = (): void => {
        current?.cancel()
        current = null
        clearStyles(el, STYLE_KEYS)
    }

    return { setVisible, destroy }
}
