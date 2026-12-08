// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { SCROLL_AREA_IDLE_MS } from "./geometry"
import { createScrollArea, type ScrollArea } from "./session"

function box(width: number, height: number, top: number = 0, left: number = 0): DOMRect {
    return {
        x: left,
        y: top,
        top,
        left,
        right: left + width,
        bottom: top + height,
        width,
        height,
        toJSON() {},
    }
}

function pointer(type: string, clientY: number, extra: { button?: number } = {}): Event {
    let e = new MouseEvent(type, {
        clientX: 290,
        clientY,
        bubbles: true,
        cancelable: true,
        button: extra.button ?? 0,
    })
    Object.defineProperty(e, "pointerId", { value: 1 })
    return e
}

let scroller: HTMLElement
let inner: HTMLElement
let sa: ScrollArea

function mockOverflow(el: HTMLElement, clientHeight: number, scrollHeight: number): void {
    el.getBoundingClientRect = (): DOMRect => box(300, clientHeight)
    Object.defineProperty(el, "clientHeight", { configurable: true, get: () => clientHeight })
    Object.defineProperty(el, "scrollHeight", { configurable: true, get: () => scrollHeight })
}

function mount(opts: { mode?: "native" | "overlay"; reducedMotion?: () => boolean } = {}): ScrollArea {
    scroller = document.createElement("div")
    inner = document.createElement("div")
    scroller.append(inner)
    document.body.append(scroller)
    mockOverflow(scroller, 200, 1000)
    scroller.scrollTop = 0
    scroller.scrollBy = ((opts: ScrollToOptions): void => {
        scroller.scrollTop += opts.top ?? 0
    }) as HTMLElement["scrollBy"]
    sa = createScrollArea({
        scroller,
        mode: opts.mode ?? "overlay",
        reducedMotion: opts.reducedMotion,
    })
    sa.rail.setPointerCapture = (): void => {}
    let thumb = sa.rail.firstElementChild as HTMLElement
    thumb.setPointerCapture = (): void => {}
    thumb.releasePointerCapture = (): void => {}
    return sa
}

function primeRail(): void {
    sa.show()
    sa.rail.getBoundingClientRect = (): DOMRect => box(12, 196, 2, 286)
}

beforeEach(() => {
    vi.useFakeTimers()
})

afterEach(() => {
    sa?.destroy()
    scroller?.remove()
    vi.useRealTimers()
    document.querySelectorAll("[data-yorozu-scroll-rail]").forEach((n) => n.remove())
})

