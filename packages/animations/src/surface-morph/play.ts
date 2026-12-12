import { canAnimateFull, defaultLevel, type AnimationLevel } from "../core/level"
import { MOTION_SPRING_EASE } from "../core/motion-timing"
import { animateElement, createPlayback } from "../core/playback"
import { applyStyles } from "../core/styles"
import type { Playback } from "../core/types"

export const SURFACE_MORPH_MS: number = 420
export const SURFACE_MORPH_STAGGER_MS: number = 30
export const SURFACE_MORPH_REDUCED_MS: number = 150

const GHOST_FADE_MS: number = 40
const CONTENT_FADE_END: number = 0.4
const PART_START: number = 0.45
const PART_SPAN: number = 0.55
const PART_RISE_PX: number = 6

const GHOST_PROPS: readonly string[] = [
    "position",
    "left",
    "top",
    "width",
    "height",
    "border-radius",
    "background",
    "pointer-events",
    "box-sizing",
    "padding",
    "border-width",
    "z-index",
    "opacity",
]

export type SurfaceMorphOptions = {
    from: DOMRect | HTMLElement
    to: HTMLElement
    host?: HTMLElement
    fromFill: string
    toFill?: string
    fromRadius?: string
    toRadius?: string
    fromContent?: HTMLElement
    toParts?: readonly HTMLElement[]
    durationMs?: number
    staggerMs?: number
    easing?: string
    level?: () => AnimationLevel
}

function px(value: number): string {
    return `${value}px`
}

function isFromElement(from: DOMRect | HTMLElement): from is HTMLElement {
    return typeof HTMLElement !== "undefined" && from instanceof HTMLElement
}

function measure(from: DOMRect | HTMLElement): DOMRect {
    if (isFromElement(from)) return from.getBoundingClientRect()
    return from
}

function clearGhost(ghost: HTMLElement): void {
    for (let prop of GHOST_PROPS) ghost.style.removeProperty(prop)
    ghost.remove()
}

type StyleRestore = {
    el: HTMLElement
    prop: string
    value: string
    priority: string
}

function override(el: HTMLElement, prop: string, value: string, restores: StyleRestore[]): void {
    restores.push({
        el,
        prop,
        value: el.style.getPropertyValue(prop),
        priority: el.style.getPropertyPriority(prop),
    })
    el.style.setProperty(prop, value)
}

function restoreStyles(restores: StyleRestore[]): void {
    for (let item of restores) {
        if (item.value) item.el.style.setProperty(item.prop, item.value, item.priority)
        else item.el.style.removeProperty(item.prop)
    }
    restores.length = 0
}

let active: WeakMap<HTMLElement, Playback> = new WeakMap()

function ownersOf(opts: SurfaceMorphOptions): HTMLElement[] {
    return isFromElement(opts.from) ? [opts.to, opts.from] : [opts.to]
}

function bindPlayback(anims: Animation[], teardown: () => void): Playback {
    let { playback, resolve } = createPlayback()
    let owned = false
    let cancel = playback.cancel

    let finish = (ran: boolean): void => {
        if (owned) return
        owned = true
        for (let anim of anims) anim.cancel()
        teardown()
        if (ran) resolve(true)
        else cancel()
    }

    playback.cancel = () => {
        finish(false)
    }

    if (anims.length === 0) {
        finish(true)
        return playback
    }

    let pending = anims.length
    let failed = false
    for (let anim of anims) {
        void anim.finished.then(
            () => {
                if (owned) return
                pending -= 1
                if (pending > 0) return
                finish(!failed)
            },
            () => {
                if (owned) return
                failed = true
                pending -= 1
                if (pending > 0) return
                finish(false)
            },
        )
    }
    return playback
}

function run(anims: Animation[], el: Element, frames: Keyframe[], options: KeyframeAnimationOptions): void {
    let anim = animateElement(el, frames, options)
    if (anim) anims.push(anim)
}

function cloneLabel(content: HTMLElement, fromRect: DOMRect, ghost: HTMLElement): HTMLElement {
    let box = content.getBoundingClientRect()
    let style = getComputedStyle(content)
    let clone = content.cloneNode(true) as HTMLElement
    clone.removeAttribute("id")
    for (let node of clone.querySelectorAll("[id]")) node.removeAttribute("id")
    let flex = style.display.includes("flex")
    applyStyles(clone, {
        position: "absolute",
        left: px(box.left - fromRect.left),
        top: px(box.top - fromRect.top),
        width: px(box.width),
        height: px(box.height),
        margin: "0",
        "box-sizing": "border-box",
        "pointer-events": "none",
        display: flex ? "flex" : "block",
        "align-items": style.alignItems,
        "justify-content": style.justifyContent,
        gap: style.gap,
        color: style.color,
        "font-family": style.fontFamily,
        "font-size": style.fontSize,
        "font-weight": style.fontWeight,
        "font-style": style.fontStyle,
        "letter-spacing": style.letterSpacing,
        "line-height": style.lineHeight,
        "text-align": style.textAlign,
        "white-space": style.whiteSpace,
    })
    ghost.append(clone)
    return clone
}

