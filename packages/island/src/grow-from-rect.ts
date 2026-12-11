import {
    canAnimate,
    canAnimateFull,
    createPropertyTrack,
    defaultLevel,
    staggerDelays,
    springEasing,
    type AnimationLevel,
    type Playback,
    type PropertyTweenOptions,
    type SpringEasing,
} from "@yorozu/animations"
import { ISLAND_OPEN_MS, ISLAND_REDUCED_MS } from "./phase"

export type GrowFromRectOpts = {
    from: DOMRect
    radiusFrom?: number
    radiusTo: number
    stagger?: HTMLElement[]
    level?: () => AnimationLevel
    /** Shape (clip and translate) duration in ms. Default 360 (`ISLAND_OPEN_MS`). The spring is re-solved for it. */
    durationMs?: number
    /** Easing for the shape. Replaces the spring curve. */
    easing?: string
    /** Fade duration at the reduced level, in ms. Default 150 (`ISLAND_REDUCED_MS`). */
    reducedMs?: number
}

export type ShrinkToRectOpts = {
    to: DOMRect
    radiusFrom?: number
    radiusTo?: number
    stagger?: HTMLElement[]
    level?: () => AnimationLevel
    /**
     * Shape duration in ms. Default 240 (the constants below). The fade delay and duration scale with it,
     * so the fade still ends with the shape. The spring is re-solved for it.
     */
    durationMs?: number
    /** Easing for the shape. Replaces the spring curve. */
    easing?: string
    /** Fade duration at the reduced level, in ms. Default 150 (`ISLAND_REDUCED_MS`). */
    reducedMs?: number
    /**
     * `"clip"` (default): the element is clipped down to the target rect and moved onto it; its content does not
     * scale. `"scale"`: the whole element (glass, radius, content) scales and moves onto the target rect, FLIP
     * style, with `transform-origin: 0 0`; the radius is counter-scaled so it ends at `radiusTo` on screen.
     */
    mode?: "clip" | "scale"
    /** `"scale"` only. Start of the element's fade, as a fraction of the shape duration, counted from the call (so it includes the 30 ms shape delay). Default 190/240 (0.79). */
    fadeAt?: number
    /** `"scale"` only. Length of the element's fade, as a fraction of the shape duration. Default 90/240 (0.375). */
    fadeFor?: number
}

const TILE_RADIUS_PX: number = 8
const OPEN_FADE_MS: number = 90
const CLOSE_SHAPE_MS: number = 240
const CLOSE_SHAPE_DELAY_MS: number = 30
const CLOSE_FADE_MS: number = 90
const CLOSE_FADE_DELAY_MS: number = 190
const STAGGER_START_MS: number = 120
const STAGGER_STEP_MS: number = 28
const STAGGER_MAX: number = 6
const STAGGER_FADE_MS: number = 200
const STAGGER_SHIFT_MS: number = 260
const STAGGER_SHIFT: string = "0px 6px"
const REST_TRANSLATE: string = "0px 0px"
const FADE_IN: string = "cubic-bezier(0.2, 0, 0, 1)"
const FADE_OUT: string = "cubic-bezier(0.4, 0, 1, 1)"
const OPEN_SPRING_PARAMS: { response: number; dampingFraction: number } = { response: 0.4189, dampingFraction: 0.8 }
const CLOSE_SPRING_PARAMS: { response: number; dampingFraction: number } = { response: 0.2327, dampingFraction: 1 }

const OPEN_SPRING: SpringEasing = springEasing(OPEN_SPRING_PARAMS, { durationMs: ISLAND_OPEN_MS })
const CLOSE_SPRING: SpringEasing = springEasing(CLOSE_SPRING_PARAMS, { durationMs: CLOSE_SHAPE_MS })

function openCurve(opts: GrowFromRectOpts): { ms: number; easing: string } {
    let ms = opts.durationMs ?? ISLAND_OPEN_MS
    if (opts.easing) return { ms, easing: opts.easing }
    if (ms === ISLAND_OPEN_MS) return { ms, easing: OPEN_SPRING.easing }
    return { ms, easing: springEasing(OPEN_SPRING_PARAMS, { durationMs: ms }).easing }
}

function closeCurve(opts: ShrinkToRectOpts): { ms: number; easing: string; k: number } {
    let ms = opts.durationMs ?? CLOSE_SHAPE_MS
    let k = ms / CLOSE_SHAPE_MS
    if (opts.easing) return { ms, easing: opts.easing, k }
    if (ms === CLOSE_SHAPE_MS) return { ms, easing: CLOSE_SPRING.easing, k }
    return { ms, easing: springEasing(CLOSE_SPRING_PARAMS, { durationMs: ms }).easing, k }
}

let runSeq = 0
let runOf: WeakMap<HTMLElement, number> = new WeakMap()

let scaled: WeakMap<HTMLElement, { origin: string; radius: string }> = new WeakMap()

