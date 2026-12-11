import { canAnimateFull, defaultLevel, type AnimationLevel } from "../core/level"
import type { Playback } from "../core/types"
import { playScrollTween, SCROLL_TWEEN_MS } from "../scroll-tween/scroll"

/** Where the target lands in the scroller: under the start inset, above the end inset, or centred. */
export type ScrollAnchorAlign = "start" | "end" | "center"

export type ScrollAnchorPhase = "scroll" | "load" | "place" | "done" | "error" | "cancelled"

export type ScrollToAnchorOptions = {
    /** The target in the current DOM, or null when it is outside the loaded window. */
    find: () => HTMLElement | null
    /** Loads the window around the target and renders it (load-around). Called only when `find()` is null. */
    load?: () => Promise<void>
    align?: ScrollAnchorAlign
    /** Space covered at the top (header glass, sticky pill) and at the bottom (composer). */
    insetStart?: number
    insetEnd?: number
    /** Read once per call, like every other primitive. Default `defaultLevel`. */
    level?: () => AnimationLevel
    durationMs?: number
    /** Targets further than this many viewports first snap to one viewport away, then tween. Default 3. */
    snapViewports?: number
    onPhase?: (phase: ScrollAnchorPhase) => void
}

export type ScrollToAnchorPlayback = Playback & { readonly phase: ScrollAnchorPhase }

export const SCROLL_ANCHOR_SNAP_VIEWPORTS: number = 3

type Box = { top: number; height: number }

/** scrollTop that puts `target` at `align` inside `scroller`, clamped to the scroll range. */
export function anchorScrollTop(
    scroller: Box & { scrollTop: number; clientHeight: number; scrollHeight: number },
    target: Box,
    align: ScrollAnchorAlign = "start",
    insetStart: number = 0,
    insetEnd: number = 0,
): number {
    let offset = scroller.scrollTop + target.top - scroller.top
    let top =
        align === "start"
            ? offset - insetStart
            : align === "end"
              ? offset + target.height - scroller.clientHeight + insetEnd
              : offset + target.height / 2 - (insetStart + (scroller.clientHeight - insetStart - insetEnd) / 2)
    return Math.max(0, Math.min(scroller.scrollHeight - scroller.clientHeight, Math.round(top)))
}

/** Where a far jump snaps before the tween: one viewport short of the target, on the side the user comes from. */
export function snapStart(
    from: number,
    to: number,
    viewport: number,
    snapViewports: number = SCROLL_ANCHOR_SNAP_VIEWPORTS,
): number {
    if (Math.abs(to - from) <= snapViewports * viewport) return from
    return to + Math.sign(from - to) * viewport
}

function measure(scroller: HTMLElement, el: HTMLElement, o: ScrollToAnchorOptions): number {
    let sr = scroller.getBoundingClientRect()
    let tr = el.getBoundingClientRect()
    return anchorScrollTop(
        {
            top: sr.top,
            height: sr.height,
            scrollTop: scroller.scrollTop,
            clientHeight: scroller.clientHeight,
            scrollHeight: scroller.scrollHeight,
        },
        { top: tr.top, height: tr.height },
        o.align,
        o.insetStart,
        o.insetEnd,
    )
}

/**
 * Scroll a history to a message that may not be loaded yet.
 * Loaded target: high = snap-then-tween (durationMs), med/low = instant.
 * Not loaded: `load()` (the host shows its skeleton), then the target is placed instantly at `align`, so the
 * content never scrolls past the user while it appears. A rejected load resolves `done` false with phase "error";
 * the host shows its inline error and calls again for Retry.
 */
export function playScrollToAnchor(scroller: HTMLElement, o: ScrollToAnchorOptions): ScrollToAnchorPlayback {
    let level = (o.level ?? defaultLevel)()
    let phase: ScrollAnchorPhase = "scroll"
    let inner: Playback | null = null
    let cancelled = false
    let set = (p: ScrollAnchorPhase) => {
        phase = p
        o.onPhase?.(p)
    }
    let run = async (): Promise<boolean> => {
        let el = o.find()
        if (!el) {
            if (!o.load) {
                set("error")
                return false
            }
            set("load")
            try {
                await o.load()
            } catch {
                if (!cancelled) set("error")
                return false
            }
            if (cancelled) return false
            el = o.find()
            if (!el) {
                set("error")
                return false
            }
            set("place")
            scroller.scrollTop = measure(scroller, el, o)
            set("done")
            return true
        }
        set("scroll")
        let to = measure(scroller, el, o)
        if (!canAnimateFull(level)) {
            scroller.scrollTop = to
            set("done")
            return true
        }
        scroller.scrollTop = snapStart(scroller.scrollTop, to, scroller.clientHeight, o.snapViewports)
        inner = playScrollTween(scroller, { top: to, durationMs: o.durationMs ?? SCROLL_TWEEN_MS })
        let ok = await inner.done
        if (!cancelled) set(ok ? "done" : "cancelled")
        return ok && !cancelled
    }
    let done = run()
    return {
        done,
        cancel: () => {
            if (cancelled || phase === "done" || phase === "error") return
            cancelled = true
            inner?.cancel()
            set("cancelled")
        },
        get phase() {
            return phase
        },
    }
}
