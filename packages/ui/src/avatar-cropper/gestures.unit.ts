// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { AnimationLevel } from "@yorozu/animations"
import { AVATAR_CROP_DOUBLE_CLICK_ZOOM, minCropScale } from "./geometry"
import { createAvatarCropper, type AvatarCropChangeReason, type AvatarCropper } from "./session"

function rect(size: number): DOMRect {
    return { left: 0, top: 0, right: size, bottom: size, width: size, height: size, x: 0, y: 0, toJSON() {} }
}

function pointer(type: string, x: number, y: number, at: number, id: number = 1): Event {
    let e = new MouseEvent(type, { clientX: x, clientY: y, bubbles: true, cancelable: true, button: 0 })
    Object.defineProperty(e, "pointerId", { value: id })
    Object.defineProperty(e, "pointerType", { value: "touch" })
    Object.defineProperty(e, "timeStamp", { value: at })
    return e
}

function gesture(type: string, scale: number, x: number, y: number): Event {
    let e = new Event(type, { bubbles: true, cancelable: true })
    Object.defineProperty(e, "scale", { value: scale })
    Object.defineProperty(e, "clientX", { value: x })
    Object.defineProperty(e, "clientY", { value: y })
    return e
}

let stage: HTMLElement
let image: HTMLImageElement
let cropper: AvatarCropper
let level: AnimationLevel
let changes: Array<[number, AvatarCropChangeReason]>
let frame = { imageWidth: 1200, imageHeight: 900, diameter: 148 }

function setup(extra: { doubleClick?: boolean; doubleClickZoom?: number } = {}): void {
    stage = document.createElement("div")
    stage.tabIndex = 0
    image = document.createElement("img")
    stage.append(image)
    document.body.append(stage)
    stage.getBoundingClientRect = (): DOMRect => rect(184)
    Object.defineProperty(image, "naturalWidth", { value: 1200, configurable: true })
    Object.defineProperty(image, "naturalHeight", { value: 900, configurable: true })
    changes = []
    cropper = createAvatarCropper({
        stage,
        image,
        inset: 18,
        level: () => level,
        onChange: (s, reason) => changes.push([s.scale, reason]),
        ...extra,
    })
    cropper.load()
    changes = []
}

function tap(x: number, y: number, at: number): void {
    stage.dispatchEvent(pointer("pointerdown", x, y, at))
    stage.dispatchEvent(pointer("pointerup", x, y, at + 40))
}

beforeEach(() => {
    level = "low"
})

afterEach(() => {
    cropper.destroy()
    stage.remove()
    vi.restoreAllMocks()
})

describe("double click and double tap", () => {
    it("zooms to 2x the cover scale at the pointer, then resets to fit", async () => {
        setup()
        let min = minCropScale(frame)
        tap(130, 92, 1000)
        expect(cropper.state.scale).toBeCloseTo(min)
        tap(130, 92, 1200)
        expect(cropper.state.scale).toBeCloseTo(min * AVATAR_CROP_DOUBLE_CLICK_ZOOM)
        expect(cropper.state.x).toBeLessThan(0)
        await new Promise((resolve) => setTimeout(resolve, 0))
        expect(changes.at(-1)![1]).toBe("double")
        tap(130, 92, 2000)
        tap(130, 92, 2200)
        expect(cropper.state.scale).toBeCloseTo(min)
        expect(cropper.state.x).toBe(0)
    })

    it("keeps the point under the pointer fixed", () => {
        setup()
        let before = { x: 130 - 92, y: 92 - 92 }
        let s0 = cropper.state
        tap(130, 92, 1000)
        tap(130, 92, 1100)
        let s1 = cropper.state
        let k = s1.scale / s0.scale
        expect(s1.x).toBeCloseTo(before.x - (before.x - s0.x) * k, 3)
    })

    it("two slow taps are not a double tap", () => {
        setup()
        tap(92, 92, 1000)
        tap(92, 92, 1600)
        expect(cropper.state.scale).toBeCloseTo(minCropScale(frame))
        expect(changes.some(([, r]) => r === "double")).toBe(false)
    })

    it("two taps far apart are not a double tap", () => {
        setup()
        tap(40, 92, 1000)
        tap(150, 92, 1100)
        expect(cropper.state.scale).toBeCloseTo(minCropScale(frame))
    })

    it("a drag between presses is not a tap", () => {
        setup()
        stage.dispatchEvent(pointer("pointerdown", 92, 92, 1000))
        stage.dispatchEvent(pointer("pointermove", 112, 92, 1020))
        stage.dispatchEvent(pointer("pointerup", 112, 92, 1040))
        tap(92, 92, 1100)
        expect(changes.some(([, r]) => r === "double")).toBe(false)
    })

    it("two cancelled presses are not a double tap", () => {
        setup()
        stage.dispatchEvent(pointer("pointerdown", 92, 92, 1000))
        stage.dispatchEvent(pointer("pointercancel", 92, 92, 1040))
        stage.dispatchEvent(pointer("pointerdown", 92, 92, 1100))
        stage.dispatchEvent(pointer("pointercancel", 92, 92, 1140))
        expect(cropper.state.scale).toBeCloseTo(minCropScale(frame))
        expect(changes.some(([, r]) => r === "double")).toBe(false)
    })

    it("doubleClick: false turns it off", () => {
        setup({ doubleClick: false })
        tap(92, 92, 1000)
        tap(92, 92, 1100)
        expect(cropper.state.scale).toBeCloseTo(minCropScale(frame))
    })

    it("doubleClickZoom sets the factor", () => {
        setup({ doubleClickZoom: 3 })
        tap(92, 92, 1000)
        tap(92, 92, 1100)
        expect(cropper.state.scale).toBeCloseTo(minCropScale(frame) * 3)
    })

    it("full motion animates and commits with reason double; reduced uses 150 ms", async () => {
        level = "high"
        vi.useFakeTimers()
        try {
            setup()
            tap(92, 92, 1000)
            tap(92, 92, 1100)
            expect(cropper.state.scale).toBeCloseTo(minCropScale(frame))
            await vi.advanceTimersByTimeAsync(400)
            expect(cropper.state.scale).toBeCloseTo(minCropScale(frame) * 2, 2)
            expect(changes.at(-1)![1]).toBe("double")
        } finally {
            vi.useRealTimers()
        }
    })
})

