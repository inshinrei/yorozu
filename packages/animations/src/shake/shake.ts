import { canAnimate, canAnimateFull, defaultLevel, type AnimationLevel } from "../core/level"
import { animateElement, createPlayback } from "../core/playback"
import type { Playback } from "../core/types"

export const SHAKE_MS: number = 360
export const SHAKE_REDUCED_MS: number = 150
export const SHAKE_EASING: string = "linear"
export const SHAKE_OFFSETS: readonly number[] = [0, -8, 8, -6, 6, -2.8, 0]
export const SHAKE_REDUCED_OPACITY: number = 0.55

export type ShakeAxis = "x" | "y"

export type ShakeOptions = {
    /** Offsets in px, evenly spaced over the duration. Default `SHAKE_OFFSETS` (0, -8, 8, -6, 6, -2.8, 0). First and last should be 0. */
    offsets?: readonly number[]
    /** Total time of the full shake. Default `SHAKE_MS` (360). */
    durationMs?: number
    /** Default `"x"`. */
    axis?: ShakeAxis
    /** Default `"linear"`: the offsets already carry the decay. */
    easing?: string
    /** Time of the reduced cue. Default `SHAKE_REDUCED_MS` (150). */
    reducedMs?: number
    /** Lowest opacity of the reduced cue. Default `SHAKE_REDUCED_OPACITY` (0.55). */
    reducedOpacity?: number
    /**
     * Cue at the `"med"` (reduced) level. `"dip"` (default): a short opacity dip. `"none"`: nothing; use it when the
     * host already shows the error as a state change (for example a tint that fades in through a CSS transition),
     * so reduced motion means no movement and no extra flash.
     */
    reducedCue?: "dip" | "none"
    level?: () => AnimationLevel
}

function offsetFrames(offsets: readonly number[], axis: ShakeAxis): Keyframe[] {
    let last = Math.max(offsets.length - 1, 1)
    return offsets.map((px, i) => ({
        translate: axis === "x" ? `${px}px 0px` : `0px ${px}px`,
        offset: i / last,
    }))
}

/**
 * Error cue for an element: a damped sideways shake at `"high"`, a short opacity dip at `"med"` (no
 * movement; `reducedCue: "none"` skips it), nothing at `"low"`. The shake uses the individual `translate` property, so a `transform`
 * on the element stays untouched. The element returns to its resting state (`fill: "none"`).
 */
export function playShake(el: HTMLElement, options?: ShakeOptions): Playback {
    let { playback, resolve, isCancelled } = createPlayback()
    let level = (options?.level ?? defaultLevel)()

    if (!canAnimate(level)) {
        resolve(true)
        return playback
    }

    if (!canAnimateFull(level) && options?.reducedCue === "none") {
        resolve(true)
        return playback
    }

    let anim: Animation | null
    if (canAnimateFull(level)) {
        let offsets = options?.offsets && options.offsets.length >= 2 ? options.offsets : SHAKE_OFFSETS
        anim = animateElement(el, offsetFrames(offsets, options?.axis ?? "x"), {
            duration: options?.durationMs ?? SHAKE_MS,
            easing: options?.easing ?? SHAKE_EASING,
            fill: "none",
        })
    } else {
        anim = animateElement(
            el,
            [
                { offset: 0 },
                { offset: 0.5, opacity: String(options?.reducedOpacity ?? SHAKE_REDUCED_OPACITY) },
                { offset: 1 },
            ],
            { duration: options?.reducedMs ?? SHAKE_REDUCED_MS, easing: "linear", fill: "none" },
        )
    }

    let cancel = playback.cancel
    playback.cancel = (): void => {
        anim?.cancel()
        cancel()
    }
    if (!anim) {
        resolve(true)
        return playback
    }
    void anim.finished.then(
        () => resolve(true),
        () => {
            if (!isCancelled()) resolve(false)
        },
    )
    return playback
}