function playFull(opts: SurfaceMorphOptions): Playback {
    let duration = opts.durationMs
    if (duration == null || !Number.isFinite(duration)) duration = SURFACE_MORPH_MS
    duration = Math.max(0, duration)
    let easing = opts.easing ?? MOTION_SPRING_EASE
    let host = opts.host ?? document.body
    let fromRect = measure(opts.from)
    let toRect = opts.to.getBoundingClientRect()
    let fromRadius = opts.fromRadius ?? "0px"
    let toRadius = opts.toRadius ?? fromRadius
    let toFill = opts.toFill ?? opts.fromFill
    let restores: StyleRestore[] = []
    let anims: Animation[] = []
    let ghost = document.createElement("div")
    ghost.setAttribute("aria-hidden", "true")
    applyStyles(ghost, {
        position: "fixed",
        left: px(fromRect.left),
        top: px(fromRect.top),
        width: px(fromRect.width),
        height: px(fromRect.height),
        "border-radius": fromRadius,
        background: opts.fromFill,
        "pointer-events": "none",
        "box-sizing": "border-box",
        padding: "0",
        "border-width": "0",
        "z-index": "2147483647",
        opacity: "1",
    })
    host.append(ghost)
    if (isFromElement(opts.from)) override(opts.from, "opacity", "0", restores)

    let frames: Keyframe[] = [
        {
            left: px(fromRect.left),
            top: px(fromRect.top),
            width: px(fromRect.width),
            height: px(fromRect.height),
            borderRadius: fromRadius,
            backgroundColor: opts.fromFill,
        },
        {
            left: px(toRect.left),
            top: px(toRect.top),
            width: px(toRect.width),
            height: px(toRect.height),
            borderRadius: toRadius,
            backgroundColor: toFill,
        },
    ]
    run(anims, ghost, frames, { duration, easing, fill: "forwards" })
    let fade = Math.min(GHOST_FADE_MS, duration)
    run(anims, ghost, [{ opacity: "1" }, { opacity: "0" }], {
        duration: fade,
        delay: duration - fade,
        easing: "linear",
        fill: "both",
    })

    let label = opts.fromContent
    if (label && isFromElement(opts.from) && opts.from.contains(label)) {
        label = cloneLabel(label, fromRect, ghost)
    }
    if (label) {
        run(
            anims,
            label,
            [
                { opacity: "1", offset: 0 },
                { opacity: "0", offset: CONTENT_FADE_END },
                { opacity: "0", offset: 1 },
            ],
            { duration, easing, fill: "forwards" },
        )
    }

    let stagger = opts.staggerMs ?? SURFACE_MORPH_STAGGER_MS
    let parts = opts.toParts ?? []
    for (let i = 0; i < parts.length; i++) {
        let delay = duration * PART_START + i * stagger
        run(
            anims,
            parts[i]!,
            [
                { opacity: "0", transform: `translateY(${PART_RISE_PX}px)` },
                { opacity: "1", transform: "none" },
            ],
            { duration: duration * PART_SPAN, delay, easing, fill: "both" },
        )
    }

    return bindPlayback(anims, () => {
        restoreStyles(restores)
        clearGhost(ghost)
    })
}

function playReduced(opts: SurfaceMorphOptions): Playback {
    let anims: Animation[] = []
    let seen = new Set<HTMLElement>()
    let timing: KeyframeAnimationOptions = {
        duration: SURFACE_MORPH_REDUCED_MS,
        easing: "linear",
        fill: "both",
    }

    let fadeOut = (el: HTMLElement | undefined): void => {
        if (!el || seen.has(el)) return
        seen.add(el)
        run(anims, el, [{ opacity: "1" }, { opacity: "0" }], timing)
    }
    let fadeIn = (el: HTMLElement | undefined): void => {
        if (!el || seen.has(el)) return
        seen.add(el)
        run(anims, el, [{ opacity: "0" }, { opacity: "1" }], timing)
    }

    fadeOut(opts.fromContent)
    if (isFromElement(opts.from)) fadeOut(opts.from)
    fadeIn(opts.to)
    for (let part of opts.toParts ?? []) fadeIn(part)

    return bindPlayback(anims, () => undefined)
}

export function playSurfaceMorph(opts: SurfaceMorphOptions): Playback {
    let owners = ownersOf(opts)
    for (let owner of owners) active.get(owner)?.cancel()
    let level = (opts.level ?? defaultLevel)()
    let playback = canAnimateFull(level) ? playFull(opts) : playReduced(opts)
    for (let owner of owners) active.set(owner, playback)
    void playback.done.then(() => {
        for (let owner of owners) {
            if (active.get(owner) === playback) active.delete(owner)
        }
    })
    return playback
}
