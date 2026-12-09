import { defaultLevel, type AnimationLevel } from "../core/level"
import { MOTION_EASE_OUT, MOTION_SPRING_EASE } from "../core/motion-timing"
import { animateElement, createPlayback } from "../core/playback"
import { applyStyles } from "../core/styles"
import type { Playback } from "../core/types"
import type { Rect } from "../rect/types"

let flights = new WeakMap<HTMLElement, Playback>()

export const ELEMENT_FLIGHT_MS: number = 420
export const ELEMENT_FLIGHT_REDUCED_MS: number = 150
export const ELEMENT_FLIGHT_ARC_PX: number = 40
export const ELEMENT_FLIGHT_EASING: string = MOTION_SPRING_EASE
export const ELEMENT_FLIGHT_LAND_MS: number = 160

export type ElementFlightOptions = {
    host: HTMLElement
    from: Rect
    to: HTMLElement
    content: string | Node
    arcPx?: number
    durationMs?: number
    easing?: string
    hideTarget?: boolean
    landPulse?: boolean
    level?: () => AnimationLevel
}

function settle(): Playback {
    let { playback, resolve } = createPlayback()
    resolve(true)
    return playback
}

function flightTransform(x: number, y: number, scale: number): string {
    return `translate(${x}px, ${y}px) scale(${scale})`
}

function clearCloneIds(node: Node): void {
    if (node instanceof Element) node.removeAttribute("id")
    let scope = parentScope(node)
    if (!scope) return
    for (let el of scope.querySelectorAll("[id]")) el.removeAttribute("id")
}

function parentScope(node: Node): ParentNode | null {
    if (node instanceof Element) return node
    if (typeof DocumentFragment !== "undefined" && node instanceof DocumentFragment) return node
    return null
}

function playReduced(options: ElementFlightOptions): Playback {
    let { playback, resolve } = createPlayback()
    let anim = animateElement(options.to, [{ opacity: "0" }, { opacity: "1" }], {
        duration: ELEMENT_FLIGHT_REDUCED_MS,
        easing: "linear",
        fill: "none",
    })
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

function playHigh(options: ElementFlightOptions): Playback {
    let g = options.from.height * 0.62
    if (!Number.isFinite(options.from.height) || g === 0) return settle()
    let box = options.to.getBoundingClientRect()
    if (box.width === 0) return settle()

    let arc = options.arcPx ?? ELEMENT_FLIGHT_ARC_PX
    let durationMs = options.durationMs ?? ELEMENT_FLIGHT_MS
    let easing = options.easing ?? ELEMENT_FLIGHT_EASING
    let hideTarget = options.hideTarget !== false
    let landPulse = options.landPulse !== false
    let ghost = document.createElement("span")
    ghost.setAttribute("aria-hidden", "true")
    if (typeof options.content === "string") ghost.textContent = options.content
    else {
        let clone = options.content.cloneNode(true)
        clearCloneIds(clone)
        ghost.appendChild(clone)
    }

    let sourceX = options.from.left + options.from.width / 2
    let sourceY = options.from.top + options.from.height / 2
    applyStyles(ghost, {
        position: "fixed",
        display: "flex",
        "align-items": "center",
        "justify-content": "center",
        "text-align": "center",
        "pointer-events": "none",
        "line-height": "1",
        "z-index": "2147483647",
        width: `${g}px`,
        height: `${g}px`,
        left: `${sourceX - g / 2}px`,
        top: `${sourceY - g / 2}px`,
        "font-size": `${g}px`,
    })
    options.host.appendChild(ghost)

    let parsed = parseFloat(getComputedStyle(options.to).fontSize)
    let fontPx = Number.isFinite(parsed) ? parsed : 16
    let scale = fontPx / g
    let dx = box.left + box.width / 2 - sourceX
    let dy = box.top + box.height / 2 - sourceY
    let savedOpacity = ""
    if (hideTarget) {
        savedOpacity = options.to.style.opacity
        options.to.style.opacity = "0"
    }

    let { playback, resolve } = createPlayback()
    let owned = false
    const restoreOpacity = (): void => {
        if (hideTarget) options.to.style.opacity = savedOpacity
    }
    const removeGhost = (): void => {
        ghost.remove()
    }
    let anim = animateElement(
        ghost,
        [
            { transform: flightTransform(0, 0, 1) },
            { transform: flightTransform(dx / 2, dy / 2 - arc, ((1 + scale) / 2) * 1.15), offset: 0.5 },
            { transform: flightTransform(dx, dy, scale) },
        ],
        { duration: durationMs, easing, fill: "forwards" },
    )

    if (!anim) {
        removeGhost()
        restoreOpacity()
        resolve(true)
        return playback
    }

    let cancel = playback.cancel
    playback.cancel = () => {
        if (owned) return
        owned = true
        anim.cancel()
        removeGhost()
        restoreOpacity()
        cancel()
    }

    const finish = (): void => {
        if (owned) return
        owned = true
        restoreOpacity()
        removeGhost()
        resolve(true)
        if (!landPulse) return
        options.to.animate([{ transform: "scale(1.25)" }, { transform: "scale(1)" }], {
            duration: ELEMENT_FLIGHT_LAND_MS,
            easing: MOTION_EASE_OUT,
            fill: "none",
        })
    }

    void anim.finished.then(
        () => finish(),
        () => {
            if (owned) return
            owned = true
            removeGhost()
            restoreOpacity()
            resolve(false)
        },
    )
    return playback
}

export function playElementFlight(options: ElementFlightOptions): Playback {
    flights.get(options.to)?.cancel()
    let level = (options.level ?? defaultLevel)()
    let playback: Playback
    if (level === "low") playback = settle()
    else if (level === "med") playback = playReduced(options)
    else playback = playHigh(options)
    flights.set(options.to, playback)
    return playback
}
