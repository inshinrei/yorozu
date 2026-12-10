import { MOTION_EASE } from "../core/motion-timing"

export type SpringParams = { response: number; dampingFraction: number } | { duration: number; bounce: number }

export type SpringEasing = {
    easing: string
    durationMs: number
}

const DEFAULT_SAMPLES: number = 40
const SETTLE_EPS: number = 0.001
const SETTLE_STEP_S: number = 0.01
const SETTLE_MAX_S: number = 3

const cache: Map<string, SpringEasing> = new Map()

function resolveSpring(params: SpringParams): { response: number; zeta: number } {
    if ("dampingFraction" in params) {
        return { response: params.response, zeta: params.dampingFraction }
    }
    return { response: params.duration, zeta: 1 - params.bounce }
}

function displacement(omega0: number, zeta: number, t: number): number {
    if (zeta < 1) {
        let wd = omega0 * Math.sqrt(1 - zeta * zeta)
        return 1 - Math.exp(-zeta * omega0 * t) * (Math.cos(wd * t) + ((zeta * omega0) / wd) * Math.sin(wd * t))
    }
    if (zeta > 1) {
        let wh = omega0 * Math.sqrt(zeta * zeta - 1)
        return 1 - Math.exp(-zeta * omega0 * t) * (Math.cosh(wh * t) + ((zeta * omega0) / wh) * Math.sinh(wh * t))
    }
    return 1 - Math.exp(-omega0 * t) * (1 + omega0 * t)
}

function settleTimeS(omega0: number, zeta: number): number {
    let t = 0
    while (t < SETTLE_MAX_S) {
        if (
            Math.abs(1 - displacement(omega0, zeta, t)) < SETTLE_EPS &&
            Math.abs(1 - displacement(omega0, zeta, t + SETTLE_STEP_S)) < SETTLE_EPS
        ) {
            return t
        }
        t += SETTLE_STEP_S
    }
    return SETTLE_MAX_S
}

function linearEasing(omega0: number, zeta: number, windowS: number, samples: number): string {
    let pts: string[] = []
    for (let i = 0; i < samples; i++) {
        pts.push(String(+displacement(omega0, zeta, (windowS * i) / samples).toFixed(4)))
    }
    pts.push("1")
    return `linear(${pts.join(", ")})`
}

type LinearPoint = {
    value: number
    stop: string
    text: string
}

function readLinearPoints(easing: string): LinearPoint[] | null {
    if (!easing.startsWith("linear(") || !easing.endsWith(")")) return null
    let body = easing.slice("linear(".length, -1)
    if (body.trim().length === 0) return null
    let points: LinearPoint[] = []
    for (let part of body.split(",")) {
        let text = part.trim()
        if (text.length === 0) return null
        let bits = text.split(/\s+/)
        let value = Number(bits[0])
        if (!Number.isFinite(value)) return null
        points.push({ value, stop: bits.slice(1).join(" "), text })
    }
    return points
}

function formatLinearPoint(value: string, stop: string): string {
    if (stop.length === 0) return value
    return `${value} ${stop}`
}

export function clampLinearOvershoot(easing: string): string {
    let points = readLinearPoints(easing)
    if (!points) return easing
    let hit = false
    let out: string[] = []
    for (let point of points) {
        if (!hit && point.value < 1) {
            out.push(point.text)
            continue
        }
        hit = true
        out.push(formatLinearPoint("1", point.stop))
    }
    return `linear(${out.join(", ")})`
}

export function normalizeLinearEnd(easing: string): string {
    let points = readLinearPoints(easing)
    if (!points || points.length < 2) return easing
    let end = points[points.length - 2].value
    if (!Number.isFinite(end) || end <= 0) return easing
    let out: string[] = []
    for (let [i, point] of points.entries()) {
        let value = i === points.length - 1 ? "1" : String(+Math.min(1, point.value / end).toFixed(4))
        out.push(formatLinearPoint(value, point.stop))
    }
    return `linear(${out.join(", ")})`
}

function supportsLinear(): boolean {
    if (typeof CSS === "undefined" || typeof CSS.supports !== "function") return true
    return CSS.supports("animation-timing-function", "linear(0, 1)")
}

export function springEasing(
    params: SpringParams,
    options?: { samples?: number; fallback?: string; durationMs?: number },
): SpringEasing {
    let { response, zeta } = resolveSpring(params)
    let samples = options?.samples ?? DEFAULT_SAMPLES
    let truncatedMs = options?.durationMs
    let key = `${response}\0${zeta}\0${samples}\0${truncatedMs ?? ""}`
    let cached = cache.get(key)
    if (!cached) {
        let omega0 = (2 * Math.PI) / response
        let durationMs = truncatedMs ?? Math.round(settleTimeS(omega0, zeta) * 1000)
        cached = {
            easing: linearEasing(omega0, zeta, durationMs / 1000, samples),
            durationMs,
        }
        cache.set(key, cached)
    }
    if (!supportsLinear()) {
        return { easing: options?.fallback ?? MOTION_EASE, durationMs: cached.durationMs }
    }
    return cached
}

export const SPRING_SMOOTH: SpringEasing = springEasing({ duration: 0.5, bounce: 0 })
export const SPRING_SNAPPY: SpringEasing = springEasing({ duration: 0.5, bounce: 0.15 })
export const SPRING_BOUNCY: SpringEasing = springEasing({ duration: 0.5, bounce: 0.3 })
