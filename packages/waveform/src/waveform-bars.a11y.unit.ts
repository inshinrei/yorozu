// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest"
import { createWaveformBars } from "./waveform-bars"

function key(el: HTMLElement, k: string, init: KeyboardEventInit = {}): KeyboardEvent {
    let event = new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true, ...init })
    el.dispatchEvent(event)
    return event
}

describe("createWaveformBars screen reader and keyboard contract", () => {
    afterEach(() => {
        document.body.replaceChildren()
    })

    it("writes aria-valuetext as m:ss of m:ss and follows every move", () => {
        let el = document.createElement("div")
        let bars = createWaveformBars({ el, bars: [0.5, 1], durationMs: 14_000, level: () => "high" })
        expect(el.getAttribute("aria-valuetext")).toBe("0:00 of 0:14")
        key(el, "ArrowRight")
        expect(el.getAttribute("aria-valuenow")).toBe("5000")
        expect(el.getAttribute("aria-valuetext")).toBe("0:05 of 0:14")
        key(el, "End")
        expect(el.getAttribute("aria-valuetext")).toBe("0:14 of 0:14")
        bars.destroy()
        expect(el.hasAttribute("aria-valuetext")).toBe(false)
    })

    it("lets the host format the value text", () => {
        let el = document.createElement("div")
        createWaveformBars({
            el,
            bars: [1],
            durationMs: 10_000,
            valueText: (ms, total) => `${ms / 1000} из ${total / 1000}`,
            level: () => "high",
        })
        expect(el.getAttribute("aria-valuetext")).toBe("0 из 10")
    })

    it("leaves modified arrows to the browser", () => {
        let el = document.createElement("div")
        createWaveformBars({ el, bars: [1], durationMs: 20_000, level: () => "high" })
        let event = key(el, "ArrowRight", { ctrlKey: true })
        expect(event.defaultPrevented).toBe(false)
        expect(el.getAttribute("aria-valuenow")).toBe("0")
    })

    it("steps forward with ArrowLeft in an RTL box", () => {
        let el = document.createElement("div")
        el.style.direction = "rtl"
        document.body.append(el)
        createWaveformBars({ el, bars: [1], durationMs: 20_000, level: () => "high" })
        key(el, "ArrowLeft")
        expect(el.getAttribute("aria-valuenow")).toBe("5000")
        key(el, "ArrowRight")
        expect(el.getAttribute("aria-valuenow")).toBe("0")
    })

    it("does not touch the element after destroy", () => {
        let el = document.createElement("div")
        let bars = createWaveformBars({ el, bars: [1], durationMs: 20_000, level: () => "high" })
        bars.destroy()
        let attrs = el.getAttributeNames()
        bars.setPosition(0.5)
        bars.setBars([1, 1])
        expect(el.getAttributeNames()).toEqual(attrs)
        expect(el.style.getPropertyValue("--yorozu-waveform-p")).toBe("")
    })
})
