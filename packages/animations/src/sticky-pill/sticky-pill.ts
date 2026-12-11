import { canAnimate, canAnimateFull, defaultLevel, type AnimationLevel } from "../core/level"

/**
 * Sticky date pill for chat histories. Two modes:
 * - "sticky" (default): every section header is `position: sticky` in CSS; this tracks which header is stuck
 *   (data-stuck on the header, for a fill-only style change) and which section is under the top edge.
 * - "float": one overlay pill under the top edge shows the label of the section under it, rolls the label when the
 *   section changes, hands off to the inline header when that header reaches the edge, and hides after `idleMs`.
 * Reduced (med): label change cross-fades, no roll. Low: instant.
 */
export type StickyPillMode = "sticky" | "float"

export type StickyPillOptions = {
    scroller: HTMLElement
    sections: () => HTMLElement[]
    header: (section: HTMLElement) => HTMLElement | null
    label?: (section: HTMLElement) => string
    mode?: StickyPillMode
    /** Distance from the scroller's top edge where the pill sits (header clearance + gap). */
    insetTop?: number
    /** float: the overlay pill and its label element. */
    overlay?: HTMLElement
    overlayLabel?: HTMLElement
    idleMs?: number
    rollMs?: number
    reducedMs?: number
    level?: () => AnimationLevel
    onActive?: (section: HTMLElement | null) => void
}

export type StickyPill = {
    update: (scrolling?: boolean) => void
    destroy: () => void
    readonly active: HTMLElement | null
}

export const STICKY_PILL_IDLE_MS: number = 1400
export const STICKY_PILL_ROLL_MS: number = 220

/** Index of the last section whose top is at or above `line`, or -1. `tops` are in ascending order. */
export function activeSectionIndex(tops: readonly number[], line: number): number {
    let i = -1
    for (let k = 0; k < tops.length; k++) {
        if (tops[k]! <= line) i = k
        else break
    }
    return i
}

export function createStickyPill(o: StickyPillOptions): StickyPill {
    let mode = o.mode ?? "sticky"
    let inset = o.insetTop ?? 0
    let idleMs = o.idleMs ?? STICKY_PILL_IDLE_MS
    let active: HTMLElement | null = null
    let shownLabel: string | null = null
    let idleTimer: ReturnType<typeof setTimeout> | null = null
    let lastScroll = 0
    let level = () => o.level?.() ?? defaultLevel()

    let roll = (el: HTMLElement) => {
        let l = level()
        if (canAnimateFull(l))
            el.animate(
                [
                    { opacity: 0, transform: "translateY(60%)" },
                    { opacity: 1, transform: "none" },
                ],
                { duration: o.rollMs ?? STICKY_PILL_ROLL_MS, easing: "cubic-bezier(0.2, 0, 0, 1)" },
            )
        else if (canAnimate(l)) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: o.reducedMs ?? 150 })
    }

    let update = (scrolling = false) => {
        let line = o.scroller.getBoundingClientRect().top + inset
        let secs = o.sections()
        let idx = activeSectionIndex(
            secs.map((s) => s.getBoundingClientRect().top),
            line + 1,
        )
        let next = idx >= 0 ? secs[idx]! : null
        for (let s of secs) {
            let h = o.header(s)
            if (!h) continue
            let stuck =
                s === next && h.getBoundingClientRect().top <= line + 1 && s.getBoundingClientRect().top < line - 1
            if (stuck && mode === "sticky") h.dataset.stuck = ""
            else delete h.dataset.stuck
        }
        if (next !== active) {
            active = next
            o.onActive?.(active)
        }
        if (mode !== "float" || !o.overlay) return
        if (scrolling) lastScroll = Date.now()
        let head = active ? o.header(active) : null
        let inlineAtEdge = !active || (head != null && head.getBoundingClientRect().top >= line - 4)
        let visible = !!active && !inlineAtEdge && Date.now() - lastScroll < idleMs
        if (visible) o.overlay.dataset.visible = ""
        else delete o.overlay.dataset.visible
        let text = active ? (o.label?.(active) ?? active.dataset.label ?? "") : null
        if (text != null && text !== shownLabel) {
            let target = o.overlayLabel ?? o.overlay
            let had = shownLabel != null
            shownLabel = text
            target.textContent = text
            if (had && visible) roll(target)
        }
        if (scrolling) {
            if (idleTimer) clearTimeout(idleTimer)
            idleTimer = setTimeout(() => update(false), idleMs + 50)
        }
    }

    let onScroll = () => update(true)
    o.scroller.addEventListener("scroll", onScroll, { passive: true })
    update(false)
    return {
        update,
        destroy: () => {
            o.scroller.removeEventListener("scroll", onScroll)
            if (idleTimer) clearTimeout(idleTimer)
            for (let sec of o.sections()) {
                let h = o.header(sec)
                if (h) delete h.dataset.stuck
            }
            if (o.overlay) delete o.overlay.dataset.visible
        },
        get active() {
            return active
        },
    }
}
