// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { anchorScrollTop, playScrollToAnchor, snapStart } from "./anchor"

const box = { top: 0, height: 800, scrollTop: 1000, clientHeight: 800, scrollHeight: 5000 }

describe("anchorScrollTop", () => {
    it("start puts the target under the start inset", () => {
        expect(anchorScrollTop(box, { top: 300, height: 40 }, "start", 104)).toBe(1196)
    })
    it("end puts the target above the end inset", () => {
        expect(anchorScrollTop(box, { top: 300, height: 40 }, "end", 0, 112)).toBe(652)
    })
    it("center centres in the uncovered band", () => {
        expect(anchorScrollTop(box, { top: 300, height: 40 }, "center", 100, 100)).toBe(920)
    })
    it("clamps to the scroll range", () => {
        expect(anchorScrollTop(box, { top: -2000, height: 40 }, "start")).toBe(0)
        expect(anchorScrollTop(box, { top: 9000, height: 40 }, "start")).toBe(4200)
    })
})

describe("snapStart", () => {
    it("keeps near targets", () => expect(snapStart(1000, 2000, 800)).toBe(1000))
    it("snaps far targets to one viewport short, from below", () => expect(snapStart(9000, 1000, 800)).toBe(1800))
    it("snaps far targets to one viewport short, from above", () => expect(snapStart(0, 9000, 800)).toBe(8200))
})

function scroller(): HTMLElement {
    let el = document.createElement("div")
    Object.defineProperty(el, "clientHeight", { value: 800 })
    Object.defineProperty(el, "scrollHeight", { value: 5000 })
    el.getBoundingClientRect = () => ({
        top: 0,
        height: 800,
        left: 0,
        width: 400,
        right: 400,
        bottom: 800,
        x: 0,
        y: 0,
        toJSON: () => ({}),
    })
    document.body.append(el)
    return el
}
function target(top: () => number): HTMLElement {
    let el = document.createElement("div")
    el.getBoundingClientRect = () => ({
        top: top(),
        height: 40,
        left: 0,
        width: 400,
        right: 400,
        bottom: top() + 40,
        x: 0,
        y: top(),
        toJSON: () => ({}),
    })
    return el
}

describe("playScrollToAnchor", () => {
    beforeEach(() => {
        vi.useFakeTimers()
        vi.stubGlobal(
            "requestAnimationFrame",
            (cb: FrameRequestCallback) => setTimeout(() => cb(performance.now()), 16) as unknown as number,
        )
        vi.stubGlobal("cancelAnimationFrame", (id: number) => clearTimeout(id))
    })
    afterEach(() => {
        vi.useRealTimers()
        vi.unstubAllGlobals()
        document.body.innerHTML = ""
    })

    it("omitted level jumps instantly when the OS asks for reduced motion", async () => {
        window.matchMedia = (query: string) =>
            ({
                matches: query.includes("prefers-reduced-motion"),
                media: query,
                addEventListener() {},
                removeEventListener() {},
            }) as unknown as MediaQueryList
        try {
            let s = scroller()
            s.scrollTop = 0
            let t = target(() => 2000 - s.scrollTop)
            let p = playScrollToAnchor(s, { find: () => t, insetStart: 100 })
            expect(await p.done).toBe(true)
            expect(s.scrollTop).toBe(1900)
            expect(p.phase).toBe("done")
        } finally {
            Reflect.deleteProperty(window, "matchMedia")
        }
    })

    it("reduced (med) jumps instantly to a loaded target", async () => {
        let s = scroller()
        s.scrollTop = 0
        let t = target(() => 2000 - s.scrollTop)
        let p = playScrollToAnchor(s, { find: () => t, level: () => "med", insetStart: 100 })
        expect(await p.done).toBe(true)
        expect(s.scrollTop).toBe(1900)
        expect(p.phase).toBe("done")
    })

    it("full tweens to a loaded target", async () => {
        let s = scroller()
        s.scrollTop = 0
        let t = target(() => 1200 - s.scrollTop)
        let phases: string[] = []
        let p = playScrollToAnchor(s, {
            find: () => t,
            level: () => "high",
            durationMs: 200,
            onPhase: (x) => phases.push(x),
        })
        await vi.advanceTimersByTimeAsync(400)
        expect(await p.done).toBe(true)
        expect(s.scrollTop).toBe(1200)
        expect(phases).toEqual(["scroll", "done"])
    })

    it("loads around a missing target, then places it instantly", async () => {
        let s = scroller()
        s.scrollTop = 0
        let loaded = false
        let t = target(() => 3000 - s.scrollTop)
        let phases: string[] = []
        let p = playScrollToAnchor(s, {
            find: () => (loaded ? t : null),
            load: async () => {
                loaded = true
            },
            insetStart: 104,
            onPhase: (x) => phases.push(x),
        })
        expect(await p.done).toBe(true)
        expect(s.scrollTop).toBe(2896)
        expect(phases).toEqual(["load", "place", "done"])
    })

    it("a failed load ends in error and leaves the scroll alone", async () => {
        let s = scroller()
        s.scrollTop = 500
        let p = playScrollToAnchor(s, { find: () => null, load: () => Promise.reject(new Error("offline")) })
        expect(await p.done).toBe(false)
        expect(p.phase).toBe("error")
        expect(s.scrollTop).toBe(500)
    })

    it("cancel after an error keeps the error phase and does not report again", async () => {
        let s = scroller()
        let phases: string[] = []
        let p = playScrollToAnchor(s, { find: () => null, onPhase: (x) => phases.push(x) })
        expect(await p.done).toBe(false)
        p.cancel()
        expect(p.phase).toBe("error")
        expect(phases).toEqual(["error"])
    })

    it("cancel during load skips placing", async () => {
        let s = scroller()
        s.scrollTop = 500
        let resolve!: () => void
        let t = target(() => 3000)
        let ready = false
        let p = playScrollToAnchor(s, {
            find: () => (ready ? t : null),
            load: () => new Promise<void>((r) => (resolve = r)),
        })
        p.cancel()
        ready = true
        resolve()
        expect(await p.done).toBe(false)
        expect(p.phase).toBe("cancelled")
        expect(s.scrollTop).toBe(500)
    })
})
