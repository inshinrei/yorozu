// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { createScrollArea, type ScrollArea } from "./session"

function box(width: number, height: number, top: number = 0, left: number = 0): DOMRect {
    return { x: left, y: top, top, left, right: left + width, bottom: top + height, width, height, toJSON() {} }
}

let scroller: HTMLElement
let sa: ScrollArea

function mount(): void {
    scroller = document.createElement("div")
    document.body.append(scroller)
    scroller.getBoundingClientRect = (): DOMRect => box(300, 200)
    Object.defineProperty(scroller, "clientHeight", { configurable: true, get: () => 200 })
    Object.defineProperty(scroller, "scrollHeight", { configurable: true, get: () => 1000 })
    scroller.scrollTop = 0
    scroller.scrollBy = ((o: ScrollToOptions): void => {
        scroller.scrollTop += o.top ?? 0
    }) as HTMLElement["scrollBy"]
    sa = createScrollArea({ scroller, mode: "overlay", reducedMotion: () => true })
    sa.show()
    sa.rail.getBoundingClientRect = (): DOMRect => box(12, 196, 2, 286)
}

function withHits(hits: Element[], run: () => void): void {
    let orig = document.elementsFromPoint
    document.elementsFromPoint = (): Element[] => hits
    try {
        run()
    } finally {
        document.elementsFromPoint = orig
    }
}

const down = (): MouseEvent =>
    new MouseEvent("pointerdown", { clientX: 290, clientY: 150, bubbles: true, cancelable: true, button: 0 })
const move = (): MouseEvent => new MouseEvent("pointermove", { clientX: 290, clientY: 150, bubbles: true })

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
    sa?.destroy()
    scroller?.remove()
    vi.useRealTimers()
})

describe("rail strip over controls inside the scroller", () => {
    it("a focusable scroller itself does not make the whole rail pass", () => {
        mount()
        scroller.setAttribute("tabindex", "0")
        withHits([sa.rail, scroller], () => {
            let e = down()
            document.dispatchEvent(e)
            expect(e.defaultPrevented).toBe(true)
        })
    })

    it("a focusable content wrapper as tall as the scroller does not make the rail pass", () => {
        mount()
        let wrap = document.createElement("div")
        wrap.setAttribute("tabindex", "0")
        wrap.getBoundingClientRect = (): DOMRect => box(300, 1000)
        scroller.append(wrap)
        withHits([sa.rail, wrap, scroller], () => {
            let e = down()
            document.dispatchEvent(e)
            expect(e.defaultPrevented).toBe(true)
        })
    })

    it("a disabled button under the rail still pages", () => {
        mount()
        let btn = document.createElement("button")
        btn.disabled = true
        scroller.append(btn)
        withHits([sa.rail, btn, scroller], () => {
            let e = down()
            document.dispatchEvent(e)
            expect(scroller.scrollTop).toBeGreaterThan(0)
            expect(e.defaultPrevented).toBe(true)
        })
    })

    it("an aria-disabled control under the rail still pages", () => {
        mount()
        let btn = document.createElement("button")
        btn.setAttribute("aria-disabled", "true")
        let row = document.createElement("div")
        row.setAttribute("role", "button")
        row.setAttribute("aria-disabled", "true")
        scroller.append(btn, row)
        withHits([sa.rail, btn, scroller], () => {
            let e = down()
            document.dispatchEvent(e)
            expect(scroller.scrollTop).toBeGreaterThan(0)
            expect(e.defaultPrevented).toBe(true)
        })
        scroller.scrollTop = 0
        withHits([sa.rail, row, scroller], () => {
            let e = down()
            document.dispatchEvent(e)
            expect(scroller.scrollTop).toBeGreaterThan(0)
            expect(e.defaultPrevented).toBe(true)
        })
    })

    it("a press on a button under the shown rail does not page and is not swallowed", () => {
        mount()
        let btn = document.createElement("button")
        scroller.append(btn)
        withHits([sa.rail, btn, scroller], () => {
            let e = down()
            document.dispatchEvent(e)
            expect(scroller.scrollTop).toBe(0)
            expect(e.defaultPrevented).toBe(false)
        })
    })

    it("a row with role=option or tabindex counts as a control; the pointer passes through the rail", () => {
        mount()
        let row = document.createElement("div")
        row.setAttribute("role", "option")
        let label = document.createElement("span")
        row.append(label)
        scroller.append(row)
        withHits([sa.rail, label, row, scroller], () => {
            document.dispatchEvent(move())
            expect(sa.rail.hasAttribute("data-pass")).toBe(true)
        })
    })

    it("the empty track still pages", () => {
        mount()
        withHits([sa.rail, scroller], () => {
            document.dispatchEvent(down())
            expect(scroller.scrollTop).toBeGreaterThan(0)
        })
    })
})
