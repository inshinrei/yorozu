import { rampEdgeDelta, type EdgeOvershoot, type EdgeRamp, type EdgeRange } from "./edge-delta"

export type EdgeAutoScrollAxis = "x" | "y" | "both"
export type EdgeAutoScrollRamp = EdgeRamp

export type EdgeAutoScrollOptions = {
    axis?: EdgeAutoScrollAxis
    zone?: number
    maxSpeed?: number
    ramp?: EdgeAutoScrollRamp
    overshoot?: EdgeOvershoot
    freezeMax?: boolean
    reducedFactor?: number
    maxDtMs?: number
    insets?: () => { top?: number; bottom?: number; left?: number; right?: number }
    isActive?: () => boolean
    level?: () => "low" | "med" | "high"
    onScroll?: (delta: { x: number; y: number }, viewport: HTMLElement) => void
}

export type EdgeAutoScroll = {
    start(viewport: HTMLElement): void
    update(pointer: { x: number; y: number }): void
    stop(): void
    readonly active: boolean
    readonly delta: { x: number; y: number }
    destroy(): void
}

type Axis = "x" | "y"

type Phase =
    | { kind: "idle" }
    | { kind: "dead" }
    | {
          kind: "live"
          viewport: HTMLElement
          frame: number | null
          frozenMaxX: number
          frozenMaxY: number
          lastTs: number | null
      }

