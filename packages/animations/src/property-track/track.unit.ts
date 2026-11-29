// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { createFakeAnimate } from "../_test/fake-animate"
import { MOTION_EASE } from "../core/motion-timing"
import { animateFrom, createPropertyTrack } from "./track"

let computed: Record<string, string>
let animate = createFakeAnimate()
let el: HTMLElement
let originalAnimate: typeof HTMLElement.prototype.animate

describe("animateFrom / createPropertyTrack", () => {
    beforeEach(() => {
        computed = { opacity: "", width: "", transform: "" }
        animate = createFakeAnimate()
        originalAnimate = HTMLElement.prototype.animate
        HTMLElement.prototype.animate = animate as unknown as typeof HTMLElement.prototype.animate
        vi.spyOn(globalThis, "getComputedStyle").mockImplementation(() => computed as unknown as CSSStyleDeclaration)
        el = document.createElement("div")
        document.body.append(el)
    })

    afterEach(() => {
        el.remove()
        HTMLElement.prototype.animate = originalAnimate
        vi.restoreAllMocks()
        vi.unstubAllGlobals()
    })

    it("animateFrom writes the rest value then plays from computed to to", () => {
        computed.opacity = "0.3"
        animateFrom(el, "opacity", "1", { durationMs: 200 })
        expect(el.style.opacity).toBe("1")
        expect(animate.mock.calls[0]![0]).toEqual([{ opacity: "0.3" }, { opacity: "1" }])
        let opts = animate.mock.calls[0]![1]!
        expect(opts.fill).toBe("backwards")
        expect(opts.easing).toBe(MOTION_EASE)
    })

    it("duration 0 writes rest and does not animate", async () => {
        expect(await animateFrom(el, "opacity", "1", { durationMs: 0 }).done).toBe(true)
        expect(animate).not.toHaveBeenCalled()
        expect(el.style.opacity).toBe("1")
    })

    it("retarget reads computed before cancel and starts from that value", () => {
        let track = createPropertyTrack(el)
        track.to("width", "200px", { durationMs: 300 })
        computed.width = "90px"
        track.to("width", "40px", { durationMs: 240 })
        expect(animate.mock.calls.at(-1)![0]).toEqual([{ width: "90px" }, { width: "40px" }])
    })

    it("options.from overrides computed", () => {
        computed.width = "90px"
        animateFrom(el, "width", "200px", { durationMs: 200, from: "40px" })
        expect(animate.mock.calls[0]![0]).toEqual([{ width: "40px" }, { width: "200px" }])
    })

    it("detached element with empty computed writes to and skips animate", async () => {
        let detached = document.createElement("div")
        computed.opacity = ""
        expect(await animateFrom(detached, "opacity", "1", { durationMs: 200 }).done).toBe(true)
        expect(animate).not.toHaveBeenCalled()
        expect(detached.style.opacity).toBe("1")
    })

    it("cancel calls commitStyles on the running animation when present", () => {
        let commitStyles = vi.fn()
        let cancel = vi.fn()
        animate = createFakeAnimate(() => ({
            finished: new Promise<void>(() => undefined),
            cancel,
            commitStyles,
        }))
        HTMLElement.prototype.animate = animate as unknown as typeof HTMLElement.prototype.animate
        computed.opacity = "0.3"
        let track = createPropertyTrack(el)
        track.to("opacity", "1", { durationMs: 200 })
        track.cancel("opacity")
        expect(commitStyles).toHaveBeenCalled()
        expect(cancel).toHaveBeenCalled()
        expect(commitStyles.mock.invocationCallOrder[0]!).toBeLessThan(cancel.mock.invocationCallOrder[0]!)
    })
})
