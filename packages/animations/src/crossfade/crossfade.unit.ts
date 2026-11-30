// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { setLevelSource } from "../core/level"
import { MOTION_EASE, MOTION_SPRING_EASE } from "../core/motion-timing"
import { animateFrom } from "../property-track/track"
import { createCrossfade, type Crossfade } from "./crossfade"

type AnimCall = {
    el: HTMLElement
    frames: Keyframe[]
    opts: KeyframeAnimationOptions
    cancel: ReturnType<typeof vi.fn>
}

type Box = { pad: number; border: number; sizing: "content-box" | "border-box" }

let calls: AnimCall[]
let widths: WeakMap<HTMLElement, number>
let boxes: WeakMap<HTMLElement, Box>
let computed: WeakMap<HTMLElement, { opacity?: string; width?: string }>
let hold: boolean
let widthLive: WeakSet<HTMLElement>
let shrinkWhileMeasuring: string[]
let originalAnimate: typeof HTMLElement.prototype.animate

function outerOf(el: HTMLElement): number | null {
    let content = widths.get(el)
    if (content == null) return null
    let box = boxes.get(el)
    if (!box) return content
    return content + box.pad + box.border
}

function cellUsed(cell: HTMLElement): number | null {
    let inner: number | null = null
    for (let child of cell.children) {
        let el = child as HTMLElement
        if (el.style.position === "absolute") continue
        inner = outerOf(el)
        break
    }
    if (inner == null) return null
    let box = boxes.get(cell)
    if (!box || box.sizing === "content-box") return inner
    return inner + box.pad + box.border
}

function setBox(el: HTMLElement, box: Box): void {
    boxes.set(el, box)
    el.style.boxSizing = box.sizing
}

function setWidth(el: HTMLElement, width: number): void {
    widths.set(el, width)
    Object.defineProperty(el, "offsetWidth", {
        configurable: true,
        get: () => widths.get(el) ?? 0,
    })
    el.getBoundingClientRect = () => ({ width: widths.get(el) ?? 0 }) as DOMRect
}

function setComputed(el: HTMLElement, values: { opacity?: string; width?: string }): void {
    computed.set(el, { ...computed.get(el), ...values })
}

function callsFor(el: HTMLElement, prop: string): AnimCall[] {
    return calls.filter((call) => call.el === el && prop in (call.frames[0] ?? {}))
}

function mount(extra?: {
    level?: () => "low" | "med" | "high"
    width?: boolean
    widthDelayMs?: number | ((from: "chats" | "archive", to: "chats" | "archive") => number)
    active?: "chats" | "archive"
}): {
    cell: HTMLElement
    chats: HTMLElement
    archive: HTMLElement
    titles: Crossfade<{ chats: HTMLElement; archive: HTMLElement }>
} {
    let cell = document.createElement("div")
    let chats = document.createElement("span")
    let archive = document.createElement("span")
    chats.textContent = "Chats"
    archive.textContent = "Archive"
    cell.append(chats, archive)
    document.body.append(cell)
    setWidth(cell, 48)
    setWidth(chats, 48)
    setWidth(archive, 72)
    let titles = createCrossfade({
        cell,
        items: { chats, archive },
        active: extra?.active ?? "chats",
        level: extra?.level,
        width: extra?.width,
        widthDelayMs: extra?.widthDelayMs,
    })
    return { cell, chats, archive, titles }
}