export function createEdgeAutoScroll(opts?: EdgeAutoScrollOptions): EdgeAutoScroll {
    let axis = opts?.axis ?? "y"
    let zone = opts?.zone ?? 56
    let maxSpeed = opts?.maxSpeed ?? 840
    let ramp = opts?.ramp ?? "quadratic"
    let overshoot = opts?.overshoot ?? "clamp"
    let freezeMax = opts?.freezeMax ?? true
    let reducedFactor = opts?.reducedFactor ?? 1
    let maxDtMs = opts?.maxDtMs ?? 50
    let insets = opts?.insets
    let isActive = opts?.isActive
    let level = opts?.level
    let onScroll = opts?.onScroll

    let phase: Phase = { kind: "idle" }
    let pointer: { x: number; y: number } | null = null
    let deltaX = 0
    let deltaY = 0

    function scrollLimit(viewport: HTMLElement, which: Axis): number {
        if (freezeMax) {
            if (phase.kind !== "live") return 0
            return which === "x" ? phase.frozenMaxX : phase.frozenMaxY
        }
        if (which === "y") return Math.max(0, viewport.scrollHeight - viewport.clientHeight)
        return Math.max(0, viewport.scrollWidth - viewport.clientWidth)
    }

    function readScroll(viewport: HTMLElement, which: Axis): number {
        return which === "y" ? viewport.scrollTop : viewport.scrollLeft
    }

    function writeScroll(viewport: HTMLElement, which: Axis, next: number): void {
        if (which === "y") viewport.scrollTop = next
        else viewport.scrollLeft = next
    }

    function ranges(viewport: HTMLElement): { x: EdgeRange; y: EdgeRange } {
        let rect = viewport.getBoundingClientRect()
        let pad = insets?.()
        let top = pad?.top ?? 0
        let right = pad?.right ?? 0
        let bottom = pad?.bottom ?? 0
        let left = pad?.left ?? 0
        return {
            x: { start: rect.left + left, end: rect.right - right },
            y: { start: rect.top + top, end: rect.bottom - bottom },
        }
    }

    function requested(which: Axis, coord: number, viewport: HTMLElement, magnitude: number): number {
        let range = ranges(viewport)[which]
        return rampEdgeDelta(coord, range, zone, magnitude, overshoot, ramp)
    }

    function applyAxis(which: Axis, step: number, viewport: HTMLElement): number {
        if (step === 0) return 0
        let cur = readScroll(viewport, which)
        // A host can move scrollTop past a frozen max (older history prepended and re-anchored).
        // Never pull the viewport back to the frozen max: only move toward the edge the pointer asks for.
        let limit = Math.max(scrollLimit(viewport, which), cur)
        let next = Math.max(0, Math.min(limit, cur + step))
        if (next === cur) return 0
        writeScroll(viewport, which, next)
        return readScroll(viewport, which) - cur
    }

    function hasRoom(): boolean {
        if (phase.kind !== "live" || pointer == null) return false
        let viewport = phase.viewport
        if (axis === "x" || axis === "both") {
            if (axisHasRoom("x", pointer.x, viewport)) return true
        }
        if (axis === "y" || axis === "both") {
            if (axisHasRoom("y", pointer.y, viewport)) return true
        }
        return false
    }

    function axisHasRoom(which: Axis, coord: number, viewport: HTMLElement): boolean {
        let step = requested(which, coord, viewport, 1)
        if (step === 0) return false
        let cur = readScroll(viewport, which)
        if (step < 0) return cur > 0
        return cur < scrollLimit(viewport, which)
    }

    function cancelFrame(): void {
        if (phase.kind !== "live" || phase.frame == null) return
        cancelAnimationFrame(phase.frame)
        phase.frame = null
    }

    function schedule(): void {
        if (phase.kind !== "live" || phase.frame != null) return
        phase.frame = requestAnimationFrame(onFrame)
    }

    function onFrame(ts: number): void {
        if (phase.kind !== "live") return
        phase.frame = null
        let viewport = phase.viewport
        if (pointer == null) return
        if (isActive != null && !isActive()) {
            phase.lastTs = null
            schedule()
            return
        }
        let dtSec = phase.lastTs == null ? 1 / 60 : Math.min(Math.max(0, ts - phase.lastTs), maxDtMs) / 1000
        phase.lastTs = ts
        let magnitude = maxSpeed * dtSec
        let motion = level?.()
        if (motion === "low" || motion === "med") magnitude = magnitude * reducedFactor
        let stepX = 0
        let stepY = 0
        if (axis === "x" || axis === "both") stepX = requested("x", pointer.x, viewport, magnitude)
        if (axis === "y" || axis === "both") stepY = requested("y", pointer.y, viewport, magnitude)
        let appliedX = applyAxis("x", stepX, viewport)
        let appliedY = applyAxis("y", stepY, viewport)
        if (phase.kind !== "live") return
        if (appliedX === 0 && appliedY === 0) {
            // Pointer still in a zone at a boundary: keep polling, so content that loads mid-sweep
            // (older history at the top, a growing scrollHeight) scrolls without a pointer move.
            // A frozen max cannot grow, so the end edge stops there; the start edge (0) can gain room on prepend.
            let canGain = (step: number): boolean => step < 0 || (step > 0 && !freezeMax)
            if (canGain(stepX) || canGain(stepY)) schedule()
            return
        }
        deltaX += appliedX
        deltaY += appliedY
        schedule()
        onScroll?.({ x: appliedX, y: appliedY }, viewport)
    }

    function start(viewport: HTMLElement): void {
        if (phase.kind === "dead") return
        cancelFrame()
        deltaX = 0
        deltaY = 0
        phase = {
            kind: "live",
            viewport,
            frame: null,
            frozenMaxX: Math.max(0, viewport.scrollWidth - viewport.clientWidth),
            frozenMaxY: Math.max(0, viewport.scrollHeight - viewport.clientHeight),
            lastTs: null,
        }
        schedule()
    }

    function update(next: { x: number; y: number }): void {
        if (phase.kind !== "live") return
        pointer = { x: next.x, y: next.y }
        if (phase.frame != null) return
        if (!hasRoom()) return
        // The loop was idle: do not count the idle time as one long frame.
        phase.lastTs = null
        schedule()
    }

    function stop(): void {
        if (phase.kind !== "live") return
        cancelFrame()
        pointer = null
        phase = { kind: "idle" }
    }

    function destroy(): void {
        if (phase.kind === "dead") return
        cancelFrame()
        pointer = null
        phase = { kind: "dead" }
    }

    return {
        start,
        update,
        stop,
        destroy,
        get active(): boolean {
            return phase.kind === "live" && phase.frame != null
        },
        get delta(): { x: number; y: number } {
            return { x: deltaX, y: deltaY }
        },
    }
}
