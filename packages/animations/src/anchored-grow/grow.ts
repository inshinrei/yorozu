import { onAnimationFrame } from "../core/frame"
import type { HeavyAnimationLock } from "../core/heavy-lock"
import { defaultLevel, type AnimationLevel } from "../core/level"
import { LAYOUT_GROW_EPSILON_PX } from "../layout-grow/grow"
import { createPlayback } from "../core/playback"
import type { Playback } from "../core/types"

export const ANCHORED_GROW_MS: number = 260
export const ANCHORED_GROW_EASING: string = "cubic-bezier(0.2, 0, 0, 1)"

export type AnchoredGrowAxis = "block" | "inline" | "both"
export type AnchoredGrowPin = "end-if-at-end" | "stable" | "none"

export type AnchoredGrowRunOptions = {
    from?: "measure" | "zero"
    to?: "measure" | "zero"
    durationMs?: number
    delayMs?: number
    easing?: string
    pin?: AnchoredGrowPin
}

export type AnchoredGrow = {
    run: (mutate: () => void, options?: AnchoredGrowRunOptions) => Playback
    finish: () => void
    destroy: () => void
}

type ChannelName = "width" | "height" | "marginTop" | "marginBottom" | "paddingTop" | "paddingBottom"
type EdgeName = "marginTop" | "marginBottom" | "paddingTop" | "paddingBottom"
type PinKind = "none" | "end" | "stable"
type SizeEnd = "measure" | "zero"

type Channel = {
    name: ChannelName
    from: number
    to: number
    inline: string
}

type CubicBezier = {
    x1: number
    y1: number
    x2: number
    y2: number
}

type Running = {
    phase: "running"
    playback: Playback
    resolve: (ran: boolean) => void
    baseCancel: () => void
    stopFrame: (() => void) | null
    release: (() => void) | null
    channels: Channel[]
    wrote: boolean
    overflowRestore: string | null
    boxSizingRestore: string | null
    scroller: HTMLElement | null
    pin: PinKind
    anchorOffset: number
    anchorEdge: "top" | "bottom"
    ease: (time: number) => number
    durationMs: number
    delayMs: number
    startedAt: number
    pinOnceMore: boolean
}

type Idle = { phase: "idle" }
type State = Idle | Running

const COLLAPSE_EDGES: readonly EdgeName[] = ["marginTop", "marginBottom", "paddingTop", "paddingBottom"]
const BEZIER_EPSILON: number = 1e-6
const CUBIC_BEZIER_RE: RegExp =
    /^cubic-bezier\(\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)\s*,\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)\s*,\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)\s*,\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)\s*\)$/i

function finiteMs(value: number | undefined, fallback: number): number {
    let ms = value ?? fallback
    if (!Number.isFinite(ms) || ms < 0) return 0
    return ms
}

function parseCubicBezier(easing: string): CubicBezier | null {
    let match = CUBIC_BEZIER_RE.exec(easing.trim())
    if (match === null) return null
    let x1 = Number(match[1])
    let y1 = Number(match[2])
    let x2 = Number(match[3])
    let y2 = Number(match[4])
    if (!Number.isFinite(x1) || !Number.isFinite(y1) || !Number.isFinite(x2) || !Number.isFinite(y2)) return null
    if (x1 < 0 || x1 > 1 || x2 < 0 || x2 > 1) return null
    return { x1, y1, x2, y2 }
}

function bezierAxis(t: number, a1: number, a2: number): number {
    let c = 3 * a1
    let b = 3 * (a2 - a1) - c
    let a = 1 - c - b
    return ((a * t + b) * t + c) * t
}

function bezierSlope(t: number, a1: number, a2: number): number {
    let c = 3 * a1
    let b = 3 * (a2 - a1) - c
    let a = 1 - c - b
    return (3 * a * t + 2 * b) * t + c
}

function clamp01(value: number): number {
    if (value < 0) return 0
    if (value > 1) return 1
    return value
}

