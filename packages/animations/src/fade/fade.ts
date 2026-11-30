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
    durationMs?: number | ((level: AnimationLevel, direction: "in" | "out") => number)
    easing?: string
    level?: () => AnimationLevel
    offset?: { x: number; y: number }
}

export type Fade = {
    setVisible: (visible: boolean) => Playback
    destroy: () => void
}

function translatePx(x: number, y: number): string {
    return `${x}px ${y}px`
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

export function createFade(el: HTMLElement, options?: FadeOptions): Fade {
    let easing = options?.easing ?? FADE_EASING
    let lastVisible: boolean | undefined
    let current: Playback | null = null
    let translateRun: Playback | null = null
    let priorTranslate: string | null = null

    let releaseTranslate = (): void => {
        if (priorTranslate === null) return
        if (priorTranslate === "") el.style.removeProperty("translate")
        else el.style.setProperty("translate", priorTranslate)
        priorTranslate = null
    }

    let ownTranslate = (): void => {
        if (priorTranslate !== null) return
        priorTranslate = el.style.getPropertyValue("translate")
    }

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

        let level = (options?.level ?? defaultLevel)()
        let direction: "in" | "out" = visible ? "in" : "out"
        let specified = options?.durationMs
        let resolved = typeof specified === "function" ? specified(level, direction) : (specified ?? FADE_MS)
        let runMs = level === "low" ? 0 : resolved
        let specifiedOffset = options?.offset
        let motionOffset =
            level === "high" && specifiedOffset != null && (specifiedOffset.x !== 0 || specifiedOffset.y !== 0)
                ? specifiedOffset
                : null
        let toOpacity = visible ? "1" : "0"
        let fromOpacity = visible ? "0" : "1"
        let liveTranslate: string | null = null

        if (current) {
            let computed = getComputedStyle(el)
            if (computed.opacity !== "") fromOpacity = computed.opacity
            if (motionOffset) {
                let live = computed.translate
                if (live && live !== "none") liveTranslate = live
            }
            let fromN = Number(fromOpacity)
            let toN = Number(toOpacity)
            if (Number.isFinite(fromN) && Number.isFinite(toN)) {
                runMs = runMs * Math.abs(toN - fromN)
            }
        }

        if (!motionOffset && translateRun) {
            translateRun.cancel()
            translateRun = null
            releaseTranslate()
        }

        lastVisible = visible
        if (runMs > 0) {
            applyStyles(el, { "will-change": motionOffset ? "opacity, translate" : "opacity" })
        }

        let opacityPlay = animateFrom(el, "opacity", toOpacity, {
            durationMs: runMs,
            easing,
            from: fromOpacity,
        })
        let run = opacityPlay
        if (motionOffset) {
            let parked = translatePx(motionOffset.x, motionOffset.y)
            let fromTranslate = liveTranslate ?? (visible ? parked : "0px 0px")
            let toTranslate = visible ? "0px 0px" : parked
            ownTranslate()
            translateRun = animateFrom(el, "translate", toTranslate, {
                durationMs: runMs,
                easing,
                from: fromTranslate,
            })
            run = joinPlaybacks(opacityPlay, translateRun)
        }

        let cancel = run.cancel
        run.cancel = (): void => {
            clearCurrent(run)
            cancel()
        }
        current = run
        void run.done.then((finished) => {
            if (current !== run) return
            clearCurrent(run)
            translateRun = null
            if (finished) releaseTranslate()
        })
        return run
    }

    let destroy = (): void => {
        current?.cancel()
        current = null
        translateRun = null
        clearStyles(el, STYLE_KEYS)
        releaseTranslate()
    }

    return { setVisible, destroy }
}
