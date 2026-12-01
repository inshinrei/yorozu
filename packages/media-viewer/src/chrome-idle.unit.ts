import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { createChromeIdle } from "./chrome-idle"

describe("createChromeIdle", () => {
    beforeEach(() => {
        vi.useFakeTimers()
    })
    afterEach(() => {
        vi.useRealTimers()
    })

    it("hides after the delay without input and shows again on pointer input", () => {
        let onChange = vi.fn()
        let idle = createChromeIdle({ delayMs: 2600, onChange })
        idle.poke("pointer")
        vi.advanceTimersByTime(2599)
        expect(idle.hidden()).toBe(false)
        vi.advanceTimersByTime(1)
        expect(idle.hidden()).toBe(true)
        idle.poke("pointer")
        expect(idle.hidden()).toBe(false)
        expect(onChange.mock.calls).toEqual([[true], [false]])
    })

    it("keyboard input pins the chrome until the next pointer input", () => {
        let idle = createChromeIdle({ delayMs: 1000, onChange: () => {} })
        idle.poke("key")
        vi.advanceTimersByTime(5000)
        expect(idle.hidden()).toBe(false)
        idle.poke("pointer")
        vi.advanceTimersByTime(1000)
        expect(idle.hidden()).toBe(true)
    })

    it("host pins block hiding until released", () => {
        let idle = createChromeIdle({ delayMs: 1000, onChange: () => {} })
        idle.poke("pointer")
        idle.pin("caption")
        vi.advanceTimersByTime(3000)
        expect(idle.hidden()).toBe(false)
        idle.unpin("caption")
        vi.advanceTimersByTime(1000)
        expect(idle.hidden()).toBe(true)
    })

    it("tap toggles; showing by tap restarts the timer", () => {
        let idle = createChromeIdle({ delayMs: 1000, onChange: () => {} })
        idle.toggle()
        expect(idle.hidden()).toBe(true)
        idle.toggle()
        expect(idle.hidden()).toBe(false)
        vi.advanceTimersByTime(1000)
        expect(idle.hidden()).toBe(true)
    })

    it("delay 0 disables auto-hide and destroy stops callbacks", () => {
        let onChange = vi.fn()
        let off = createChromeIdle({ delayMs: 0, onChange })
        off.poke("pointer")
        vi.advanceTimersByTime(10_000)
        expect(off.hidden()).toBe(false)
        let idle = createChromeIdle({ delayMs: 1000, onChange })
        idle.poke("pointer")
        idle.destroy()
        vi.advanceTimersByTime(1000)
        expect(onChange).not.toHaveBeenCalled()
    })
})