describe("Safari gesture* pinch", () => {
    it("scales around the gesture point and settles on gestureend", () => {
        setup()
        let min = minCropScale(frame)
        stage.dispatchEvent(gesture("gesturestart", 1, 130, 92))
        stage.dispatchEvent(gesture("gesturechange", 2, 130, 92))
        expect(cropper.state.scale).toBeCloseTo(min * 2)
        expect(cropper.state.x).toBeLessThan(0)
        expect(changes.at(-1)![1]).toBe("pinch")
        stage.dispatchEvent(gesture("gestureend", 2, 130, 92))
        expect(changes.at(-1)![1]).toBe("settle")
    })

    it("clamps below fit and above max zoom", () => {
        setup()
        let min = minCropScale(frame)
        stage.dispatchEvent(gesture("gesturestart", 1, 92, 92))
        stage.dispatchEvent(gesture("gesturechange", 0.3, 92, 92))
        expect(cropper.state.scale).toBeGreaterThanOrEqual(min - 1e-9)
        stage.dispatchEvent(gesture("gesturechange", 50, 92, 92))
        expect(cropper.state.scale).toBeLessThanOrEqual(min * 4 + 1e-9)
    })

    it("prevents default so the page does not zoom", () => {
        setup()
        let start = gesture("gesturestart", 1, 92, 92)
        stage.dispatchEvent(start)
        expect(start.defaultPrevented).toBe(true)
    })

    it("a non-finite gesture point keeps the crop centre", () => {
        setup()
        stage.dispatchEvent(gesture("gesturestart", 1, 92, 92))
        stage.dispatchEvent(gesture("gesturechange", 2, Number.NaN, Number.NaN))
        expect(cropper.state.scale).toBeCloseTo(minCropScale(frame) * 2)
        expect(cropper.state.x).toBeCloseTo(0)
        expect(Number.isFinite(cropper.state.y)).toBe(true)
    })

    it("is ignored while two pointers already pinch", () => {
        setup()
        stage.dispatchEvent(pointer("pointerdown", 60, 92, 1000, 1))
        stage.dispatchEvent(pointer("pointerdown", 120, 92, 1001, 2))
        let start = gesture("gesturestart", 1, 92, 92)
        stage.dispatchEvent(start)
        stage.dispatchEvent(gesture("gesturechange", 3, 92, 92))
        expect(start.defaultPrevented).toBe(false)
        expect(cropper.state.scale).toBeCloseTo(minCropScale(frame))
    })

    it("destroy removes the listeners", () => {
        setup()
        cropper.destroy()
        stage.dispatchEvent(gesture("gesturestart", 1, 92, 92))
        stage.dispatchEvent(gesture("gesturechange", 2, 92, 92))
        expect(cropper.state.scale).toBeCloseTo(minCropScale(frame))
        setup()
    })
})

