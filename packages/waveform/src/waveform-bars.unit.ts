// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest"
import { createWaveformBars } from "./waveform-bars"

let observed: ResizeObserverCallback | null = null

function heights(el: HTMLElement): string[] {
    let rest = el.querySelector(".yorozu-waveform__rest")
    if (!rest) return []
    return [...rest.querySelectorAll("i")].map((node) => (node as HTMLElement).style.getPropertyValue("--h"))
}

describe("createWaveformBars", () => {
    afterEach(() => {
        vi.unstubAllGlobals()
        observed = null
        document.body.replaceChildren()
    })

    function stubObserver(): void {
        observed = null
        vi.stubGlobal(
            "ResizeObserver",
            class {
                constructor(cb: ResizeObserverCallback) {
                    observed = cb
                }
                observe(): void {}
                unobserve(): void {}
                disconnect(): void {}
            },
        )
    }

    it("is a slider and writes the played progress", () => {
        stubObserver()
        let el = document.createElement("div")
        let bars = createWaveformBars({
            el,
            bars: [0.2, 0.8],
            durationMs: 60_000,
            level: () => "high",
        })
        expect(el.getAttribute("role")).toBe("slider")
        bars.setPosition(0.25)
        expect(el.style.getPropertyValue("--yorozu-waveform-p")).toBe("0.25")
        bars.destroy()
    })

    it("steps ArrowRight by about 5000ms", () => {
        stubObserver()
        let el = document.createElement("div")
        let seen: number[] = []
        let bars = createWaveformBars({
            el,
            bars: [0.2, 0.8],
            durationMs: 60_000,
            position: 0.2,
            onSeek: (p) => seen.push(p),
            level: () => "high",
        })
        el.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" }))
        expect(seen).toHaveLength(1)
        expect(seen[0]).toBeCloseTo(0.2 + 5000 / 60_000, 5)
        bars.destroy()
    })

    it("sets data-reduced when level is low", () => {
        stubObserver()
        let el = document.createElement("div")
        let bars = createWaveformBars({
            el,
            bars: [0.5],
            durationMs: 1000,
            level: () => "low",
        })
        bars.setPosition(0.4)
        expect(el.hasAttribute("data-reduced")).toBe(true)
        bars.destroy()
    })

    it("ignores keys when duration is not positive", () => {
        stubObserver()
        let el = document.createElement("div")
        let seen: number[] = []
        let bars = createWaveformBars({
            el,
            bars: [0.5],
            durationMs: 0,
            onSeek: (p) => seen.push(p),
            level: () => "high",
        })
        el.dispatchEvent(new KeyboardEvent("keydown", { key: "End" }))
        expect(seen).toEqual([])
        expect(el.style.getPropertyValue("--yorozu-waveform-p")).toBe("0")
        bars.destroy()
    })

    it("refits a resize from the stored source", () => {
        stubObserver()
        let el = document.createElement("div")
        let width = 8
        Object.defineProperty(el, "clientWidth", { configurable: true, get: () => width })
        let bars = createWaveformBars({
            el,
            bars: [1, 0, 0, 0],
            durationMs: 1000,
            level: () => "high",
        })
        expect(heights(el)).toEqual(["1", "0"])
        width = 18
        observed?.([], {} as ResizeObserver)
        expect(heights(el)).toEqual(["1", "0", "0", "0"])
        bars.setBars([0, 0, 0, 0])
        expect(heights(el)).toEqual(["0", "0", "0", "0"])
        bars.destroy()
    })

    it("does not assume high before defaultLevel loads", async () => {
        stubObserver()
        window.matchMedia = ((query: string) => ({
            matches: false,
            media: query,
            onchange: null,
            addEventListener: () => undefined,
            removeEventListener: () => undefined,
            addListener: () => undefined,
            removeListener: () => undefined,
            dispatchEvent: () => false,
        })) as typeof window.matchMedia
        let el = document.createElement("div")
        let bars = createWaveformBars({
            el,
            bars: [0.2],
            durationMs: 1000,
        })
        expect(el.hasAttribute("data-reduced")).toBe(true)
        await vi.waitFor(() => {
            expect(el.hasAttribute("data-reduced")).toBe(false)
        })
        bars.destroy()
    })
})