function begin(el: HTMLElement): number {
    let id = ++runSeq
    runOf.set(el, id)
    undoScale(el)
    return id
}

/** `mode: "scale"` leaves `scale`, `border-radius` and `transform-origin` on the element; the next grow or shrink starts from the laid-out box. */
function undoScale(el: HTMLElement): void {
    let prev = scaled.get(el)
    if (!prev) return
    scaled.delete(el)
    let track = createPropertyTrack(el)
    track.cancel("scale")
    track.cancel("borderRadius")
    el.style.scale = ""
    el.style.borderRadius = prev.radius
    el.style.transformOrigin = prev.origin
}

function settled(ran: boolean): Playback {
    return {
        done: Promise.resolve(ran),
        cancel() {},
    }
}

function join(parts: Playback[]): Playback {
    if (parts.length === 0) return settled(true)
    let cancelled = false
    let done = Promise.all(parts.map((part) => part.done)).then((results) => {
        if (cancelled) return false
        return results.every(Boolean)
    })
    return {
        done,
        cancel() {
            cancelled = true
            for (let part of parts) part.cancel()
        },
    }
}

function write(el: HTMLElement, prop: "opacity" | "translate" | "clipPath", value: string): void {
    el.style[prop] = value
}

function tileOf(el: HTMLElement, source: DOMRect, radiusPx: number): { translate: string; clip: string } {
    let prev = el.style.translate
    el.style.translate = "none"
    let box = el.getBoundingClientRect()
    el.style.translate = prev
    let fw = Math.min(source.width, box.width)
    let fh = Math.min(source.height, box.height)
    return {
        translate: `${source.left - box.left}px ${source.top - box.top}px`,
        clip: `inset(0px ${box.width - fw}px ${box.height - fh}px 0px round ${radiusPx}px)`,
    }
}

function fullClip(radiusPx: number): string {
    return `inset(0px 0px 0px 0px round ${radiusPx}px)`
}

function levelOf(level?: () => AnimationLevel): AnimationLevel {
    return (level ?? defaultLevel)()
}

function go(el: HTMLElement, prop: string, to: string, options: PropertyTweenOptions): Playback {
    let track = createPropertyTrack(el)
    if (track.isAnimating(prop)) {
        return track.to(prop, to, {
            durationMs: options.durationMs,
            easing: options.easing,
            delayMs: options.delayMs,
        })
    }
    return track.to(prop, to, options)
}

function writeOpenRest(el: HTMLElement, stagger: HTMLElement[]): void {
    write(el, "opacity", "1")
    write(el, "translate", REST_TRANSLATE)
    write(el, "clipPath", "none")
    for (let child of stagger) {
        write(child, "opacity", "1")
        write(child, "translate", REST_TRANSLATE)
    }
}

function writeCloseRest(el: HTMLElement, tile: { translate: string; clip: string }, stagger: HTMLElement[]): void {
    write(el, "opacity", "0")
    write(el, "translate", tile.translate)
    write(el, "clipPath", tile.clip)
    for (let child of stagger) write(child, "opacity", "0")
}

export function growFromRect(el: HTMLElement, opts: GrowFromRectOpts): Playback {
    let id = begin(el)
    let stagger = opts.stagger ?? []
    let level = levelOf(opts.level)
    let radiusFrom = opts.radiusFrom ?? TILE_RADIUS_PX
    let curve = openCurve(opts)

    if (!canAnimate(level)) {
        writeOpenRest(el, stagger)
        return settled(true)
    }

    if (!canAnimateFull(level)) {
        write(el, "translate", REST_TRANSLATE)
        write(el, "clipPath", "none")
        for (let child of stagger) {
            write(child, "opacity", "1")
            write(child, "translate", REST_TRANSLATE)
        }
        return join([
            go(el, "opacity", "1", { durationMs: opts.reducedMs ?? ISLAND_REDUCED_MS, easing: "linear", from: "0" }),
        ])
    }

    let tile = tileOf(el, opts.from, radiusFrom)
    let clipTo = fullClip(opts.radiusTo)
    let delays = staggerDelays(stagger.length, {
        startMs: STAGGER_START_MS,
        stepMs: STAGGER_STEP_MS,
        max: STAGGER_MAX,
    })
    let clipPlay = go(el, "clipPath", clipTo, {
        durationMs: curve.ms,
        easing: curve.easing,
        from: tile.clip,
    })
    let parts: Playback[] = [
        go(el, "translate", REST_TRANSLATE, {
            durationMs: curve.ms,
            easing: curve.easing,
            from: tile.translate,
        }),
        clipPlay,
        go(el, "opacity", "1", { durationMs: OPEN_FADE_MS, easing: FADE_IN, from: "0.4" }),
    ]
    for (let [i, child] of stagger.entries()) {
        let delayMs = delays[i] ?? STAGGER_START_MS
        parts.push(go(child, "opacity", "1", { durationMs: STAGGER_FADE_MS, delayMs, easing: FADE_IN, from: "0" }))
        parts.push(
            go(child, "translate", REST_TRANSLATE, {
                durationMs: STAGGER_SHIFT_MS,
                delayMs,
                easing: FADE_IN,
                from: STAGGER_SHIFT,
            }),
        )
    }
    void clipPlay.done.then((ran) => {
        if (ran && runOf.get(el) === id) write(el, "clipPath", "none")
    })
    return join(parts)
}