function solveBezierT(x1: number, x2: number, x: number): number {
    let t = x
    for (let i = 0; i < 8; i += 1) {
        let slope = bezierSlope(t, x1, x2)
        if (slope === 0) break
        let err = bezierAxis(t, x1, x2) - x
        if (Math.abs(err) < BEZIER_EPSILON) return clamp01(t)
        t = clamp01(t - err / slope)
    }
    let lo = 0
    let hi = 1
    t = x
    for (let i = 0; i < 32; i += 1) {
        let guess = bezierAxis(t, x1, x2)
        if (Math.abs(guess - x) < BEZIER_EPSILON) return t
        if (guess < x) lo = t
        else hi = t
        t = (lo + hi) / 2
    }
    return t
}

function sampleCubicBezier(curve: CubicBezier, x: number): number {
    if (x <= 0) return 0
    if (x >= 1) return 1
    if (curve.x1 === curve.y1 && curve.x2 === curve.y2) return x
    return bezierAxis(solveBezierT(curve.x1, curve.x2, x), curve.y1, curve.y2)
}

function easingFn(easing: string): (time: number) => number {
    let curve = parseCubicBezier(easing) ?? parseCubicBezier(ANCHORED_GROW_EASING)
    if (curve === null) return (time) => clamp01(time)
    return (time) => sampleCubicBezier(curve, time)
}

function readLength(el: HTMLElement, name: EdgeName): number {
    let value = Number.parseFloat(getComputedStyle(el)[name])
    if (!Number.isFinite(value)) return 0
    return value
}

function setChannel(el: HTMLElement, name: ChannelName, value: string): void {
    if (name === "width") el.style.width = value
    else if (name === "height") el.style.height = value
    else if (name === "marginTop") el.style.marginTop = value
    else if (name === "marginBottom") el.style.marginBottom = value
    else if (name === "paddingTop") el.style.paddingTop = value
    else if (name === "paddingBottom") el.style.paddingBottom = value
    else {
        let unreachable: never = name
        void unreachable
    }
}

function buildChannels(
    el: HTMLElement,
    axis: AnchoredGrowAxis,
    from: SizeEnd,
    to: SizeEnd,
    beforeW: number,
    beforeH: number,
    afterW: number,
    afterH: number,
): Channel[] {
    let channels: Channel[] = []
    if (axis !== "block") {
        channels.push({
            name: "width",
            inline: el.style.width,
            from: from === "zero" ? 0 : beforeW,
            to: to === "zero" ? 0 : afterW,
        })
    }
    if (axis !== "inline") {
        channels.push({
            name: "height",
            inline: el.style.height,
            from: from === "zero" ? 0 : beforeH,
            to: to === "zero" ? 0 : afterH,
        })
    }
    if (axis !== "inline" && (to === "zero" || from === "zero") && !(to === "zero" && from === "zero")) {
        for (let name of COLLAPSE_EDGES) {
            let natural = readLength(el, name)
            let inline = el.style[name]
            channels.push(
                to === "zero" ? { name, from: natural, to: 0, inline } : { name, from: 0, to: natural, inline },
            )
        }
    }
    return channels
}

function unchanged(channels: Channel[]): boolean {
    for (let channel of channels) {
        if (Math.abs(channel.to - channel.from) > LAYOUT_GROW_EPSILON_PX) return false
    }
    return true
}

