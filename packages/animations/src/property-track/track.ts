import { MOTION_EASE } from "../core/motion-timing"
import { animateElement, createPlayback } from "../core/playback"
import type { Playback } from "../core/types"

export type PropertyTweenOptions = {
    durationMs: number
    easing?: string
    delayMs?: number
    from?: string
}

export type PropertyTrack = {
    to(prop: string, value: string, options: PropertyTweenOptions): Playback
    cancel(prop?: string): void
    isAnimating(prop?: string): boolean
    destroy(): void
}

type Slot = {
    anim: Animation
    resolve: (ran: boolean) => void
}

const slotsByEl: WeakMap<HTMLElement, Map<string, Slot>> = new WeakMap()

function asStyleMap(style: CSSStyleDeclaration): Record<string, string> {
    return style as unknown as Record<string, string>
}

function readComputed(el: HTMLElement, prop: string): string {
    return asStyleMap(getComputedStyle(el))[prop] ?? ""
}

function writeRest(el: HTMLElement, prop: string, value: string): void {
    asStyleMap(el.style)[prop] = value
}

function slotMap(el: HTMLElement): Map<string, Slot> {
    let map = slotsByEl.get(el)
    if (!map) {
        map = new Map()
        slotsByEl.set(el, map)
    }
    return map
}

function dropEmpty(el: HTMLElement, map: Map<string, Slot>): void {
    if (map.size === 0) slotsByEl.delete(el)
}

function commitVisual(el: HTMLElement, prop: string, anim: Animation): void {
    if (typeof anim.commitStyles === "function") {
        anim.commitStyles()
        return
    }
    writeRest(el, prop, readComputed(el, prop))
}

function stopSlot(el: HTMLElement, prop: string, slot: Slot, commit: boolean): void {
    let map = slotsByEl.get(el)
    if (!map || map.get(prop) !== slot) return
    if (commit) commitVisual(el, prop, slot.anim)
    slot.anim.cancel()
    map.delete(prop)
    dropEmpty(el, map)
    slot.resolve(false)
}

export function animateFrom(el: HTMLElement, prop: string, to: string, options: PropertyTweenOptions): Playback {
    let from = options.from ?? readComputed(el, prop)
    let prevMap = slotsByEl.get(el)
    let prev = prevMap?.get(prop)
    if (prev) stopSlot(el, prop, prev, false)

    writeRest(el, prop, to)

    let { playback, resolve, isCancelled } = createPlayback()
    if (options.durationMs <= 0 || (!el.isConnected && options.from === undefined)) {
        resolve(true)
        return playback
    }

    let anim = animateElement(el, [{ [prop]: from }, { [prop]: to }], {
        duration: options.durationMs,
        delay: options.delayMs ?? 0,
        easing: options.easing ?? MOTION_EASE,
        fill: "backwards",
    })
    if (!anim) {
        resolve(true)
        return playback
    }

    let map = slotMap(el)
    let slot: Slot = { anim, resolve }
    map.set(prop, slot)

    let cancel = playback.cancel
    playback.cancel = () => {
        stopSlot(el, prop, slot, true)
        cancel()
    }

    let finish = (ran: boolean): void => {
        let current = slotsByEl.get(el)
        if (!current || current.get(prop) !== slot) return
        current.delete(prop)
        dropEmpty(el, current)
        resolve(ran)
    }

    void anim.finished.then(
        () => finish(true),
        () => {
            if (!isCancelled() && slotsByEl.get(el)?.get(prop) === slot) finish(false)
        },
    )
    return playback
}

export function createPropertyTrack(el: HTMLElement): PropertyTrack {
    let to = (prop: string, value: string, options: PropertyTweenOptions): Playback =>
        animateFrom(el, prop, value, options)

    let cancel = (prop?: string): void => {
        let map = slotsByEl.get(el)
        if (!map) return
        if (prop !== undefined) {
            let slot = map.get(prop)
            if (slot) stopSlot(el, prop, slot, true)
            return
        }
        for (let key of [...map.keys()]) {
            let slot = map.get(key)
            if (slot) stopSlot(el, key, slot, true)
        }
    }

    let isAnimating = (prop?: string): boolean => {
        let map = slotsByEl.get(el)
        if (!map) return false
        if (prop !== undefined) return map.has(prop)
        return map.size > 0
    }

    let destroy = (): void => {
        cancel()
    }

    return { to, cancel, isAnimating, destroy }
}
