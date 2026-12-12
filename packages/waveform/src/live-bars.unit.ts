// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest"
import { createLiveBars } from "./live-bars"

describe("createLiveBars", () => {
    let queued: FrameRequestCallback | null = null

    afterEach(() => {
        vi.unstubAllGlobals()
        queued = null
    })

    function stubFrame(): void {
        queued = null
        vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
            queued = cb
            return 1
        })
        vi.stubGlobal("cancelAnimationFrame", () => undefined)
    }

    it("grows one sample after a tick and pause holds the snapshot", () => {
        stubFrame()
        let el = document.createElement("div")
        let live = createLiveBars({
            el,
            source: () => 1,
            count: 8,
            hz: 30,
            level: () => "high",
        })
        expect(el.classList.contains("yorozu-waveform")).toBe(true)
        expect(el.classList.contains("yorozu-waveform--live")).toBe(true)
        expect(el.getAttribute("aria-hidden")).toBe("true")

        live.start()
        expect(live.snapshot()).toHaveLength(0)
        queued!(0)
        queued!(40)
        let once = live.snapshot()
        expect(once).toHaveLength(1)
        expect(once[0]).toBeGreaterThan(0)

        live.pause()
        queued!(80)
        expect(live.snapshot()).toHaveLength(1)

        live.resume()
        queued!(100)
        queued!(140)
        expect(live.snapshot()).toHaveLength(2)
        expect(live.snapshot()[0]).toBe(once[0])

        live.destroy()
        expect(el.querySelector("i")).toBeNull()
    })
})
