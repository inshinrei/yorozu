// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest"
import { createEdgeAutoScroll } from "./index"

function makeScroller(init?: {
    top?: number
    left?: number
    width?: number
    height?: number
    scrollTop?: number
    scrollLeft?: number
    scrollWidth?: number
    scrollHeight?: number
}) {
    let top = init?.top ?? 0
    let left = init?.left ?? 0
    let width = init?.width ?? 300
    let height = init?.height ?? 400
    let scrollTop = init?.scrollTop ?? 0
    let scrollLeft = init?.scrollLeft ?? 0
    let scrollWidth = init?.scrollWidth ?? 4000
    let scrollHeight = init?.scrollHeight ?? 4000
    let el = document.createElement("div")
    vi.spyOn(el, "getBoundingClientRect").mockReturnValue(new DOMRect(left, top, width, height))
    Object.defineProperty(el, "clientWidth", { configurable: true, get: () => width })
    Object.defineProperty(el, "clientHeight", { configurable: true, get: () => height })
    Object.defineProperty(el, "scrollWidth", { configurable: true, get: () => scrollWidth })
    Object.defineProperty(el, "scrollHeight", { configurable: true, get: () => scrollHeight })
    Object.defineProperty(el, "scrollLeft", {
        configurable: true,
        get: () => scrollLeft,
        set: (value: number) => {
            scrollLeft = value
        },
    })
    Object.defineProperty(el, "scrollTop", {
        configurable: true,
        get: () => scrollTop,
        set: (value: number) => {
            scrollTop = value
        },
    })
    return {
        el,
        get scrollTop() {
            return scrollTop
        },
        get scrollLeft() {
            return scrollLeft
        },
        setScrollHeight(next: number) {
            scrollHeight = next
        },
    }
}

type Raf = {
    flush: (dtMs: number, count?: number) => void
    pending: () => number
    restore: () => void
}

function mockRaf(): Raf {
    let queued: Array<{ id: number; cb: FrameRequestCallback }> = []
    let nextId = 1
    let now = 0
    let prevRaf = globalThis.requestAnimationFrame
    let prevCancel = globalThis.cancelAnimationFrame
    globalThis.requestAnimationFrame = (cb: FrameRequestCallback): number => {
        let id = nextId
        nextId += 1
        queued.push({ id, cb })
        return id
    }
    globalThis.cancelAnimationFrame = (id: number): void => {
        queued = queued.filter((item) => item.id !== id)
    }
    return {
        flush(dtMs: number, count = 1) {
            for (let i = 0; i < count; i++) {
                let item = queued.shift()
                if (!item) return
                now += dtMs
                item.cb(now)
            }
        },
        pending: () => queued.length,
        restore() {
            globalThis.requestAnimationFrame = prevRaf
            globalThis.cancelAnimationFrame = prevCancel
        },
    }
}

let restoreRaf: (() => void) | null = null

afterEach(() => {
    restoreRaf?.()
    restoreRaf = null
    vi.restoreAllMocks()
})

function useRaf(): Raf {
    let raf = mockRaf()
    restoreRaf = raf.restore
    return raf
}

