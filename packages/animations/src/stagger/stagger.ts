import { canAnimate, canAnimateFull, defaultLevel, type AnimationLevel } from "../core/level"
import { MOTION_EASE } from "../core/motion-timing"
import { animateElement, createPlayback } from "../core/playback"
import type { Playback } from "../core/types"

const DEFAULT_STEP_MS: number = 28
const DEFAULT_MAX: number = 6
const DEFAULT_START_MS: number = 0

const MED_FRAMES: Keyframe[] = [{ opacity: "0" }, { opacity: "1" }]

function writeKeyframe(el: HTMLElement, frame: Keyframe): void {
    let style = el.style as unknown as Record<string, string>
    for (let [key, value] of Object.entries(frame)) {
        if (key === "offset" || key === "easing" || key === "composite") continue
        if (typeof value === "string" || typeof value === "number") {
            style[key] = String(value)
        }
    }
}

export function staggerDelays(count: number, options?: { stepMs?: number; max?: number; startMs?: number }): number[] {
    let stepMs = options?.stepMs ?? DEFAULT_STEP_MS
    let max = options?.max ?? DEFAULT_MAX
    let startMs = options?.startMs ?? DEFAULT_START_MS
    let delays: number[] = []
    for (let i = 0; i < count; i++) {
        delays.push(startMs + Math.min(i, max) * stepMs)
    }
    return delays
}

export function playStagger(
    els: readonly HTMLElement[],
    keyframes: Keyframe[],
    options: {
        durationMs: number
        easing?: string
        stepMs?: number
        max?: number
        startMs?: number
        level?: () => AnimationLevel
        /**
         * Remove every animation once the stagger finishes, so no finished effect stays on a row.
         * Fill is `"backwards"` (rows hold the first frame during their delay) and the rows return to
         * their stylesheet state. The default keeps `fill: "both"` and the finished animations in place.
         */
        cleanup?: boolean
    },
): Playback {
    let { playback, resolve, isCancelled } = createPlayback()
    let level = (options.level ?? defaultLevel)()
    let visible = els.filter((el) => el.offsetParent !== null)

    if (!canAnimate(level)) {
        let last = keyframes[keyframes.length - 1]
        if (last) {
            for (let el of visible) writeKeyframe(el, last)
        }
        resolve(true)
        return playback
    }

    let frames: Keyframe[] = canAnimateFull(level) ? keyframes : MED_FRAMES
    let delays: number[] = canAnimateFull(level) ? staggerDelays(visible.length, options) : visible.map((): number => 0)
    let easing = options.easing ?? MOTION_EASE
    let anims: Animation[] = []

    for (let [i, el] of visible.entries()) {
        let anim = animateElement(el, frames, {
            duration: options.durationMs,
            delay: delays[i] ?? 0,
            easing,
            fill: options.cleanup ? "backwards" : "both",
        })
        if (anim) anims.push(anim)
    }

    let cancel = playback.cancel
    playback.cancel = (): void => {
        for (let anim of anims) anim.cancel()
        cancel()
    }

    if (anims.length === 0) {
        resolve(true)
        return playback
    }

    void Promise.all(anims.map((anim) => anim.finished)).then(
        () => {
            if (options.cleanup && !isCancelled()) for (let anim of anims) anim.cancel()
            resolve(true)
        },
        () => {
            if (!isCancelled()) resolve(false)
        },
    )
    return playback
}
