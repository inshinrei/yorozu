// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { activeSectionIndex, createStickyPill } from "./sticky-pill"

describe("activeSectionIndex", () => {
    it("is -1 above the first section", () => expect(activeSectionIndex([10, 400], 0)).toBe(-1))
    it("picks the last section at or above the line", () => expect(activeSectionIndex([-500, -10, 300], 0)).toBe(1))
    it("counts a section exactly on the line", () => expect(activeSectionIndex([-500, 72], 72)).toBe(1))
})

type Fake = { el: HTMLElement; top: number }
function rect(top: number) {
    return { top, height: 24, left: 0, width: 100, right: 100, bottom: top + 24, x: 0, y: top, toJSON: () => ({}) }
}

describe("createStickyPill", () => {
    let scroller: HTMLElement
    let secs: Fake[]
    let heads: Fake[]
    let animate = vi.fn()
    beforeEach(() => {
        vi.useFakeTimers()
        HTMLElement.prototype.animate = animate as unknown as typeof HTMLElement.prototype.animate
        animate.mockClear()
        scroller = document.createElement("div")
        scroller.getBoundingClientRect = () => rect(0)
        let mk = (top: number): Fake => {
            let f: Fake = { el: document.createElement("div"), top }
            f.el.getBoundingClientRect = () => rect(f.top)
            return f
        }
        secs = [mk(-900), mk(-100)]
        heads = [mk(-900), mk(72)]
        secs[0]!.el.dataset.label = "Yesterday"
        secs[1]!.el.dataset.label = "Today"
    })
    afterEach(() => vi.useRealTimers())
    let opts = (mode: "sticky" | "float", overlay?: HTMLElement) => ({
        scroller,
        sections: () => secs.map((s) => s.el),
        header: (s: HTMLElement) => heads[secs.findIndex((x) => x.el === s)]!.el,
        mode,
        insetTop: 72,
        overlay,
    })

    it("sticky: marks only the active header as stuck", () => {
        let p = createStickyPill(opts("sticky"))
        expect(p.active).toBe(secs[1]!.el)
        expect("stuck" in heads[1]!.el.dataset).toBe(true)
        expect("stuck" in heads[0]!.el.dataset).toBe(false)
        heads[1]!.top = 200
        secs[1]!.top = 186
        p.update()
        expect(p.active).toBe(secs[0]!.el)
        expect("stuck" in heads[1]!.el.dataset).toBe(false)
    })

    it("float does not mark headers as stuck (they are not sticky there)", () => {
        let p = createStickyPill(opts("float", document.createElement("div")))
        expect("stuck" in heads[1]!.el.dataset).toBe(false)
        p.destroy()
    })

    it("destroy clears data-stuck and hides the overlay", () => {
        let overlay = document.createElement("div")
        overlay.dataset.visible = ""
        let p = createStickyPill(opts("sticky", overlay))
        expect("stuck" in heads[1]!.el.dataset).toBe(true)
        p.destroy()
        expect("stuck" in heads[1]!.el.dataset).toBe(false)
        expect("visible" in overlay.dataset).toBe(false)
    })

    it("float: shows while scrolling with the active label, hands off to the inline header, hides when idle", () => {
        let overlay = document.createElement("div")
        heads[1]!.top = -60
        let p = createStickyPill(opts("float", overlay))
        p.update(true)
        expect("visible" in overlay.dataset).toBe(true)
        expect(overlay.textContent).toBe("Today")
        heads[1]!.top = 72
        p.update(true)
        expect("visible" in overlay.dataset).toBe(false)
        heads[1]!.top = -60
        p.update(true)
        vi.advanceTimersByTime(1500)
        expect("visible" in overlay.dataset).toBe(false)
    })

    it("omitted level fades the label when the OS asks for reduced motion", () => {
        window.matchMedia = (query: string) =>
            ({
                matches: query.includes("prefers-reduced-motion"),
                media: query,
                addEventListener() {},
                removeEventListener() {},
            }) as unknown as MediaQueryList
        try {
            let overlay = document.createElement("div")
            heads[1]!.top = -60
            let p = createStickyPill(opts("float", overlay))
            p.update(true)
            secs[1]!.top = 300
            heads[0]!.top = -400
            p.update(true)
            expect(animate.mock.calls.at(-1)![0][0]).toEqual({ opacity: 0 })
            p.destroy()
        } finally {
            Reflect.deleteProperty(window, "matchMedia")
        }
    })

    it("float: rolls the label in full motion and only fades in reduced", () => {
        let overlay = document.createElement("div")
        heads[1]!.top = -60
        let level: "high" | "med" = "high"
        let p = createStickyPill({ ...opts("float", overlay), level: () => level })
        p.update(true)
        secs[1]!.top = 300
        heads[0]!.top = -400
        p.update(true)
        expect(overlay.textContent).toBe("Yesterday")
        expect(animate.mock.calls.at(-1)![0][0].transform).toBe("translateY(60%)")
        level = "med"
        secs[1]!.top = -100
        p.update(true)
        expect(animate.mock.calls.at(-1)![0][0]).toEqual({ opacity: 0 })
    })
})
