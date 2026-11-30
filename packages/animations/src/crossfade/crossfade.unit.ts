// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { setLevelSource } from "../core/level"
import { MOTION_EASE, MOTION_SPRING_EASE } from "../core/motion-timing"
import { createCrossfade, type Crossfade } from "./crossfade"

type AnimCall = {
    el: HTMLElement
    frames: Keyframe[]
    opts: KeyframeAnimationOptions
    cancel: ReturnType<typeof vi.fn>
}

let calls: AnimCall[]
let widths: WeakMap<HTMLElement, number>
let computed: WeakMap<HTMLElement, { opacity?: string; width?: string }>
let hold: boolean
let originalAnimate: typeof HTMLElement.prototype.animate

function setWidth(el: HTMLElement, width: number): void {
    widths.set(el, width)
    Object.defineProperty(el, "offsetWidth", {
        configurable: true,
        get: () => widths.get(el) ?? 0,
    })
}

function setComputed(el: HTMLElement, values: { opacity?: string; width?: string }): void {
    computed.set(el, { ...computed.get(el), ...values })
}

function callsFor(el: HTMLElement, prop: string): AnimCall[] {
    return calls.filter((call) => call.el === el && prop in (call.frames[0] ?? {}))
}

function mount(extra?: { level?: () => "low" | "med" | "high"; width?: boolean; active?: "chats" | "archive" }): {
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
    })
    return { cell, chats, archive, titles }
}

describe("createCrossfade", () => {
    beforeEach(() => {
        calls = []
        widths = new WeakMap()
        computed = new WeakMap()
        hold = false
        originalAnimate = HTMLElement.prototype.animate
        HTMLElement.prototype.animate = function (
            this: HTMLElement,
            frames: Keyframe[],
            opts?: KeyframeAnimationOptions,
        ): Animation {
            let cancel = vi.fn()
            calls.push({ el: this, frames, opts: opts ?? {}, cancel })
            let finished = hold ? new Promise<void>(() => undefined) : Promise.resolve()
            return { finished, cancel, commitStyles: vi.fn() } as unknown as Animation
        }
        vi.spyOn(window, "getComputedStyle").mockImplementation((node: Element) => {
            let el = node as HTMLElement
            let over = computed.get(el)
            let opacity = over?.opacity ?? (el.style.opacity === "" ? "1" : el.style.opacity)
            let width = over?.width ?? (el.style.width === "" ? `${el.offsetWidth}px` : el.style.width)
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
        expect(width[0]!.opts).toMatchObject({ duration: 220, easing: MOTION_SPRING_EASE })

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

    it("show during a transition continues from the current opacity and width", async () => {
        hold = true
        let { cell, chats, archive, titles } = mount()
        let toArchive = titles.show("archive")
        setComputed(chats, { opacity: "0.4" })
        setComputed(archive, { opacity: "0.55" })
        setComputed(cell, { width: "52px" })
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

    it("show(current) while that show is running returns the same playback", () => {
        hold = true
        let { titles } = mount()
        let first = titles.show("archive")
        let count = calls.length
        let again = titles.show("archive")
        expect(again).toBe(first)
        expect(calls).toHaveLength(count)
    })

    it("tweens the cell to the incoming item's max-content width", () => {
        let { cell, archive, titles } = mount()
        Object.defineProperty(archive, "offsetWidth", {
            configurable: true,
            get: () => (archive.style.width === "max-content" ? 90 : 10),
        })
        titles.show("archive")
        expect(callsFor(cell, "width")[0]!.frames).toEqual([{ width: "48px" }, { width: "90px" }])
    })

    it("width false keeps the opacity crossfade and skips the width tween", () => {
        let { cell, archive, titles } = mount({ width: false })
        titles.show("archive")
        expect(callsFor(cell, "width")).toHaveLength(0)
        expect(callsFor(archive, "opacity")).toHaveLength(1)
        expect(cell.style.width).toBe("")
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