describe("createScrollArea", () => {
    it("mounts an overlay rail on document.body", () => {
        mount()
        expect(sa.rail.parentElement).toBe(document.body)
        expect(sa.rail.getAttribute("data-yorozu-scroll-rail")).toBe("")
        expect(sa.rail.getAttribute("aria-hidden")).toBe("true")
        expect(sa.rail.querySelector("[data-yorozu-scroll-thumb]")?.getAttribute("aria-hidden")).toBe("true")
        expect(scroller.getAttribute("data-yorozu-scroll-area")).toBe("")
        expect(scroller.getAttribute("data-yorozu-scroll-mode")).toBe("overlay")
        expect(getComputedStyle(sa.rail).position || sa.rail.style.position).toBe("fixed")
    })

    it("hides the rail in native mode and does not stamp overlay on the scroller", () => {
        mount({ mode: "native" })
        expect(scroller.getAttribute("data-yorozu-scroll-mode")).toBe("native")
        expect(sa.rail.hasAttribute("data-off")).toBe(true)
        expect(sa.mode()).toBe("native")
    })

    it("destroy removes the rail and the scroller attrs", () => {
        mount()
        sa.destroy()
        expect(document.querySelector("[data-yorozu-scroll-rail]")).toBeNull()
        expect(scroller.hasAttribute("data-yorozu-scroll-area")).toBe(false)
        expect(scroller.hasAttribute("data-yorozu-scroll-mode")).toBe(false)
    })

    it("creates a fresh session after destroy", () => {
        mount()
        sa.destroy()
        let again = createScrollArea({ scroller, mode: "overlay" })
        expect(document.querySelectorAll("[data-yorozu-scroll-rail]")).toHaveLength(1)
        expect(again.rail).not.toBe(sa.rail)
        again.destroy()
    })

    it("maps thumb drag 1:1 onto the thumb", () => {
        mount()
        let thumb = sa.rail.querySelector("[data-yorozu-scroll-thumb]") as HTMLElement
        thumb.dispatchEvent(pointer("pointerdown", 20))
        thumb.dispatchEvent(pointer("pointermove", 40))
        sa.update()
        expect(Number.parseFloat(/translateY\((.+)px\)/.exec(thumb.style.transform)?.[1] ?? "NaN")).toBeCloseTo(20)
    })

    it("pages toward a track click", () => {
        mount()
        primeRail()
        let calls: ScrollToOptions[] = []
        scroller.scrollBy = ((opts: ScrollToOptions): void => {
            calls.push(opts)
            scroller.scrollTop += opts.top ?? 0
        }) as HTMLElement["scrollBy"]
        document.dispatchEvent(pointer("pointerdown", 80))
        expect(calls).toEqual([{ top: 180, behavior: "smooth" }])
        expect(scroller.scrollTop).toBe(180)
    })

    it("pages with auto behavior when reducedMotion is true", () => {
        mount({ reducedMotion: () => true })
        primeRail()
        let calls: ScrollToOptions[] = []
        scroller.scrollBy = ((opts: ScrollToOptions): void => {
            calls.push(opts)
        }) as HTMLElement["scrollBy"]
        document.dispatchEvent(pointer("pointerdown", 80))
        expect(calls[0]?.behavior).toBe("auto")
    })

    it("does not page when the thumb is the target", () => {
        mount()
        primeRail()
        let calls: ScrollToOptions[] = []
        scroller.scrollBy = ((opts: ScrollToOptions): void => {
            calls.push(opts)
        }) as HTMLElement["scrollBy"]
        sa.rail.querySelector("[data-yorozu-scroll-thumb]")!.dispatchEvent(pointer("pointerdown", 80))
        expect(calls).toEqual([])
    })

    it("hides after the idle timeout unless the pointer is over the scroller", () => {
        mount()
        sa.show()
        expect(sa.rail.hasAttribute("data-show")).toBe(true)
        vi.advanceTimersByTime(SCROLL_AREA_IDLE_MS - 1)
        expect(sa.rail.hasAttribute("data-show")).toBe(true)
        vi.advanceTimersByTime(1)
        expect(sa.rail.hasAttribute("data-show")).toBe(false)
        scroller.dispatchEvent(new Event("pointerenter"))
        expect(sa.rail.hasAttribute("data-show")).toBe(true)
        vi.advanceTimersByTime(SCROLL_AREA_IDLE_MS + 50)
        expect(sa.rail.hasAttribute("data-show")).toBe(true)
    })

    it("hides when the scroller is inert and destroys when it leaves the tree", () => {
        mount()
        sa.show()
        expect(sa.rail.hasAttribute("data-off")).toBe(false)
        scroller.setAttribute("inert", "")
        sa.update()
        expect(sa.rail.hasAttribute("data-off")).toBe(true)
        expect(sa.rail.isConnected).toBe(true)
        scroller.removeAttribute("inert")
        sa.update()
        expect(sa.rail.hasAttribute("data-off")).toBe(false)
        scroller.remove()
        sa.update()
        expect(sa.rail.isConnected).toBe(false)
    })

    it("destroys when a connected scroller is removed without an explicit update", async () => {
        vi.useRealTimers()
        mount()
        scroller.remove()
        await Promise.resolve()
        await new Promise((r) => setTimeout(r, 0))
        expect(sa.rail.isConnected).toBe(false)
        expect(document.querySelector("[data-yorozu-scroll-rail]")).toBeNull()
    })

    it("does not auto-destroy a never-connected scroller", () => {
        let el = document.createElement("div")
        let probe = createScrollArea({ scroller: el, mode: "overlay" })
        expect(el.isConnected).toBe(false)
        expect(probe.rail.isConnected).toBe(true)
        probe.update()
        expect(probe.rail.isConnected).toBe(true)
        probe.destroy()
        expect(probe.rail.isConnected).toBe(false)
    })

    it("measures the scroller once on a scroller scroll event", () => {
        mount()
        let n = 0
        scroller.getBoundingClientRect = (): DOMRect => {
            n += 1
            return box(300, 200)
        }
        n = 0
        scroller.dispatchEvent(new Event("scroll"))
        expect(n).toBe(1)
    })

    it("re-places the rail when the window or document scrolls", () => {
        mount()
        let n = 0
        scroller.getBoundingClientRect = (): DOMRect => {
            n += 1
            return box(300, 200)
        }
        n = 0
        document.dispatchEvent(new Event("scroll"))
        expect(n).toBeGreaterThanOrEqual(1)
        n = 0
        window.dispatchEvent(new Event("scroll"))
        expect(n).toBeGreaterThanOrEqual(1)
    })

    it("setMode restamps the scroller and hides the overlay rail", () => {
        mount()
        sa.setMode("native")
        expect(sa.mode()).toBe("native")
        expect(scroller.getAttribute("data-yorozu-scroll-mode")).toBe("native")
        expect(sa.rail.hasAttribute("data-off")).toBe(true)
        sa.setMode("overlay")
        expect(scroller.getAttribute("data-yorozu-scroll-mode")).toBe("overlay")
        expect(sa.rail.hasAttribute("data-off")).toBe(false)
    })

    it("adds wheel deltaY to scrollTop and cancels the default scroll", () => {
        mount()
        let e = new WheelEvent("wheel", { deltaY: 40, bubbles: true, cancelable: true })
        sa.rail.dispatchEvent(e)
        expect(scroller.scrollTop).toBe(40)
        expect(e.defaultPrevented).toBe(true)
    })

    it("scales line and page wheel deltas and ignores ctrl-wheel zoom", () => {
        mount()
        sa.rail.dispatchEvent(new WheelEvent("wheel", { deltaY: 3, deltaMode: 1, bubbles: true, cancelable: true }))
        expect(scroller.scrollTop).toBe(48)
        sa.rail.dispatchEvent(new WheelEvent("wheel", { deltaY: 1, deltaMode: 2, bubbles: true, cancelable: true }))
        expect(scroller.scrollTop).toBe(248)
        let zoom = new WheelEvent("wheel", { deltaY: 100, ctrlKey: true, bubbles: true, cancelable: true })
        sa.rail.dispatchEvent(zoom)
        expect(scroller.scrollTop).toBe(248)
        expect(zoom.defaultPrevented).toBe(false)
    })

    it("reads prefers-reduced-motion when reducedMotion is omitted", () => {
        let original = window.matchMedia
        window.matchMedia = ((q: string): MediaQueryList =>
            ({ matches: q.includes("reduce"), media: q }) as MediaQueryList) as typeof window.matchMedia
        try {
            mount()
            let calls: ScrollToOptions[] = []
            scroller.scrollBy = ((opts: ScrollToOptions): void => {
                calls.push(opts)
            }) as HTMLElement["scrollBy"]
            primeRail()
            document.dispatchEvent(pointer("pointerdown", 80))
            expect(calls[0]?.behavior).toBe("auto")
        } finally {
            window.matchMedia = original
        }
    })

    it("an explicit reducedMotion wins over the media query", () => {
        let original = window.matchMedia
        window.matchMedia = ((q: string): MediaQueryList =>
            ({ matches: true, media: q }) as MediaQueryList) as typeof window.matchMedia
        try {
            mount({ reducedMotion: () => false })
            let calls: ScrollToOptions[] = []
            scroller.scrollBy = ((opts: ScrollToOptions): void => {
                calls.push(opts)
            }) as HTMLElement["scrollBy"]
            primeRail()
            document.dispatchEvent(pointer("pointerdown", 80))
            expect(calls[0]?.behavior).toBe("smooth")
        } finally {
            window.matchMedia = original
        }
    })

    it("re-measures when children are added to or removed from the scroller", async () => {
        vi.useRealTimers()
        mount()
        let thumb = sa.rail.firstElementChild as HTMLElement
        let before = thumb.style.height
        mockOverflow(scroller, 200, 4000)
        scroller.append(document.createElement("div"))
        await Promise.resolve()
        await new Promise((r) => setTimeout(r, 0))
        expect(thumb.style.height).not.toBe(before)
    })

    it("sets data-theme on the rail only for an explicit theme", () => {
        let probe = createScrollArea({ scroller: document.createElement("div"), mode: "native", theme: "dark" })
        expect(probe.rail.getAttribute("data-theme")).toBe("dark")
        probe.destroy()
        let auto = createScrollArea({ scroller: document.createElement("div"), mode: "native", theme: "auto" })
        expect(auto.rail.hasAttribute("data-theme")).toBe(false)
        auto.destroy()
    })

    it("setMode after destroy does nothing", () => {
        mount()
        sa.destroy()
        sa.setMode("overlay")
        expect(scroller.hasAttribute("data-yorozu-scroll-area")).toBe(false)
        expect(scroller.hasAttribute("data-yorozu-scroll-mode")).toBe(false)
    })

    it("keeps scrollTop still when overflow grows mid-drag", () => {
        mount()
        let thumb = sa.rail.querySelector("[data-yorozu-scroll-thumb]") as HTMLElement
        thumb.dispatchEvent(pointer("pointerdown", 20))
        thumb.dispatchEvent(pointer("pointermove", 40))
        let top = scroller.scrollTop
        expect(top).toBeGreaterThan(0)
        mockOverflow(scroller, 200, 4000)
        sa.update()
        expect(scroller.scrollTop).toBe(top)
    })

    it("does not re-measure when a sibling scroller scrolls", () => {
        mount()
        let other = document.createElement("div")
        other.append(document.createElement("div"))
        document.body.append(other)
        mockOverflow(other, 200, 1000)
        let sb = createScrollArea({ scroller: other, mode: "overlay" })
        let n = 0
        scroller.getBoundingClientRect = (): DOMRect => {
            n += 1
            return box(300, 200)
        }
        n = 0
        other.dispatchEvent(new Event("scroll"))
        expect(n).toBe(0)
        sb.destroy()
        other.remove()
    })

    function withHits(hits: Element[], run: () => void): void {
        sa.show()
        sa.rail.getBoundingClientRect = (): DOMRect => box(12, 196, 2, 286)
        let orig = document.elementsFromPoint
        document.elementsFromPoint = (): Element[] => hits
        try {
            run()
        } finally {
            document.elementsFromPoint = orig
        }
    }

    it("sets data-pass when a menu sits under the shown rail at the pointer", () => {
        mount()
        let menu = document.createElement("div")
        menu.setAttribute("data-yorozu-menu", "")
        document.body.append(menu)
        try {
            withHits([sa.rail, menu], () => {
                document.dispatchEvent(new MouseEvent("pointermove", { clientX: 290, clientY: 50, bubbles: true }))
                expect(sa.rail.hasAttribute("data-pass")).toBe(true)
            })
            withHits([sa.rail, scroller], () => {
                document.dispatchEvent(new MouseEvent("pointermove", { clientX: 290, clientY: 50, bubbles: true }))
                expect(sa.rail.hasAttribute("data-pass")).toBe(false)
            })
        } finally {
            menu.remove()
        }
    })

    it("heats the rail on pointerover over the empty track", () => {
        mount()
        sa.show()
        sa.rail.getBoundingClientRect = (): DOMRect => box(12, 196, 2, 286)
        let orig = document.elementsFromPoint
        document.elementsFromPoint = (): Element[] => [scroller]
        try {
            document.dispatchEvent(new MouseEvent("pointerover", { clientX: 290, clientY: 80, bubbles: true }))
            expect(sa.rail.hasAttribute("data-hot")).toBe(true)
        } finally {
            document.elementsFromPoint = orig
        }
    })

    it("sets data-pass on pointerover so a tap can yield before pointerdown", () => {
        mount()
        let menu = document.createElement("div")
        menu.setAttribute("data-yorozu-menu", "")
        document.body.append(menu)
        try {
            withHits([sa.rail, menu], () => {
                document.dispatchEvent(new MouseEvent("pointerover", { clientX: 290, clientY: 50, bubbles: true }))
                expect(sa.rail.hasAttribute("data-pass")).toBe(true)
            })
        } finally {
            menu.remove()
        }
    })

    it("does not page when a tap hits a menu under the rail without a prior move", () => {
        mount()
        let menu = document.createElement("div")
        menu.setAttribute("data-yorozu-menu", "")
        document.body.append(menu)
        let calls: ScrollToOptions[] = []
        scroller.scrollBy = ((opts: ScrollToOptions): void => {
            calls.push(opts)
        }) as HTMLElement["scrollBy"]
        try {
            withHits([sa.rail, menu], () => {
                document.dispatchEvent(pointer("pointerdown", 50))
                expect(calls).toEqual([])
            })
        } finally {
            menu.remove()
        }
    })

    it("sets data-pass for role=menu, role=dialog, and a host overlay outside the scroller", () => {
        mount()
        let menu = document.createElement("div")
        menu.setAttribute("role", "menu")
        let dialog = document.createElement("div")
        dialog.setAttribute("role", "dialog")
        let overlay = document.createElement("div")
        document.body.append(menu, dialog, overlay)
        try {
            withHits([sa.rail, menu], () => {
                document.dispatchEvent(new MouseEvent("pointermove", { clientX: 290, clientY: 50, bubbles: true }))
                expect(sa.rail.hasAttribute("data-pass")).toBe(true)
            })
            withHits([sa.rail, dialog], () => {
                document.dispatchEvent(new MouseEvent("pointermove", { clientX: 290, clientY: 50, bubbles: true }))
                expect(sa.rail.hasAttribute("data-pass")).toBe(true)
            })
            withHits([sa.rail, overlay], () => {
                document.dispatchEvent(new MouseEvent("pointermove", { clientX: 290, clientY: 50, bubbles: true }))
                expect(sa.rail.hasAttribute("data-pass")).toBe(true)
            })
        } finally {
            menu.remove()
            dialog.remove()
            overlay.remove()
        }
    })
})
