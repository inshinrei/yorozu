import { defaultLevel, type AnimationLevel } from "../core/level"
import { MOTION_EASE, MOTION_UI_MS } from "../core/motion-timing"
import { animateElement, createPlayback } from "../core/playback"
import type { Playback } from "../core/types"
import { DIGIT_FLIP_MS } from "./slots"

export const DIGIT_FLIP_EASING: string = MOTION_EASE
export const PRESENCE_POP_MS: number = MOTION_UI_MS
export const PRESENCE_POP_REDUCED_MS: number = 150
export const PRESENCE_POP_EASING: string = MOTION_EASE

function playTransform(
    el: HTMLElement,
    frames: Keyframe[],
    options?: { durationMs?: number; easing?: string },
    fallbackMs: number = DIGIT_FLIP_MS,
    fallbackEasing: string = DIGIT_FLIP_EASING,
): Playback {
    let { playback, resolve } = createPlayback()
    let durationMs = options?.durationMs ?? fallbackMs
    let easing = options?.easing ?? fallbackEasing
    let anim = animateElement(el, frames, { duration: durationMs, easing, fill: "forwards" })
    if (!anim) {
        resolve(true)
        return playback
    }
    let cancel = playback.cancel
    playback.cancel = () => {
        anim.cancel()
        cancel()
    }
    void anim.finished.then(
        () => resolve(true),
        () => resolve(false),
    )
    return playback
}

export function playDigitFlip(el: HTMLElement, options?: { durationMs?: number; easing?: string }): Playback {
    return playTransform(el, [{ transform: "rotateX(90deg)" }, { transform: "rotateX(0deg)" }], options)
}

export type PresencePopOptions = {
    durationMs?: number
    easing?: string
    direction?: "in" | "out"
    level?: () => AnimationLevel
}

export function playPresencePop(el: HTMLElement, options?: PresencePopOptions): Playback {
    let level = (options?.level ?? defaultLevel)()
    let out = options?.direction === "out"
    if (level === "med") {
        let frames: Keyframe[] = out ? [{ opacity: "1" }, { opacity: "0" }] : [{ opacity: "0" }, { opacity: "1" }]
        return playTransform(
            el,
            frames,
            { durationMs: options?.durationMs, easing: "linear" },
            PRESENCE_POP_REDUCED_MS,
            "linear",
        )
    }
    let frames: Keyframe[] = out
        ? [
              { transform: "scale(1)", opacity: "1" },
              { transform: "scale(0.6)", opacity: "0" },
          ]
        : [
              { transform: "scale(0.6)", opacity: "0" },
              { transform: "scale(1)", opacity: "1" },
          ]
    if (level === "low") return playTransform(el, frames, { durationMs: 0 }, 0, PRESENCE_POP_EASING)
    return playTransform(
        el,
        frames,
        { durationMs: options?.durationMs, easing: options?.easing },
        PRESENCE_POP_MS,
        PRESENCE_POP_EASING,
    )
}
