import type { HeavyAnimationLock } from "../core/heavy-lock"
import { canAnimate, canAnimateFull, DEFAULT_ANIMATION_LEVEL, type AnimationLevel } from "../core/level"
import { createPlayback } from "../core/playback"
import type { Playback } from "../core/types"
import { createPropertyTrack, type PropertyTrack, type PropertyTweenOptions } from "../property-track/track"
import { SPRING_SMOOTH, springEasing, type SpringEasing } from "../spring/spring"
import { staggerDelays } from "../stagger/stagger"

export type AnchoredExpandTiming = {
    open: {
        shapeMs: number
        panelDelayMs: number
        panelMs: number
        dimMs: number
        contentDelayMs: number
        contentMs: number
        staggerMs: number
        staggerMax: number
    }
    close: { contentMs: number; shapeDelayMs: number; shapeMs: number; panelMs: number; dimMs: number }
    reducedMs: number
}

export type AnchoredExpandConfig = {
    shell: HTMLElement
    panel?: HTMLElement
    backdrop?: HTMLElement
    content?: () => HTMLElement[]
    panelContent?: () => HTMLElement[]
    getTargetWidth: () => number
    restPx?: number
    restScale?: number
    origin?: string
    radiusPx?: number
    panelRadiusPx?: number
    timing?: Partial<AnchoredExpandTiming>
    springs?: { open?: SpringEasing; panel?: SpringEasing; close?: SpringEasing }
    level?: () => AnimationLevel
    lock?: HeavyAnimationLock
}

export type AnchoredExpandPhase = "closed" | "opening" | "open" | "closing"

export type AnchoredExpand = {
    open(): Playback
    close(): Playback
    retarget(): void
    readonly phase: AnchoredExpandPhase
    destroy(): void
}

const DEFAULT_TIMING: AnchoredExpandTiming = {
    open: {
        shapeMs: 360,
        panelDelayMs: 50,
        panelMs: 380,
        dimMs: 260,
        contentDelayMs: 120,
        contentMs: 200,
        staggerMs: 28,
        staggerMax: 6,
    },
    close: { contentMs: 90, shapeDelayMs: 30, shapeMs: 240, panelMs: 180, dimMs: 240 },
    reducedMs: 150,
}

const FADE_IN: string = "cubic-bezier(0.2, 0, 0, 1)"
const FADE_OUT: string = "cubic-bezier(0.4, 0, 1, 1)"
const SHELL_FADE_MS: number = 120
const PANEL_OPEN_FADE_MS: number = 140
const REST_PX: number = 40
const REST_SCALE: number = 0.85
const PANEL_RADIUS_PX: number = 18
const CONTENT_SHIFT: string = "translateX(-10px)"
const PANEL_SHIFT: string = "translateY(-10px)"
const ROW_SHIFT: string = "translateY(6px)"

type Run = {
    gen: number
    playback: Playback
    resolve: (ran: boolean) => void
    release: () => void
}

function px(n: number): string {
    return `${n}px`
}

function scaleOf(n: number): string {
    return `scale(${n})`
}

function tileClip(width: number, height: number, restPx: number, radiusPx: number): string {
    return `inset(0px ${Math.max(0, width - restPx)}px ${Math.max(0, height - restPx)}px 0px round ${radiusPx}px)`
}

function fullClip(panelRadiusPx: number): string {
    return `inset(0px 0px 0px 0px round ${panelRadiusPx}px)`
}

function readClip(el: HTMLElement): string {
    return (getComputedStyle(el) as unknown as Record<string, string>).clipPath ?? ""
}

function clipFromIfNeeded(el: HTMLElement, fallback: string): string | undefined {
    let current = readClip(el)
    if (!current || current === "none") return fallback
    return undefined
}

function mergeTiming(partial?: Partial<AnchoredExpandTiming>): AnchoredExpandTiming {
    return {
        open: { ...DEFAULT_TIMING.open, ...partial?.open },
        close: { ...DEFAULT_TIMING.close, ...partial?.close },
        reducedMs: partial?.reducedMs ?? DEFAULT_TIMING.reducedMs,
    }
}

function clearInline(el: HTMLElement): void {
    el.style.width = ""
    el.style.transform = ""
    el.style.opacity = ""
    el.style.clipPath = ""
}

function settledPlayback(ran: boolean): Playback {
    let { playback, resolve } = createPlayback()
    resolve(ran)
    return playback
}

