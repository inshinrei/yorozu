import { defaultLevel, type AnimationLevel } from "../core/level"
import { MOTION_EASE } from "../core/motion-timing"
import { createPlayback } from "../core/playback"
import type { Playback } from "../core/types"
import { createFade, type Fade } from "../fade/fade"

export const LOADING_REVEAL_DELAY_MS: number = 200
export const LOADING_REVEAL_FADE_IN_MS: number = 120
export const LOADING_REVEAL_MIN_VISIBLE_MS: number = 400
export const LOADING_REVEAL_MS: number = 200
export const LOADING_REVEAL_REDUCED_MS: number = 150
export const LOADING_REVEAL_EASING: string = MOTION_EASE

export type LoadingRevealState = "idle" | "waiting" | "shown" | "revealing" | "done" | "cancelled"

export type LoadingRevealOptions = {
    content: HTMLElement
    mountPlaceholder: () => HTMLElement
    delayMs?: number
    fadeInMs?: number
    minVisibleMs?: number
    revealMs?: number
    reducedMs?: number
    easing?: string
    level?: () => AnimationLevel
    onState?: (state: LoadingRevealState) => void
}

export type LoadingReveal = {
    readonly state: LoadingRevealState
    start: () => void
    resolve: (render: () => void) => Playback
    cancel: () => void
    destroy: () => void
}

function settled(ran: boolean): Playback {
    let { playback, resolve } = createPlayback()
    resolve(ran)
    return playback
}

export function createLoadingReveal(opts: LoadingRevealOptions): LoadingReveal {
    let content = opts.content
    let delayMs = opts.delayMs ?? LOADING_REVEAL_DELAY_MS
    let fadeInMs = opts.fadeInMs ?? LOADING_REVEAL_FADE_IN_MS
    let minVisibleMs = opts.minVisibleMs ?? LOADING_REVEAL_MIN_VISIBLE_MS
    let revealMs = opts.revealMs ?? LOADING_REVEAL_MS
    let reducedMs = opts.reducedMs ?? LOADING_REVEAL_REDUCED_MS
    let easing = opts.easing ?? LOADING_REVEAL_EASING
    let levelOf = opts.level ?? defaultLevel

    let state: LoadingRevealState = "idle"
    let delayTimer: ReturnType<typeof setTimeout> | undefined
    let minTimer: ReturnType<typeof setTimeout> | undefined
    let placeholder: HTMLElement | null = null
    let placeholderFade: Fade | null = null
    let contentFade: Fade | null = null
    let shownAt = 0
    let pending: { render: () => void; resolve: (ran: boolean) => void } | null = null

    let setState = (next: LoadingRevealState): void => {
        state = next
        opts.onState?.(next)
    }

    let ms = (inMs: number, outMs: number): ((level: AnimationLevel, direction: "in" | "out") => number) => {
        return (level, direction) => (level === "high" ? (direction === "in" ? inMs : outMs) : reducedMs)
    }

    let finish = (next: "done" | "cancelled"): void => {
        clearTimeout(delayTimer)
        clearTimeout(minTimer)
        placeholderFade?.destroy()
        contentFade?.destroy()
        placeholderFade = null
        contentFade = null
        content.style.removeProperty("opacity")
        placeholder?.remove()
        placeholder = null
        if (next === "cancelled") pending?.resolve(false)
        pending = null
        setState(next)
    }

    let show = (): void => {
        if (state !== "waiting") return
        placeholder = opts.mountPlaceholder()
        shownAt = performance.now()
        setState("shown")
        placeholderFade = createFade(placeholder, {
            durationMs: ms(fadeInMs, revealMs),
            easing: "linear",
            level: levelOf,
        })
        void placeholderFade.setVisible(true)
    }

    let waitMin = (): void => {
        let wait = Math.max(0, shownAt + minVisibleMs - performance.now())
        minTimer = setTimeout(run, wait)
    }

    let run = (): void => {
        if (state !== "shown" || !pending || !placeholder || !placeholderFade) return
        let job = pending
        setState("revealing")
        content.style.opacity = "0"
        try {
            job.render()
        } catch (error) {
            finish("cancelled")
            throw error
        }
        contentFade = createFade(content, {
            durationMs: ms(revealMs, revealMs),
            easing: levelOf() === "high" ? easing : "linear",
            level: levelOf,
        })
        let out = placeholderFade.setVisible(false)
        let into = contentFade.setVisible(true)
        void Promise.all([into.done, out.done]).then((results) => {
            if (state !== "revealing") return
            finish("done")
            job.resolve(results[0] === true && results[1] === true)
        })
    }

    return {
        get state() {
            return state
        },
        start() {
            if (state !== "idle") return
            setState("waiting")
            delayTimer = setTimeout(show, delayMs)
        },
        resolve(render) {
            if (state === "waiting" || state === "idle") {
                try {
                    render()
                } finally {
                    finish("done")
                }
                return settled(true)
            }
            if (state !== "shown") return settled(false)
            let { playback, resolve } = createPlayback()
            pending?.resolve(false)
            clearTimeout(minTimer)
            pending = { render, resolve }
            waitMin()
            return playback
        },
        cancel() {
            if (state === "done" || state === "cancelled") return
            finish("cancelled")
        },
        destroy() {
            if (state !== "done" && state !== "cancelled") finish("cancelled")
        },
    }
}