export function createAnchoredGrow(opts: {
    el: HTMLElement
    scroller?: HTMLElement | null
    axis?: AnchoredGrowAxis
    pin?: AnchoredGrowPin
    endThresholdPx?: number
    anchor?: HTMLElement | (() => HTMLElement | null)
    durationMs?: number
    easing?: string
    clip?: boolean
    reducedFade?: (el: HTMLElement) => void
    level?: () => AnimationLevel
    isEnabled?: () => boolean
    lock?: HeavyAnimationLock
    onFrame?: (progress: number) => void
}): AnchoredGrow {
    let el = opts.el
    let scrollerOpt = opts.scroller ?? null
    let axis = opts.axis ?? "both"
    let defaultPin = opts.pin ?? "end-if-at-end"
    let endThresholdPx = opts.endThresholdPx ?? 6
    let anchorSource = opts.anchor ?? el
    let defaultDuration = finiteMs(opts.durationMs, ANCHORED_GROW_MS)
    let defaultEasing = opts.easing ?? ANCHORED_GROW_EASING
    let clip = opts.clip ?? true
    let reducedFade = opts.reducedFade
    let levelOf = opts.level ?? defaultLevel
    let isEnabled = opts.isEnabled
    let lock = opts.lock
    let onFrame = opts.onFrame

    let state: State = { phase: "idle" }
    let destroyed = false

    const currentAnchor = (): HTMLElement | null => {
        if (typeof anchorSource === "function") return anchorSource()
        return anchorSource
    }

    const connectedScroller = (): HTMLElement | null => {
        if (scrollerOpt === null || !scrollerOpt.isConnected) return null
        return scrollerOpt
    }

    const writeEased = (session: Running, eased: number): void => {
        session.wrote = true
        for (let channel of session.channels) {
            let value = channel.from + (channel.to - channel.from) * eased
            setChannel(el, channel.name, `${value}px`)
        }
    }

    const applyPin = (session: Running): void => {
        let scroller = session.scroller
        if (session.pin === "none" || scroller === null || !scroller.isConnected) return
        if (session.pin === "end") {
            let next = scroller.scrollHeight - scroller.clientHeight
            if (scroller.scrollTop !== next) scroller.scrollTop = next
            return
        }
        let anchor = currentAnchor()
        if (anchor === null || !anchor.isConnected) return
        let delta =
            anchor.getBoundingClientRect()[session.anchorEdge] -
            scroller.getBoundingClientRect().top -
            session.anchorOffset
        if (delta !== 0) scroller.scrollTop += delta
    }

    const clearOwned = (session: Running): void => {
        if (!session.wrote) return
        for (let channel of session.channels) setChannel(el, channel.name, channel.inline)
        if (session.overflowRestore !== null) {
            el.style.overflow = session.overflowRestore
            session.overflowRestore = null
        }
        if (session.boxSizingRestore !== null) {
            el.style.boxSizing = session.boxSizingRestore
            session.boxSizingRestore = null
        }
    }

    const close = (session: Running, ok: boolean, write: boolean): void => {
        if (state !== session) return
        state = { phase: "idle" }
        session.stopFrame?.()
        session.stopFrame = null
        let release = session.release
        session.release = null
        if (write) clearOwned(session)
        release?.()
        if (ok) session.resolve(true)
        else session.baseCancel()
    }

    const finish = (): void => {
        if (state.phase !== "running") return
        close(state, true, true)
    }

    const destroy = (): void => {
        if (destroyed) return
        destroyed = true
        if (state.phase === "running") close(state, false, true)
    }

    const settled = (ok: boolean): Playback => {
        let created = createPlayback()
        created.resolve(ok)
        return created.playback
    }

    const run = (mutate: () => void, options?: AnchoredGrowRunOptions): Playback => {
        if (destroyed) {
            mutate()
            return settled(false)
        }

        let level = levelOf()
        let enabled = isEnabled ? isEnabled() : true
        let fromMode: SizeEnd = options?.from ?? "measure"
        let toMode: SizeEnd = options?.to ?? "measure"
        let durationMs = finiteMs(options?.durationMs, defaultDuration)
        let delayMs = finiteMs(options?.delayMs, 0)
        let pinOption = options?.pin ?? defaultPin
        let ease = easingFn(options?.easing ?? defaultEasing)

        let created = createPlayback()
        let session: Running = {
            phase: "running",
            playback: created.playback,
            resolve: created.resolve,
            baseCancel: created.playback.cancel,
            stopFrame: null,
            release: null,
            channels: [],
            wrote: false,
            overflowRestore: null,
            boxSizingRestore: null,
            scroller: null,
            pin: "none",
            anchorOffset: 0,
            anchorEdge: "top",
            ease,
            durationMs,
            delayMs,
            startedAt: 0,
            pinOnceMore: false,
        }
        session.playback.cancel = () => {
            close(session, false, true)
        }

        let beforeW = el.offsetWidth
        let beforeH = el.offsetHeight
        let scrollerBefore = connectedScroller()
        let atEnd = false
        if (scrollerBefore !== null) {
            atEnd =
                scrollerBefore.scrollHeight - scrollerBefore.scrollTop - scrollerBefore.clientHeight < endThresholdPx
        }
        // Stable pin: read the anchor before mutate, so the first frame shows it where the user saw it.
        // Default anchor (el) above the viewport: hold its bottom edge, so the rows being read do not move.
        let anchorBefore: { edge: "top" | "bottom"; offset: number } | null = null
        if (scrollerBefore !== null) {
            let anchor = currentAnchor()
            if (anchor !== null && anchor.isConnected) {
                let rect = anchor.getBoundingClientRect()
                let top = scrollerBefore.getBoundingClientRect().top
                let edge: "top" | "bottom" = anchorSource === el && rect.bottom <= top ? "bottom" : "top"
                anchorBefore = { edge, offset: rect[edge] - top }
            }
        }
        if (state.phase === "running") close(state, false, true)
        state = session

        try {
            mutate()
        } catch (error) {
            if (state === session) close(session, false, true)
            throw error
        }

        if (state !== session) return session.playback
        if (!el.isConnected) {
            close(session, false, true)
            return session.playback
        }

        let afterW = el.offsetWidth
        let afterH = el.offsetHeight
        let built = buildChannels(el, axis, fromMode, toMode, beforeW, beforeH, afterW, afterH)
        if (unchanged(built)) {
            close(session, true, true)
            return session.playback
        }
        // Write both size channels of the axis, even one that does not move: a width tween re-wraps text, and an unfrozen height would follow the wrap.
        session.channels = built

        let scrollerNow = connectedScroller()
        session.scroller = scrollerNow
        if (scrollerNow !== null && scrollerNow === scrollerBefore && pinOption !== "none") {
            if (pinOption === "end-if-at-end" && atEnd) session.pin = "end"
            else {
                let anchor = currentAnchor()
                if (anchor !== null && anchor.isConnected) {
                    session.pin = "stable"
                    if (anchorBefore !== null) {
                        session.anchorEdge = anchorBefore.edge
                        session.anchorOffset = anchorBefore.offset
                    } else {
                        session.anchorOffset =
                            anchor.getBoundingClientRect().top - scrollerNow.getBoundingClientRect().top
                    }
                }
            }
        }

        if (!enabled || level === "low") {
            writeEased(session, 1)
            applyPin(session)
            close(session, true, true)
            return session.playback
        }
        if (level === "med") {
            writeEased(session, 1)
            applyPin(session)
            try {
                reducedFade?.(el)
            } finally {
                if (state === session) close(session, true, true)
            }
            return session.playback
        }

        // offsetWidth / offsetHeight are border-box sizes: write them as border-box for content-box elements too.
        session.boxSizingRestore = el.style.boxSizing
        el.style.boxSizing = "border-box"
        writeEased(session, 0)
        if (clip) {
            session.overflowRestore = el.style.overflow
            el.style.overflow = "hidden"
        }
        session.release = lock?.acquire("anchored-grow", { level: "any" }) ?? null
        applyPin(session)
        session.startedAt = performance.now()

        const tick = (now: number): void => {
            if (state !== session) return
            if (!el.isConnected) {
                close(session, false, true)
                return
            }
            if (levelOf() !== "high") {
                finish()
                return
            }
            if (session.pinOnceMore) {
                applyPin(session)
                finish()
                return
            }
            let elapsed = now - session.startedAt
            if (elapsed < 0) elapsed = 0
            if (elapsed < session.delayMs) {
                writeEased(session, 0)
                applyPin(session)
                return
            }
            let linear = 1
            if (session.durationMs > 0) {
                linear = Math.min(1, (elapsed - session.delayMs) / session.durationMs)
            }
            writeEased(session, session.ease(linear))
            applyPin(session)
            onFrame?.(linear)
            if (linear >= 1 && state === session) session.pinOnceMore = true
        }

        session.stopFrame = onAnimationFrame(tick)
        return session.playback
    }

    return { run, finish, destroy }
}
