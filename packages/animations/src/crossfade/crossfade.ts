import { canAnimate, canAnimateFull, defaultLevel, type AnimationLevel } from "../core/level"
import { MOTION_EASE, MOTION_SPRING_EASE } from "../core/motion-timing"
import { createPlayback } from "../core/playback"
import { applyStyles, clearStyles } from "../core/styles"
import type { Playback } from "../core/types"
import { createPropertyTrack, type PropertyTrack } from "../property-track/track"

export const CROSSFADE_IN_MS: number = 180
export const CROSSFADE_OUT_MS: number = 100
export const CROSSFADE_STAGGER_MS: number = 40
export const CROSSFADE_WIDTH_MS: number = 220
export const CROSSFADE_REDUCED_MS: number = 120
export const CROSSFADE_EASING: string = MOTION_EASE
export const CROSSFADE_WIDTH_EASING: string = MOTION_SPRING_EASE

const WIDTH_EPSILON_PX: number = 1
const FRESH_OPACITY: number = 0.01
const REST_EPSILON: number = 0.001

const CELL_KEYS: readonly string[] = ["display", "position", "overflow", "width", "will-change"]
const ITEM_KEYS: readonly string[] = [
    "grid-area",
    "justify-self",
    "min-inline-size",
    "position",
    "inset-inline-start",
    "inset-block-start",
    "opacity",
    "will-change",
]
const WILL_CHANGE: readonly string[] = ["will-change"]

export type CrossfadeOptions<T extends Readonly<Record<string, HTMLElement>>> = {
    cell: HTMLElement
    items: T
    active: keyof T & string
    width?: boolean
    durationMs?: number
    widthMs?: number
    widthDelayMs?: number | ((from: keyof T & string, to: keyof T & string) => number)
    staggerMs?: number
    reducedMs?: number
    level?: () => AnimationLevel
}

export type Crossfade<T extends Readonly<Record<string, HTMLElement>>> = {
    show: (key: keyof T & string) => Playback
    destroy: () => void
}

type Run = {
    gen: number
    playback: Playback
    resolve: (ran: boolean) => void
}

type FadePlan = {
    durationMs: number
    delayMs: number
    easing: string
}

function px(value: number): string {
    return `${value}px`
}

function readOpacity(el: HTMLElement): number {
    let raw = getComputedStyle(el).opacity
    if (raw == null || raw === "") raw = el.style.opacity
    let value = Number(raw)
    if (!Number.isFinite(value)) return 1
    return value
}

function readPx(el: HTMLElement): number {
    let raw = getComputedStyle(el).width
    if (raw !== "auto") {
        let value = Number.parseFloat(raw)
        if (Number.isFinite(value)) return value
    }
    return el.getBoundingClientRect().width
}

function fadePlan(
    level: AnimationLevel,
    incoming: boolean,
    from: number,
    timing: { inMs: number; staggerMs: number; reducedMs: number },
): FadePlan {
    if (!canAnimate(level)) return { durationMs: 0, delayMs: 0, easing: CROSSFADE_EASING }
    if (!canAnimateFull(level)) return { durationMs: timing.reducedMs, delayMs: 0, easing: "linear" }
    return {
        durationMs: incoming ? timing.inMs : CROSSFADE_OUT_MS,
        delayMs: incoming && from <= FRESH_OPACITY ? timing.staggerMs : 0,
        easing: CROSSFADE_EASING,
    }
}

function settled(ran: boolean): Playback {
    let { playback, resolve } = createPlayback()
    resolve(ran)
    return playback
}