describe("createCrossfade", () => {
    beforeEach(() => {
        calls = []
        widths = new WeakMap()
        boxes = new WeakMap()
        computed = new WeakMap()
        hold = false
        widthLive = new WeakSet()
        shrinkWhileMeasuring = []
        originalAnimate = HTMLElement.prototype.animate
        HTMLElement.prototype.animate = function (
            this: HTMLElement,
            frames: Keyframe[] | PropertyIndexedKeyframes | null,
            opts?: number | KeyframeAnimationOptions,
        ): Animation {
            let list = Array.isArray(frames) ? frames : []
            let hasWidth = list.some((frame) => frame != null && "width" in frame)
            if (hasWidth) widthLive.add(this)
            let cancel = vi.fn(() => {
                widthLive.delete(this)
            })
            let commitStyles = vi.fn(() => {
                widthLive.delete(this)
            })
            calls.push({ el: this, frames: list, opts: typeof opts === "number" ? { duration: opts } : (opts ?? {}), cancel })
            let finished = hold ? new Promise<void>(() => undefined) : Promise.resolve()
            return { finished, cancel, commitStyles } as unknown as Animation
        }
        vi.spyOn(window, "getComputedStyle").mockImplementation((node: Element) => {
            let el = node as HTMLElement
            let over = computed.get(el)
            let opacity = over?.opacity ?? (el.style.opacity === "" ? "1" : el.style.opacity)
            if (widthLive.has(el) && over?.width) return { opacity, width: over.width } as CSSStyleDeclaration
            let width = ""
            if (el.style.width === "max-content" || (el.style.width === "" && boxes.has(el))) {
                let used = cellUsed(el)
                if (used != null) {
                    width = `${used}px`
                    shrinkWhileMeasuring.push(el.style.flexShrink)
                }
            }
            if (width === "") width = over?.width ?? ""
            return { opacity, width } as CSSStyleDeclaration
        })
    })

    afterEach(() => {
        setLevelSource(null)
        HTMLElement.prototype.animate = originalAnimate
        document.body.replaceChildren()
        vi.restoreAllMocks()
    })

    it("paints the active item with no transition", () => {
        let { cell, chats, archive } = mount()
        expect(calls).toHaveLength(0)
        expect(chats.style.opacity).toBe("1")
        expect(chats.getAttribute("aria-hidden")).toBeNull()
        expect(chats.inert).toBe(false)
        expect(archive.style.opacity).toBe("0")
        expect(archive.getAttribute("aria-hidden")).toBe("true")
        expect(archive.inert).toBe(true)
        expect(archive.style.position).toBe("absolute")
        expect(chats.style.position).toBe("")
        expect(cell.style.display).toBe("inline-grid")
        expect(cell.style.width).toBe("")
        expect(chats.style.getPropertyValue("grid-area")).toBe("1 / 1")
        expect(archive.style.getPropertyValue("grid-area")).toBe("1 / 1")
    })

    it("deep link paints the requested key with no transition", () => {
        let cell = document.createElement("div")
        let chats = document.createElement("span")
        let archive = document.createElement("span")
        cell.append(chats, archive)
        document.body.append(cell)
        setWidth(cell, 72)
        setWidth(chats, 48)
        setWidth(archive, 72)
        createCrossfade({ cell, items: { chats, archive }, active: "archive" })
        expect(calls).toHaveLength(0)
        expect(archive.style.opacity).toBe("1")
        expect(archive.inert).toBe(false)
        expect(chats.getAttribute("aria-hidden")).toBe("true")
        expect(chats.inert).toBe(true)
    })

    it("show(current) is a no-op", async () => {
        let { titles } = mount()
        let playback = titles.show("chats")
        expect(calls).toHaveLength(0)
        expect(await playback.done).toBe(true)
    })

    it("high fades out in 100ms, fades in after 40ms, and springs the width", async () => {
        let { cell, chats, archive, titles } = mount()
        let playback = titles.show("archive")
        expect(archive.getAttribute("aria-hidden")).toBeNull()
        expect(archive.inert).toBe(false)
        expect(chats.getAttribute("aria-hidden")).toBe("true")
        expect(chats.inert).toBe(true)

        let out = callsFor(chats, "opacity")
        let incoming = callsFor(archive, "opacity")
        let width = callsFor(cell, "width")
        expect(out).toHaveLength(1)
        expect(out[0]!.frames).toEqual([{ opacity: "1" }, { opacity: "0" }])
        expect(out[0]!.opts).toMatchObject({ duration: 100, delay: 0, easing: MOTION_EASE })
        expect(incoming).toHaveLength(1)
        expect(incoming[0]!.frames).toEqual([{ opacity: "0" }, { opacity: "1" }])
        expect(incoming[0]!.opts).toMatchObject({ duration: 180, delay: 40, easing: MOTION_EASE })
        expect(width).toHaveLength(1)
        expect(width[0]!.frames).toEqual([{ width: "48px" }, { width: "72px" }])
        expect(width[0]!.opts).toMatchObject({ duration: 220, easing: MOTION_SPRING_EASE, delay: 0 })

        expect(await playback.done).toBe(true)
        expect(cell.style.width).toBe("")
        expect(archive.style.position).toBe("")
        expect(chats.style.position).toBe("absolute")
    })

    it("med crossfades opacity in 120ms linear and snaps the width", () => {
        let { cell, chats, archive, titles } = mount({ level: () => "med" })
        cell.style.width = "48px"
        titles.show("archive")
        expect(callsFor(chats, "opacity")[0]!.opts).toMatchObject({ duration: 120, delay: 0, easing: "linear" })
        expect(callsFor(archive, "opacity")[0]!.opts).toMatchObject({ duration: 120, delay: 0, easing: "linear" })
        expect(callsFor(cell, "width")).toHaveLength(0)
        expect(cell.style.width).toBe("")
    })

    it("low swaps without animation", async () => {
        let { cell, chats, archive, titles } = mount({ level: () => "low" })
        let done = titles.show("archive")
        expect(calls).toHaveLength(0)
        expect(archive.style.opacity).toBe("1")
        expect(chats.style.opacity).toBe("0")
        expect(chats.getAttribute("aria-hidden")).toBe("true")
        expect(archive.inert).toBe(false)
        expect(cell.style.width).toBe("")
        expect(await done.done).toBe(true)
    })

    it("high widthDelayMs delays only the width spring", () => {
        let { cell, chats, archive, titles } = mount({ widthDelayMs: 40 })
        titles.show("archive")
        expect(callsFor(chats, "opacity")[0]!.opts).toMatchObject({ duration: 100, delay: 0 })
        expect(callsFor(archive, "opacity")[0]!.opts).toMatchObject({ duration: 180, delay: 40 })
        let width = callsFor(cell, "width")
        expect(width).toHaveLength(1)
        expect(width[0]!.frames).toEqual([{ width: "48px" }, { width: "72px" }])
        expect(width[0]!.opts).toMatchObject({ duration: 220, easing: MOTION_SPRING_EASE, delay: 40 })
    })

    it("widthDelayMs function uses a different delay per direction", () => {
        let seen: ["chats" | "archive", "chats" | "archive"][] = []
        let { cell, titles } = mount({
            widthDelayMs: (from, to) => {
                seen.push([from, to])
                return from === "archive" && to === "chats" ? 40 : 0
            },
        })
        titles.show("archive")
        expect(seen).toEqual([["chats", "archive"]])
        expect(callsFor(cell, "width")[0]!.opts.delay).toBe(0)
        setComputed(cell, { width: "72px" })
        titles.show("chats")
        expect(seen).toEqual([
            ["chats", "archive"],
            ["archive", "chats"],
        ])
        let width = callsFor(cell, "width")
        expect(width).toHaveLength(2)
        expect(width[1]!.frames).toEqual([{ width: "72px" }, { width: "48px" }])
        expect(width[1]!.opts.delay).toBe(40)
    })

    it("med ignores widthDelayMs and snaps the width", () => {
        let { cell, chats, archive, titles } = mount({ level: () => "med", widthDelayMs: 40 })
        cell.style.width = "48px"
        titles.show("archive")
        expect(callsFor(cell, "width")).toHaveLength(0)
        expect(cell.style.width).toBe("")
        expect(callsFor(chats, "opacity")[0]!.opts).toMatchObject({ duration: 120, delay: 0, easing: "linear" })
        expect(callsFor(archive, "opacity")[0]!.opts).toMatchObject({ duration: 120, delay: 0, easing: "linear" })
    })

    it("low ignores widthDelayMs and swaps instantly", async () => {
        let { cell, chats, archive, titles } = mount({ level: () => "low", widthDelayMs: 40 })
        cell.style.width = "48px"
        let done = titles.show("archive")
        expect(calls).toHaveLength(0)
        expect(archive.style.opacity).toBe("1")
        expect(chats.style.opacity).toBe("0")
        expect(cell.style.width).toBe("")
        expect(await done.done).toBe(true)
    })

    it("omitted level follows setLevelSource on each show", () => {
        let { cell, chats, archive, titles } = mount()
        setLevelSource(() => "low")
        titles.show("archive")
        expect(calls).toHaveLength(0)
        expect(archive.style.opacity).toBe("1")

        setLevelSource(() => "med")
        calls.length = 0
        titles.show("chats")
        expect(callsFor(archive, "opacity")[0]!.opts).toMatchObject({ duration: 120, easing: "linear" })
        expect(callsFor(cell, "width")).toHaveLength(0)
    })

    it("interrupt mid-tween starts from the current width instead of snapping", async () => {
        hold = true
        let { cell, chats, titles } = mount()
        let toArchive = titles.show("archive")
        setComputed(cell, { width: "57.89px" })
        setWidth(chats, 46.92)
        let back = titles.show("chats")
        expect(await toArchive.done).toBe(false)
        expect(back).not.toBe(toArchive)
        let width = callsFor(cell, "width")
        expect(width).toHaveLength(2)
        expect(width[1]!.frames).toEqual([{ width: "57.89px" }, { width: "46.92px" }])
    })

    it("flex-shrink is 0 only while the target is measured", () => {
        let { cell, titles } = mount()
        cell.style.flexShrink = "1"
        titles.show("archive")
        expect(shrinkWhileMeasuring).toContain("0")
        expect(cell.style.flexShrink).toBe("1")
    })

    it("show during a transition continues from the current opacity and width", async () => {
        hold = true
        let { cell, chats, archive, titles } = mount()
        let toArchive = titles.show("archive")
        setComputed(chats, { opacity: "0.4" })
        setComputed(archive, { opacity: "0.55" })
        setWidth(cell, 52)
        let back = titles.show("chats")
        expect(await toArchive.done).toBe(false)

        let chatsFade = callsFor(chats, "opacity").at(-1)!
        let archiveFade = callsFor(archive, "opacity").at(-1)!
        let width = callsFor(cell, "width").at(-1)!
        expect(chatsFade.frames).toEqual([{ opacity: "0.4" }, { opacity: "1" }])
        expect(chatsFade.opts.delay).toBe(0)
        expect(archiveFade.frames).toEqual([{ opacity: "0.55" }, { opacity: "0" }])
        expect(width.frames).toEqual([{ width: "52px" }, { width: "48px" }])
        expect(back).not.toBe(toArchive)
    })

    it("show during widthDelayMs starts from the cell's border width, not the inline target", () => {
        hold = true
        let { cell, titles } = mount({ widthDelayMs: 40 })
        titles.show("archive")
        expect(cell.style.width).toBe("72px")
        titles.show("chats")
        let width = callsFor(cell, "width")
        expect(width).toHaveLength(1)
        expect(width[0]!.frames).toEqual([{ width: "48px" }, { width: "72px" }])
        expect(width[0]!.opts.delay).toBe(40)
        expect(cell.style.width).toBe("")
    })

    it("show(current) while that show is running returns the same playback", () => {
        hold = true
        let { titles } = mount()
        let first = titles.show("archive")
        let count = calls.length
        let again = titles.show("archive")
        expect(again).toBe(first)
        expect(calls).toHaveLength(count)
    })

    it("targets the cell width with the incoming item in flow", () => {
        let { cell, archive, titles } = mount()
        setWidth(archive, 90)
        setComputed(archive, { width: "10px" })
        archive.getBoundingClientRect = () => ({ width: 10 }) as DOMRect
        titles.show("archive")
        expect(callsFor(cell, "width")[0]!.frames).toEqual([{ width: "48px" }, { width: "90px" }])
        expect(cell.style.width).not.toBe("max-content")
    })

    it("border-box cell keeps its padding and border in the tween", () => {
        let { cell, chats, archive, titles } = mount()
        setWidth(chats, 40)
        setWidth(archive, 48)
        setBox(cell, { pad: 8, border: 4, sizing: "border-box" })
        titles.show("archive")
        expect(callsFor(cell, "width")[0]!.frames).toEqual([{ width: "52px" }, { width: "60px" }])
    })

    it("content-box item padding is part of the cell width", () => {
        let { cell, chats, archive, titles } = mount()
        setWidth(chats, 40)
        setWidth(archive, 64)
        setBox(cell, { pad: 0, border: 0, sizing: "content-box" })
        setBox(chats, { pad: 8, border: 0, sizing: "content-box" })
        setBox(archive, { pad: 8, border: 0, sizing: "content-box" })
        titles.show("archive")
        expect(callsFor(cell, "width")[0]!.frames).toEqual([{ width: "48px" }, { width: "72px" }])
    })

    it("border-box cell and padded items use the cell's own used width", () => {
        let { cell, chats, archive, titles } = mount()
        setWidth(chats, 40)
        setWidth(archive, 52)
        setBox(cell, { pad: 8, border: 4, sizing: "border-box" })
        setBox(chats, { pad: 8, border: 0, sizing: "border-box" })
        setBox(archive, { pad: 8, border: 0, sizing: "border-box" })
        titles.show("archive")
        expect(callsFor(cell, "width")[0]!.frames).toEqual([{ width: "60px" }, { width: "72px" }])
    })

    it("measures the cell used width, not a border box shrunk by an ancestor scale", () => {
        let { cell, archive, titles } = mount()
        setWidth(archive, 57)
        setComputed(cell, { width: "44px" })
        cell.getBoundingClientRect = () => ({ width: cell.style.width === "max-content" ? 28.6 : 21.8 }) as DOMRect
        titles.show("archive")
        expect(callsFor(cell, "width")[0]!.frames).toEqual([{ width: "44px" }, { width: "57px" }])
    })

    it("falls back to the border box when computed width is auto", () => {
        let { cell, archive, titles } = mount()
        setComputed(cell, { width: "auto" })
        setComputed(archive, { width: "auto" })
        setWidth(cell, 56.98)
        setWidth(archive, 72.28)
        titles.show("archive")
        expect(callsFor(cell, "width")[0]!.frames).toEqual([{ width: "56.98px" }, { width: "72.28px" }])
    })

    it("springs between fractional border widths, not rounded offsetWidth", () => {
        let { cell, archive, titles } = mount()
        setWidth(cell, 56.98)
        setWidth(archive, 72.28)
        Object.defineProperty(cell, "offsetWidth", { configurable: true, get: () => 57 })
        Object.defineProperty(archive, "offsetWidth", { configurable: true, get: () => 72 })
        titles.show("archive")
        expect(callsFor(cell, "width")[0]!.frames).toEqual([{ width: "56.98px" }, { width: "72.28px" }])
    })

    it("width false keeps the opacity crossfade and skips the width tween", () => {
        let { cell, archive, titles } = mount({ width: false })
        titles.show("archive")
        expect(callsFor(cell, "width")).toHaveLength(0)
        expect(callsFor(archive, "opacity")).toHaveLength(1)
        expect(cell.style.width).toBe("")
    })

    it("a host translate on the cell survives show and destroy", async () => {
        hold = true
        let { cell, titles } = mount()
        let host = animateFrom(cell, "translate", "10px", { durationMs: 400, from: "0px" })
        let translate = callsFor(cell, "translate")
        expect(translate).toHaveLength(1)
        titles.show("archive")
        titles.destroy()
        expect(translate[0]!.cancel).not.toHaveBeenCalled()
        let settled = false
        void host.done.then(() => {
            settled = true
        })
        await Promise.resolve()
        expect(settled).toBe(false)
        expect(callsFor(cell, "width").length).toBeGreaterThan(0)
    })

    it("destroy cancels, clears styles and attributes, and leaves the active item visible", async () => {
        hold = true
        let { cell, chats, archive, titles } = mount()
        let playback = titles.show("archive")
        titles.destroy()
        expect(await playback.done).toBe(false)
        expect(calls.some((call) => call.cancel.mock.calls.length > 0)).toBe(true)
        expect(cell.style.display).toBe("")
        expect(cell.style.width).toBe("")
        expect(cell.style.overflow).toBe("")
        expect(chats.style.opacity).toBe("")
        expect(archive.style.opacity).toBe("")
        expect(chats.getAttribute("aria-hidden")).toBeNull()
        expect(archive.getAttribute("aria-hidden")).toBeNull()
        expect(chats.inert).toBe(false)
        expect(archive.inert).toBe(false)
        expect(chats.style.getPropertyValue("grid-area")).toBe("")
        expect(archive.style.position).toBe("")
        expect(() => titles.destroy()).not.toThrow()
        expect(await titles.show("chats").done).toBe(false)
    })
})