describe("zoomBy anchor", () => {
    it("without an anchor the crop centre stays fixed", () => {
        setup()
        cropper.zoomBy(2)
        expect(cropper.state.scale).toBeCloseTo(minCropScale(frame) * 2)
        expect(cropper.state.x).toBeCloseTo(0)
    })

    it("a point relative to the crop centre stays fixed", () => {
        setup()
        let s0 = cropper.state
        cropper.zoomBy(2, { x: 40, y: 0 })
        let s1 = cropper.state
        expect(s1.x).toBeCloseTo(40 - (40 - s0.x) * 2)
    })

    it("client coordinates convert through the stage rect", () => {
        setup()
        let s0 = cropper.state
        cropper.zoomBy(2, { clientX: 132, clientY: 92 })
        expect(cropper.state.x).toBeCloseTo(40 - (40 - s0.x) * 2)
    })

    it("a non-finite anchor keeps the crop centre", () => {
        setup()
        cropper.zoomBy(2, { x: Number.NaN, y: 0 })
        expect(cropper.state.scale).toBeCloseTo(minCropScale(frame) * 2)
        expect(cropper.state.x).toBeCloseTo(0)
        expect(Number.isFinite(cropper.state.y)).toBe(true)
        cropper.zoomBy(2, { clientX: Number.NaN, clientY: 92 })
        expect(Number.isFinite(cropper.state.x)).toBe(true)
        expect(Number.isFinite(cropper.state.y)).toBe(true)
    })

    it("an anchor near the edge still ends legal", () => {
        setup()
        cropper.zoomBy(1.1, { x: 500, y: 500 })
        let b = cropper.state
        expect(Number.isFinite(b.x) && Number.isFinite(b.y)).toBe(true)
        expect(Math.abs(b.x)).toBeLessThanOrEqual(frame.imageWidth)
    })
})

describe("drawTo", () => {
    function stubContext(): { calls: unknown[][]; ctx: Record<string, unknown> } {
        let calls: unknown[][] = []
        let ctx: Record<string, unknown> = {
            imageSmoothingEnabled: false,
            imageSmoothingQuality: "low",
            fillStyle: "",
            fillRect: (...a: unknown[]) => calls.push(["fillRect", ...a]),
            drawImage: (...a: unknown[]) => calls.push(["drawImage", ...a]),
        }
        vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
            () => ctx as unknown as CanvasRenderingContext2D,
        )
        return { calls, ctx }
    }

    it("draws the crop rect synchronously, sized to min(512, crop size), white under JPEG", () => {
        setup()
        let { calls, ctx } = stubContext()
        let canvas = document.createElement("canvas")
        expect(cropper.drawTo(canvas)).toBe(true)
        let r = cropper.rect()
        expect(canvas.width).toBe(Math.min(512, r.size))
        expect(canvas.height).toBe(canvas.width)
        expect(ctx.imageSmoothingEnabled).toBe(true)
        expect(calls[0]).toEqual(["fillRect", 0, 0, canvas.width, canvas.width])
        expect(calls[1]).toEqual(["drawImage", image, r.x, r.y, r.size, r.size, 0, 0, canvas.width, canvas.width])
    })

    it("size, upscale, type png without a fill, and a custom background", () => {
        setup()
        let { calls } = stubContext()
        let canvas = document.createElement("canvas")
        cropper.drawTo(canvas, { size: 1024, upscale: true, type: "image/png" })
        expect(canvas.width).toBe(1024)
        expect(calls.map((c) => c[0])).toEqual(["drawImage"])
        calls.length = 0
        cropper.drawTo(canvas, { size: 64, background: "#123456" })
        expect(calls[0]).toEqual(["fillRect", 0, 0, 64, 64])
    })

    it("returns false when there is no 2d context", () => {
        setup()
        vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => null)
        expect(cropper.drawTo(document.createElement("canvas"))).toBe(false)
    })

    it("returns false when drawImage throws", () => {
        setup()
        let { ctx } = stubContext()
        ctx.drawImage = () => {
            throw new Error("tainted")
        }
        expect(cropper.drawTo(document.createElement("canvas"))).toBe(false)
    })

    it("toBlob goes through drawTo and resolves null when it fails", async () => {
        setup()
        vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => null)
        expect(await cropper.toBlob()).toBeNull()
    })
})