export function createCrossfade<T extends Readonly<Record<string, HTMLElement>>>(
    opts: CrossfadeOptions<T>,
): Crossfade<T> {
    type ItemKey = keyof T & string
    let cell = opts.cell
    let entries = Object.entries(opts.items) as [ItemKey, HTMLElement][]
    let widthEnabled = opts.width ?? true
    let inMs = opts.durationMs ?? CROSSFADE_IN_MS
    let widthMs = opts.widthMs ?? CROSSFADE_WIDTH_MS
    let widthDelayOf = (from: ItemKey, to: ItemKey): number => {
        let specified = opts.widthDelayMs
        if (typeof specified === "function") return specified(from, to)
        return specified ?? 0
    }
    let staggerMs = opts.staggerMs ?? CROSSFADE_STAGGER_MS
    let reducedMs = opts.reducedMs ?? CROSSFADE_REDUCED_MS
    let getLevel = opts.level ?? defaultLevel
    let timing = { inMs, staggerMs, reducedMs }

    let tracks = new Map<HTMLElement, PropertyTrack>()
    let activeKey: ItemKey = opts.active
    let gen = 0
    let run: Run | null = null
    let destroyed = false

    let trackOf = (el: HTMLElement): PropertyTrack => {
        let track = tracks.get(el)
        if (!track) {
            track = createPropertyTrack(el)
            tracks.set(el, track)
        }
        return track
    }

    let cancelTracks = (): void => {
        tracks.get(cell)?.cancel("width")
        for (let [, el] of entries) tracks.get(el)?.cancel("opacity")
    }

    let clearMotionHints = (): void => {
        clearStyles(cell, WILL_CHANGE)
        for (let [, el] of entries) clearStyles(el, WILL_CHANGE)
    }

    applyStyles(cell, {
        display: "inline-grid",
        position: "relative",
        overflow: "hidden",
    })
    for (let [, el] of entries) {
        applyStyles(el, {
            "grid-area": "1 / 1",
            "justify-self": "start",
            "min-inline-size": "0",
        })
    }

    let place = (key: ItemKey): void => {
        for (let [itemKey, el] of entries) {
            let on = itemKey === key
            if (on) {
                el.style.removeProperty("position")
                el.style.removeProperty("inset-inline-start")
                el.style.removeProperty("inset-block-start")
                el.removeAttribute("aria-hidden")
                el.inert = false
            } else {
                applyStyles(el, {
                    position: "absolute",
                    "inset-inline-start": "0",
                    "inset-block-start": "0",
                })
                el.setAttribute("aria-hidden", "true")
                el.inert = true
            }
        }
    }

    let writeOpacity = (key: ItemKey): void => {
        for (let [itemKey, el] of entries) el.style.opacity = itemKey === key ? "1" : "0"
    }

    place(activeKey)
    writeOpacity(activeKey)

    let finish = (my: number, resolve: (ran: boolean) => void): void => {
        if (my !== gen) return
        clearStyles(cell, ["width"])
        clearMotionHints()
        if (run?.gen === my) run = null
        resolve(true)
    }

    let show = (key: ItemKey): Playback => {
        if (destroyed) return settled(false)
        if (!(key in opts.items)) return settled(true)
        if (key === activeKey) {
            if (run) return run.playback
            return settled(true)
        }

        let level = getLevel()
        let fromOpacity = new Map<ItemKey, number>()
        for (let [itemKey, el] of entries) fromOpacity.set(itemKey, readOpacity(el))
        let widthDelay = widthEnabled ? widthDelayOf(activeKey, key) : 0

        gen += 1
        let my = gen
        if (run) {
            run.resolve(false)
            run = null
        }
        let measureWidth = widthEnabled && canAnimateFull(level) && Boolean(opts.items[key])
        if (measureWidth) trackOf(cell).cancel("width")
        let fromWidth = readPx(cell)
        let targetWidth = fromWidth
        let tweenWidth = false
        if (measureWidth) {
            let savedWidth = cell.style.width
            let savedShrink = cell.style.flexShrink
            cell.style.flexShrink = "0"
            place(key)
            cell.style.width = "max-content"
            try {
                targetWidth = readPx(cell)
            } finally {
                if (savedWidth === "") cell.style.removeProperty("width")
                else cell.style.width = savedWidth
                if (savedShrink === "") cell.style.removeProperty("flex-shrink")
                else cell.style.flexShrink = savedShrink
            }
            tweenWidth = Math.abs(targetWidth - fromWidth) > WIDTH_EPSILON_PX
        }
        cancelTracks()
        clearMotionHints()

        activeKey = key
        if (tweenWidth) cell.style.width = px(fromWidth)
        else clearStyles(cell, ["width"])
        place(key)

        let { playback, resolve } = createPlayback()
        let started: Run = { gen: my, playback, resolve }
        run = started
        let innerCancel = playback.cancel
        playback.cancel = (): void => {
            if (run === started) {
                gen += 1
                cancelTracks()
                clearMotionHints()
                run = null
            }
            innerCancel()
        }

        let pending: Playback[] = []
        for (let [itemKey, el] of entries) {
            let incoming = itemKey === key
            let to = incoming ? 1 : 0
            let from = fromOpacity.get(itemKey) ?? to
            if (Math.abs(from - to) <= REST_EPSILON) {
                el.style.opacity = String(to)
                continue
            }
            let plan = fadePlan(level, incoming, from, timing)
            if (plan.durationMs > 0) applyStyles(el, { "will-change": "opacity" })
            pending.push(
                trackOf(el).to("opacity", String(to), {
                    durationMs: plan.durationMs,
                    delayMs: plan.delayMs,
                    easing: plan.easing,
                    from: String(from),
                }),
            )
        }

        if (tweenWidth) {
            applyStyles(cell, { "will-change": "width" })
            pending.push(
                trackOf(cell).to("width", px(targetWidth), {
                    durationMs: widthMs,
                    delayMs: widthDelay,
                    easing: CROSSFADE_WIDTH_EASING,
                    from: px(fromWidth),
                }),
            )
        }

        if (pending.length === 0) {
            finish(my, resolve)
            return playback
        }

        void Promise.all(pending.map((item) => item.done)).then(() => {
            finish(my, resolve)
        })
        return playback
    }

    let destroy = (): void => {
        if (destroyed) return
        destroyed = true
        gen += 1
        if (run) {
            run.resolve(false)
            run = null
        }
        cancelTracks()
        tracks.clear()
        clearStyles(cell, CELL_KEYS)
        for (let [, el] of entries) {
            clearStyles(el, ITEM_KEYS)
            el.removeAttribute("aria-hidden")
            el.inert = false
        }
    }

    return { show, destroy }
}