describe("createEdgeAutoScroll", () => {
    it("treats a top inset as part of the visible start edge", () => {
        let raf = useRaf()
        let scroller = makeScroller({ scrollTop: 100, height: 400 })
        let scroll = createEdgeAutoScroll({
            zone: 56,
            insets: () => ({ top: 110 }),
        })
        scroll.start(scroller.el)
        scroll.update({ x: 0, y: 120 })
        raf.flush(16, 1)
        let closeness = (56 - 10) / 56
        let step = (840 / 60) * closeness * closeness
        expect(scroller.scrollTop).toBeCloseTo(100 - step, 5)
        expect(scroller.scrollTop).toBeLessThan(100)
        expect(scroller.scrollTop).toBeGreaterThan(100 - 840 / 60)
        scroll.destroy()
    })

    it("uses full speed past the start edge for clamp and none for stop", () => {
        let raf = useRaf()
        let clamped = makeScroller({ scrollTop: 100, height: 400 })
        let clampScroll = createEdgeAutoScroll()
        clampScroll.start(clamped.el)
        clampScroll.update({ x: 0, y: -20 })
        raf.flush(16, 1)
        expect(clamped.scrollTop).toBeCloseTo(100 - 840 / 60, 5)
        clampScroll.destroy()

        let stopped = makeScroller({ scrollTop: 100, height: 400 })
        let stopScroll = createEdgeAutoScroll({ overshoot: "stop" })
        stopScroll.start(stopped.el)
        stopScroll.update({ x: 0, y: -20 })
        raf.flush(16, 1)
        expect(stopped.scrollTop).toBe(100)
        expect(stopScroll.delta).toEqual({ x: 0, y: 0 })
        stopScroll.destroy()
    })

    it("moves the same distance within 1px at 60fps and at 120fps", () => {
        let raf = useRaf()
        let run = (steps: number, dtMs: number) => {
            let scroller = makeScroller({ scrollTop: 200, scrollLeft: 50, height: 400 })
            let scroll = createEdgeAutoScroll()
            scroll.start(scroller.el)
            scroll.update({ x: 150, y: 40 })
            raf.flush(dtMs, steps)
            let top = scroller.scrollTop
            let left = scroller.scrollLeft
            let moved = scroll.delta.y
            scroll.destroy()
            return { top, left, moved }
        }
        let at60 = run(60, 1000 / 60)
        let at120 = run(120, 1000 / 120)
        expect(Math.abs(at60.top - at120.top)).toBeLessThanOrEqual(1)
        expect(at60.top).toBeCloseTo(200 - 480 / 7, 4)
        expect(at120.top).toBeCloseTo(200 - 484 / 7, 4)
        expect(at60.moved).toBeCloseTo(at60.top - 200, 4)
        expect(at60.left).toBe(50)
        expect(at120.left).toBe(50)
    })

    it("uses a 60fps step on the first frame and caps a later frame at maxDtMs", () => {
        let raf = useRaf()
        let scroller = makeScroller({ scrollTop: 200, height: 400 })
        let scroll = createEdgeAutoScroll()
        scroll.start(scroller.el)
        scroll.update({ x: 150, y: 40 })
        raf.flush(1000, 1)
        expect(scroller.scrollTop).toBeCloseTo(200 - 8 / 7, 5)
        raf.flush(1000, 1)
        expect(scroller.scrollTop).toBeCloseTo(200 - 8 / 7 - (840 * 4) / 49 / 20, 4)
        scroll.destroy()
    })

    it("keeps the captured max unless freezeMax is false", () => {
        let raf = useRaf()
        let held = makeScroller({ height: 100, scrollTop: 80, scrollHeight: 200 })
        let heldScroll = createEdgeAutoScroll()
        heldScroll.start(held.el)
        heldScroll.update({ x: 10, y: 1000 })
        raf.flush(1000 / 60, 1)
        held.setScrollHeight(5000)
        raf.flush(1000 / 60, 8)
        expect(held.scrollTop).toBe(100)
        expect(heldScroll.active).toBe(false)
        heldScroll.destroy()

        let live = makeScroller({ height: 100, scrollTop: 80, scrollHeight: 200 })
        let liveScroll = createEdgeAutoScroll({ freezeMax: false })
        liveScroll.start(live.el)
        liveScroll.update({ x: 10, y: 1000 })
        raf.flush(1000 / 60, 1)
        live.setScrollHeight(5000)
        raf.flush(1000 / 60, 8)
        expect(live.scrollTop).toBeGreaterThan(100)
        liveScroll.destroy()
    })

    it("polls at scroll 0, stops at a frozen max, then runs again when an update has room", () => {
        let raf = useRaf()
        let seen: Array<{ x: number; y: number }> = []
        let scroller = makeScroller({ scrollTop: 0, height: 200, scrollHeight: 2000 })
        let scroll = createEdgeAutoScroll({
            onScroll: (delta) => {
                seen.push(delta)
            },
        })
        scroll.start(scroller.el)
        scroll.update({ x: 20, y: -30 })
        expect(scroll.active).toBe(true)
        raf.flush(16, 1)
        expect(scroller.scrollTop).toBe(0)
        expect(scroll.active).toBe(true)
        expect(raf.pending()).toBe(1)
        expect(seen).toEqual([])

        scroll.update({ x: 20, y: 1000 })
        expect(scroll.active).toBe(true)
        raf.flush(16, 1)
        let resumed = 840 * (16 / 1000)
        expect(scroller.scrollTop).toBeCloseTo(resumed, 5)
        expect(seen).toEqual([{ x: 0, y: resumed }])
        scroll.destroy()

        let atMax = makeScroller({ height: 100, scrollTop: 90, scrollHeight: 200 })
        let applied: Array<{ x: number; y: number }> = []
        let maxScroll = createEdgeAutoScroll({
            onScroll: (delta) => {
                applied.push(delta)
            },
        })
        maxScroll.start(atMax.el)
        maxScroll.update({ x: 10, y: 1000 })
        raf.flush(16, 1)
        expect(atMax.scrollTop).toBe(100)
        expect(applied).toEqual([{ x: 0, y: 10 }])
        expect(maxScroll.delta).toEqual({ x: 0, y: 10 })
        expect(maxScroll.active).toBe(true)
        raf.flush(16, 1)
        expect(atMax.scrollTop).toBe(100)
        expect(maxScroll.active).toBe(false)
        expect(applied).toEqual([{ x: 0, y: 10 }])
        expect(raf.pending()).toBe(0)
        maxScroll.destroy()
    })

    it("cancels the frame on stop and ignores calls after destroy", () => {
        let raf = useRaf()
        let scroller = makeScroller({ scrollTop: 40, height: 200 })
        let scroll = createEdgeAutoScroll()
        scroll.start(scroller.el)
        scroll.update({ x: 10, y: 1000 })
        expect(scroll.active).toBe(true)
        expect(raf.pending()).toBe(1)
        scroll.stop()
        expect(scroll.active).toBe(false)
        expect(raf.pending()).toBe(0)
        expect(scroll.delta).toEqual({ x: 0, y: 0 })
        raf.flush(16, 3)
        expect(scroller.scrollTop).toBe(40)
        expect(() => scroll.destroy()).not.toThrow()
        expect(() => scroll.destroy()).not.toThrow()
        scroll.start(scroller.el)
        scroll.update({ x: 10, y: 1000 })
        raf.flush(16, 3)
        expect(scroller.scrollTop).toBe(40)
        expect(scroll.active).toBe(false)
    })

    it("moves farther on the linear ramp than the quadratic ramp at mid-zone", () => {
        let raf = useRaf()
        let run = (ramp: "linear" | "quadratic") => {
            let scroller = makeScroller({ scrollTop: 100, height: 400 })
            let scroll = createEdgeAutoScroll({ ramp })
            scroll.start(scroller.el)
            scroll.update({ x: 150, y: 28 })
            raf.flush(16, 1)
            let top = scroller.scrollTop
            scroll.destroy()
            return top
        }
        let linearTop = run("linear")
        let quadraticTop = run("quadratic")
        expect(100 - linearTop).toBeCloseTo((840 / 60) * 0.5, 5)
        expect(100 - quadraticTop).toBeCloseTo((840 / 60) * 0.25, 5)
        expect(100 - linearTop).toBeGreaterThan(100 - quadraticTop)
    })

    it("writes each axis on its own", () => {
        let raf = useRaf()
        let scroller = makeScroller({
            scrollTop: 100,
            scrollLeft: 100,
            width: 200,
            height: 200,
        })
        let scroll = createEdgeAutoScroll({ axis: "both" })
        scroll.start(scroller.el)
        scroll.update({ x: 1000, y: -20 })
        raf.flush(16, 1)
        expect(scroller.scrollTop).toBeCloseTo(100 - 840 / 60, 5)
        expect(scroller.scrollLeft).toBeCloseTo(100 + 840 / 60, 5)
        scroll.destroy()
    })

    it("scales low and med by reducedFactor and leaves high alone", () => {
        let raf = useRaf()
        let levels: Array<"low" | "med" | "high"> = ["low", "med", "high"]
        for (let motion of levels) {
            let scroller = makeScroller({ scrollTop: 100, height: 400 })
            let scroll = createEdgeAutoScroll({
                reducedFactor: 0.5,
                level: () => motion,
            })
            scroll.start(scroller.el)
            scroll.update({ x: 0, y: -10 })
            raf.flush(16, 1)
            let cut = motion === "high" ? 840 / 60 : (840 / 60) * 0.5
            expect(scroller.scrollTop).toBeCloseTo(100 - cut, 5)
            scroll.destroy()
        }
    })

    it("does not write while isActive is false and keeps the frame", () => {
        let raf = useRaf()
        let open = false
        let scroller = makeScroller({ scrollTop: 100, height: 400 })
        let scroll = createEdgeAutoScroll({
            isActive: () => open,
        })
        scroll.start(scroller.el)
        scroll.update({ x: 0, y: -10 })
        raf.flush(16, 3)
        expect(scroller.scrollTop).toBe(100)
        expect(scroll.active).toBe(true)
        open = true
        raf.flush(16, 1)
        expect(scroller.scrollTop).toBeCloseTo(100 - 840 / 60, 5)
        scroll.destroy()
    })

    it("keeps scrolling up after older history is prepended without a pointer move", () => {
        let raf = useRaf()
        let scroller = makeScroller({ height: 100, scrollTop: 0, scrollHeight: 400 })
        let scroll = createEdgeAutoScroll({ freezeMax: false })
        scroll.start(scroller.el)
        scroll.update({ x: 10, y: -5 })
        raf.flush(1000 / 60, 3)
        expect(scroller.scrollTop).toBe(0)
        scroller.setScrollHeight(2400)
        scroller.el.scrollTop = 2000
        raf.flush(1000 / 60, 1)
        expect(scroller.scrollTop).toBeCloseTo(2000 - 14, 5)
        scroll.destroy()
    })

    it("does not pull scrollTop back to a frozen max the host moved past", () => {
        let raf = useRaf()
        let scroller = makeScroller({ height: 100, scrollTop: 250, scrollHeight: 400 })
        let scroll = createEdgeAutoScroll()
        scroll.start(scroller.el)
        scroll.update({ x: 10, y: -5 })
        raf.flush(1000 / 60, 1)
        scroller.setScrollHeight(2400)
        scroller.el.scrollTop = 2236
        raf.flush(1000 / 60, 1)
        expect(scroller.scrollTop).toBeCloseTo(2236 - 14, 5)
        scroll.update({ x: 10, y: 1000 })
        raf.flush(1000 / 60, 1)
        expect(scroller.scrollTop).toBeCloseTo(2236 - 14, 5)
        scroll.destroy()
    })

    it("uses a 60fps step when the loop restarts after idling", () => {
        let raf = useRaf()
        let scroller = makeScroller({ height: 400, scrollTop: 2000 })
        let scroll = createEdgeAutoScroll()
        scroll.start(scroller.el)
        scroll.update({ x: 10, y: 399 })
        raf.flush(1000 / 60, 2)
        scroll.update({ x: 10, y: 200 })
        raf.flush(1000 / 60, 30)
        let before = scroller.scrollTop
        scroll.update({ x: 10, y: 399 })
        raf.flush(1000 / 60, 1)
        expect(scroller.scrollTop - before).toBeLessThan(15)
        scroll.destroy()
    })
})