export function createAnchoredExpand(config: AnchoredExpandConfig): AnchoredExpand {
    let shell = config.shell
    let panel = config.panel
    let backdrop = config.backdrop
    let contentOf = config.content ?? ((): HTMLElement[] => [])
    let panelContentOf = config.panelContent ?? ((): HTMLElement[] => [])
    let restPx = config.restPx ?? REST_PX
    let restScale = config.restScale ?? REST_SCALE
    let origin = config.origin ?? `${restPx / 2}px ${restPx / 2}px`
    let radiusPx = config.radiusPx ?? restPx / 2
    let panelRadiusPx = config.panelRadiusPx ?? PANEL_RADIUS_PX
    let timing = mergeTiming(config.timing)
    let getLevel = config.level ?? ((): AnimationLevel => DEFAULT_ANIMATION_LEVEL)
    let lock = config.lock
    let openSpring =
        config.springs?.open ??
        springEasing({ response: 0.4189, dampingFraction: 0.8 }, { durationMs: timing.open.shapeMs })
    let panelSpring =
        config.springs?.panel ??
        springEasing({ response: 0.4488, dampingFraction: 0.84 }, { durationMs: timing.open.panelMs })
    let closeSpring =
        config.springs?.close ??
        springEasing({ response: 0.2327, dampingFraction: 1 }, { durationMs: timing.close.shapeMs })

    let tracks = new Map<HTMLElement, PropertyTrack>()
    let phase: AnchoredExpandPhase = "closed"
    let gen = 0
    let run: Run | null = null
    let destroyed = false

    shell.style.transformOrigin = origin

    let trackOf = (el: HTMLElement): PropertyTrack => {
        let track = tracks.get(el)
        if (!track) {
            track = createPropertyTrack(el)
            tracks.set(el, track)
        }
        return track
    }

    let owned = (): HTMLElement[] => {
        let els = new Set<HTMLElement>([shell])
        if (panel) els.add(panel)
        if (backdrop) els.add(backdrop)
        for (let el of contentOf()) els.add(el)
        for (let el of panelContentOf()) els.add(el)
        for (let el of tracks.keys()) els.add(el)
        return [...els]
    }

    let visibleRows = (): HTMLElement[] => panelContentOf().filter((el) => el.offsetParent !== null)

    let panelSize = (): { width: number; height: number } => {
        let width = shell.offsetWidth || config.getTargetWidth()
        let height = panel ? panel.offsetHeight || panel.scrollHeight : 0
        return { width, height }
    }

    let isShellBusy = (): boolean => {
        if (trackOf(shell).isAnimating()) return true
        return typeof shell.getAnimations === "function" && shell.getAnimations().length > 0
    }

    let go = (el: HTMLElement, prop: string, to: string, options: PropertyTweenOptions): Playback =>
        trackOf(el).to(prop, to, options)

    let takeLock = (shapeMs: number): (() => void) => {
        if (!lock || shapeMs <= 0) return () => {}
        return lock.acquire("anchored-expand", { level: "any", durationMs: shapeMs })
    }

    let supersede = (): void => {
        gen += 1
        if (!run) return
        run.release()
        run.resolve(false)
        run = null
    }

    let startRun = (next: AnchoredExpandPhase, shapeMs: number): Run => {
        supersede()
        phase = next
        let { playback, resolve } = createPlayback()
        let started: Run = { gen, playback, resolve, release: takeLock(shapeMs) }
        run = started
        let innerCancel = playback.cancel
        playback.cancel = (): void => {
            if (run === started) {
                gen += 1
                started.release()
                for (let track of tracks.values()) track.cancel()
                run = null
            }
            innerCancel()
        }
        return started
    }

    let settle = (my: number, next: AnchoredExpandPhase, resolve: (ran: boolean) => void): void => {
        if (my !== gen) return
        if (next === "open" && panel) panel.style.clipPath = "none"
        phase = next
        run?.release()
        run = null
        resolve(true)
    }

    let waitFor = (
        pending: Playback[],
        my: number,
        next: AnchoredExpandPhase,
        resolve: (ran: boolean) => void,
    ): void => {
        if (pending.length === 0) {
            settle(my, next, resolve)
            return
        }
        void Promise.all(pending.map((playback) => playback.done)).then(() => {
            settle(my, next, resolve)
        })
    }

    let writeOpenGeometry = (width: number): void => {
        shell.style.width = px(width)
        shell.style.transform = scaleOf(1)
        if (panel) {
            panel.style.width = px(width)
            panel.style.clipPath = "none"
            panel.style.transform = "translateY(0px)"
        }
        for (let el of contentOf()) {
            el.style.opacity = "1"
            el.style.transform = "translateX(0px)"
        }
        for (let el of panelContentOf()) {
            el.style.opacity = "1"
            el.style.transform = "translateY(0px)"
        }
    }

    let writeOpenOpacity = (): void => {
        shell.style.opacity = "1"
        if (panel) panel.style.opacity = "1"
        if (backdrop) backdrop.style.opacity = "1"
    }

    let writeCloseGeometry = (): void => {
        let { width, height } = panelSize()
        shell.style.width = px(restPx)
        shell.style.transform = scaleOf(restScale)
        if (panel) {
            panel.style.clipPath = tileClip(width, height, restPx, radiusPx)
            panel.style.transform = PANEL_SHIFT
        }
        for (let el of contentOf()) el.style.opacity = "0"
        for (let el of panelContentOf()) el.style.opacity = "0"
    }

    let writeCloseOpacity = (): void => {
        shell.style.opacity = "0"
        if (panel) panel.style.opacity = "0"
        if (backdrop) backdrop.style.opacity = "0"
    }

    let playMedOpacity = (to: string, fresh: boolean): Playback[] => {
        let from = fresh ? "0" : undefined
        let options: PropertyTweenOptions = { durationMs: timing.reducedMs, easing: "linear", from }
        let pending: Playback[] = [go(shell, "opacity", to, options)]
        if (panel) pending.push(go(panel, "opacity", to, options))
        if (backdrop) pending.push(go(backdrop, "opacity", to, options))
        return pending
    }

    let playHighOpen = (fresh: boolean): Playback[] => {
        let width = config.getTargetWidth()
        let { height } = panelSize()
        let tile = tileClip(width, height, restPx, radiusPx)
        let full = fullClip(panelRadiusPx)
        let delayOf = (ms: number): number => (fresh ? ms : 0)
        let restFrom = (value: string): string | undefined => (fresh ? value : undefined)
        let pending: Playback[] = []
        let play = (el: HTMLElement, prop: string, to: string, options: PropertyTweenOptions): void => {
            pending.push(go(el, prop, to, options))
        }

        play(shell, "opacity", "1", { durationMs: SHELL_FADE_MS, easing: FADE_IN })
        play(shell, "width", px(width), {
            durationMs: timing.open.shapeMs,
            easing: openSpring.easing,
            from: restFrom(px(restPx)),
        })
        play(shell, "transform", scaleOf(1), {
            durationMs: timing.open.shapeMs,
            easing: openSpring.easing,
            from: restFrom(scaleOf(restScale)),
        })

        if (panel) {
            let panelDelay = delayOf(timing.open.panelDelayMs)
            play(panel, "width", px(width), {
                durationMs: timing.open.shapeMs,
                easing: openSpring.easing,
                from: restFrom(px(restPx)),
            })
            play(panel, "opacity", "1", {
                durationMs: PANEL_OPEN_FADE_MS,
                delayMs: panelDelay,
                easing: FADE_IN,
                from: restFrom("0"),
            })
            play(panel, "clipPath", full, {
                durationMs: timing.open.panelMs,
                delayMs: panelDelay,
                easing: panelSpring.easing,
                from: fresh ? tile : clipFromIfNeeded(panel, full),
            })
            play(panel, "transform", "translateY(0px)", {
                durationMs: timing.open.panelMs,
                delayMs: panelDelay,
                easing: panelSpring.easing,
                from: restFrom(PANEL_SHIFT),
            })
        }

        if (backdrop) {
            play(backdrop, "opacity", "1", {
                durationMs: timing.open.dimMs,
                easing: FADE_IN,
                from: restFrom("0"),
            })
        }

        let contentDelay = delayOf(timing.open.contentDelayMs)
        for (let el of contentOf()) {
            play(el, "opacity", "1", {
                durationMs: timing.open.contentMs,
                delayMs: contentDelay,
                easing: FADE_IN,
                from: restFrom("0"),
            })
            play(el, "transform", "translateX(0px)", {
                durationMs: timing.open.contentMs + 60,
                delayMs: contentDelay,
                easing: FADE_IN,
                from: restFrom(CONTENT_SHIFT),
            })
        }

        let rows = visibleRows()
        let delays = staggerDelays(rows.length, {
            stepMs: timing.open.staggerMs,
            max: timing.open.staggerMax,
            startMs: delayOf(timing.open.contentDelayMs + 30),
        })
        for (let [i, el] of rows.entries()) {
            let delayMs = delays[i] ?? 0
            play(el, "opacity", "1", {
                durationMs: timing.open.contentMs,
                delayMs,
                easing: FADE_IN,
                from: restFrom("0"),
            })
            play(el, "transform", "translateY(0px)", {
                durationMs: timing.open.contentMs + 80,
                delayMs,
                easing: FADE_IN,
                from: restFrom(ROW_SHIFT),
            })
        }

        return pending
    }

    let playHighClose = (reverse: boolean): Playback[] => {
        let widthPx = px(restPx)
        let { width, height } = panelSize()
        let tile = tileClip(width, height, restPx, radiusPx)
        let full = fullClip(panelRadiusPx)
        let delayOf = (ms: number): number => (reverse ? 0 : ms)
        let wait: Playback[] = []

        for (let el of [...contentOf(), ...panelContentOf()]) {
            go(el, "opacity", "0", { durationMs: timing.close.contentMs, easing: FADE_OUT })
        }

        if (panel) {
            go(panel, "clipPath", tile, {
                durationMs: timing.close.panelMs,
                easing: closeSpring.easing,
                from: clipFromIfNeeded(panel, full),
            })
            go(panel, "transform", PANEL_SHIFT, {
                durationMs: timing.close.panelMs,
                easing: closeSpring.easing,
            })
            go(panel, "opacity", "0", {
                durationMs: timing.close.contentMs,
                delayMs: delayOf(Math.max(0, timing.close.panelMs - 60)),
                easing: "linear",
            })
        }

        wait.push(
            go(shell, "width", widthPx, {
                durationMs: timing.close.shapeMs,
                delayMs: delayOf(timing.close.shapeDelayMs),
                easing: closeSpring.easing,
            }),
        )
        go(shell, "transform", scaleOf(restScale), {
            durationMs: timing.close.shapeMs,
            delayMs: delayOf(timing.close.shapeDelayMs),
            easing: closeSpring.easing,
        })

        if (backdrop) {
            wait.push(
                go(backdrop, "opacity", "0", {
                    durationMs: timing.close.dimMs,
                    easing: FADE_OUT,
                }),
            )
        }

        return wait
    }

    let open = (): Playback => {
        if (destroyed) return settledPlayback(false)
        if (phase === "open") return settledPlayback(true)
        if (phase === "opening" && run) return run.playback

        let fresh = phase === "closed" && !isShellBusy()
        let level = getLevel()
        let full = canAnimateFull(level)
        let started = startRun("opening", full ? timing.open.shapeMs : 0)

        if (!canAnimate(level)) {
            writeOpenGeometry(config.getTargetWidth())
            writeOpenOpacity()
            settle(started.gen, "open", started.resolve)
            return started.playback
        }

        if (!full) {
            writeOpenGeometry(config.getTargetWidth())
            waitFor(playMedOpacity("1", fresh), started.gen, "open", started.resolve)
            return started.playback
        }

        waitFor(playHighOpen(fresh), started.gen, "open", started.resolve)
        return started.playback
    }

    let close = (): Playback => {
        if (destroyed) return settledPlayback(false)
        if (phase === "closed") return settledPlayback(true)
        if (phase === "closing" && run) return run.playback

        let reverse = phase === "opening"
        let level = getLevel()
        let full = canAnimateFull(level)
        let started = startRun("closing", full ? timing.close.shapeMs : 0)

        if (!canAnimate(level)) {
            writeCloseGeometry()
            writeCloseOpacity()
            settle(started.gen, "closed", started.resolve)
            return started.playback
        }

        if (!full) {
            writeCloseGeometry()
            waitFor(playMedOpacity("0", false), started.gen, "closed", started.resolve)
            return started.playback
        }

        waitFor(playHighClose(reverse), started.gen, "closed", started.resolve)
        return started.playback
    }

    let retarget = (): void => {
        if (destroyed || (phase !== "open" && phase !== "opening")) return
        let to = px(config.getTargetWidth())
        let options: PropertyTweenOptions = {
            durationMs: SPRING_SMOOTH.durationMs,
            easing: SPRING_SMOOTH.easing,
        }
        go(shell, "width", to, options)
        if (panel) go(panel, "width", to, options)
    }

    let destroy = (): void => {
        destroyed = true
        supersede()
        for (let track of tracks.values()) track.destroy()
        tracks.clear()
        for (let el of owned()) clearInline(el)
        phase = "closed"
    }

    return {
        open,
        close,
        retarget,
        get phase(): AnchoredExpandPhase {
            return phase
        },
        destroy,
    }
}