export function shrinkToRect(el: HTMLElement, opts: ShrinkToRectOpts): Playback {
    begin(el)
    let stagger = opts.stagger ?? []
    let level = levelOf(opts.level)
    let radiusTo = opts.radiusTo ?? TILE_RADIUS_PX
    let radiusFrom = opts.radiusFrom ?? radiusTo
    let tile = tileOf(el, opts.to, radiusTo)
    let curve = closeCurve(opts)

    if (!canAnimate(level)) {
        writeCloseRest(el, tile, stagger)
        return settled(true)
    }

    if (!canAnimateFull(level)) {
        return join([go(el, "opacity", "0", { durationMs: opts.reducedMs ?? ISLAND_REDUCED_MS, easing: "linear" })])
    }

    if (opts.mode === "scale") return shrinkByScale(el, opts, stagger, radiusFrom, radiusTo, curve)

    let clipNow = el.style.clipPath
    let clipFrom = !clipNow || clipNow === "none" ? fullClip(radiusFrom) : undefined
    let parts: Playback[] = []
    for (let child of stagger) {
        parts.push(go(child, "opacity", "0", { durationMs: CLOSE_FADE_MS * curve.k, easing: FADE_OUT }))
    }
    parts.push(
        go(el, "clipPath", tile.clip, {
            durationMs: curve.ms,
            delayMs: CLOSE_SHAPE_DELAY_MS * curve.k,
            easing: curve.easing,
            from: clipFrom,
        }),
        go(el, "translate", tile.translate, {
            durationMs: curve.ms,
            delayMs: CLOSE_SHAPE_DELAY_MS * curve.k,
            easing: curve.easing,
        }),
        go(el, "opacity", "0", {
            durationMs: CLOSE_FADE_MS * curve.k,
            delayMs: CLOSE_FADE_DELAY_MS * curve.k,
            easing: "linear",
        }),
    )
    return join(parts)
}

function scaleTarget(el: HTMLElement, to: DOMRect): { translate: string; scale: string; sx: number; sy: number } {
    let prevT = el.style.translate
    let prevS = el.style.scale
    el.style.translate = "none"
    el.style.scale = "none"
    let box = el.getBoundingClientRect()
    el.style.translate = prevT
    el.style.scale = prevS
    let sx = box.width > 0 ? to.width / box.width : 1
    let sy = box.height > 0 ? to.height / box.height : 1
    return { translate: `${to.left - box.left}px ${to.top - box.top}px`, scale: `${sx} ${sy}`, sx, sy }
}

function shrinkByScale(
    el: HTMLElement,
    opts: ShrinkToRectOpts,
    stagger: HTMLElement[],
    radiusFrom: number,
    radiusTo: number,
    curve: { ms: number; easing: string; k: number },
): Playback {
    let target = scaleTarget(el, opts.to)
    let delayMs = CLOSE_SHAPE_DELAY_MS * curve.k
    let fadeAt = opts.fadeAt ?? CLOSE_FADE_DELAY_MS / CLOSE_SHAPE_MS
    let fadeFor = opts.fadeFor ?? CLOSE_FADE_MS / CLOSE_SHAPE_MS
    if (!scaled.has(el)) scaled.set(el, { origin: el.style.transformOrigin, radius: el.style.borderRadius })
    el.style.transformOrigin = "0px 0px"
    let radius = `${radiusTo / Math.max(target.sx, 0.01)}px / ${radiusTo / Math.max(target.sy, 0.01)}px`
    let parts: Playback[] = []
    for (let child of stagger) {
        parts.push(go(child, "opacity", "0", { durationMs: CLOSE_FADE_MS * curve.k, easing: FADE_OUT }))
    }
    parts.push(
        go(el, "translate", target.translate, { durationMs: curve.ms, delayMs, easing: curve.easing }),
        go(el, "scale", target.scale, { durationMs: curve.ms, delayMs, easing: curve.easing, from: "1 1" }),
        go(el, "borderRadius", radius, {
            durationMs: curve.ms,
            delayMs,
            easing: curve.easing,
            from: `${radiusFrom}px`,
        }),
        go(el, "opacity", "0", { durationMs: fadeFor * curve.ms, delayMs: fadeAt * curve.ms, easing: "linear" }),
    )
    return join(parts)
}
