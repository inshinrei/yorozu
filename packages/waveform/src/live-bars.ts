import type { AnimationLevel } from "@yorozu/animations"
import { barCountFor } from "./bar-count"
import { syncReduced } from "./level-cache"
import { createLevelMeter, type LevelMeter } from "./levels"

export type LiveBarsOptions = {
    el: HTMLElement
    source: () => number
    count?: number | "auto"
    hz?: number
    meter?: LevelMeter
    level?: () => AnimationLevel
}

export type LiveBars = {
    start: () => void
    pause: () => void
    resume: () => void
    snapshot: () => Float32Array
    destroy: () => void
}

const DEFAULT_HZ: number = 30
const MAX_STEPS: number = 4

export function createLiveBars(opts: LiveBarsOptions): LiveBars {
    let el = opts.el
    let hz = opts.hz ?? DEFAULT_HZ
    if (!(hz > 0) || !Number.isFinite(hz)) hz = DEFAULT_HZ
    let stepMs = 1000 / hz
    let meter = opts.meter ?? createLevelMeter()
    let samples: number[] = []
    let nodes: HTMLElement[] = []
    let running = false
    let alive = true
    let raf = 0
    let last = 0
    let acc = 0
    let clocked = false
    let observer: ResizeObserver | null = null
    let auto = opts.count == null || opts.count === "auto"

    el.classList.add("yorozu-waveform", "yorozu-waveform--live")
    el.setAttribute("aria-hidden", "true")

    function countNow(): number {
        if (typeof opts.count === "number" && Number.isFinite(opts.count)) {
            return Math.max(1, Math.floor(opts.count))
        }
        return barCountFor(el)
    }

    function paint(): void {
        while (nodes.length > samples.length) nodes.pop()?.remove()
        for (let i = 0; i < samples.length; i++) {
            let node = nodes[i]
            if (!node) {
                node = document.createElement("i")
                nodes.push(node)
                el.append(node)
            }
            node.style.setProperty("--h", String(samples[i] ?? 0))
        }
    }

    function trim(): void {
        let count = countNow()
        while (samples.length > count) samples.shift()
    }

    function pushSample(nowMs: number): void {
        samples.push(meter.push(opts.source(), nowMs))
        trim()
        paint()
        syncReduced(el, opts.level, () => alive)
    }

    function tick(now: number): void {
        if (!running) return
        if (clocked) {
            let dt = now - last
            if (dt > 0) acc += dt
            let steps = 0
            while (acc >= stepMs && steps < MAX_STEPS) {
                acc -= stepMs
                steps += 1
                pushSample(now - acc)
            }
            if (steps === MAX_STEPS) acc = 0
        }
        clocked = true
        last = now
        raf = requestAnimationFrame(tick)
    }

    function start(): void {
        if (!alive || running) return
        running = true
        clocked = false
        last = 0
        acc = 0
        syncReduced(el, opts.level, () => alive)
        raf = requestAnimationFrame(tick)
    }

    function pause(): void {
        running = false
        clocked = false
        last = 0
        acc = 0
        if (raf) cancelAnimationFrame(raf)
        raf = 0
    }

    if (auto && typeof ResizeObserver === "function") {
        observer = new ResizeObserver(() => {
            if (!alive) return
            trim()
            paint()
        })
        observer.observe(el)
    }

    return {
        start,
        pause,
        resume(): void {
            start()
        },
        snapshot(): Float32Array {
            return Float32Array.from(samples)
        },
        destroy(): void {
            alive = false
            pause()
            observer?.disconnect()
            observer = null
            for (let node of nodes) node.remove()
            nodes = []
            el.classList.remove("yorozu-waveform", "yorozu-waveform--live")
            el.removeAttribute("aria-hidden")
            el.removeAttribute("data-reduced")
        },
    }
}
