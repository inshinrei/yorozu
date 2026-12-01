// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import type { AnimationLevel } from "@yorozu/animations"
import { cropBounds, minCropScale } from "./geometry"
import { createAvatarCropper, type AvatarCropper } from "./session"

function rect(size: number): DOMRect {
    return { left: 0, top: 0, right: size, bottom: size, width: size, height: size, x: 0, y: 0, toJSON() {} }
}

function pointer(type: string, x: number, y: number, id: number = 1): Event {
    let e = new MouseEvent(type, { clientX: x, clientY: y, bubbles: true, cancelable: true, button: 0 })
    Object.defineProperty(e, "pointerId", { value: id })
    Object.defineProperty(e, "pointerType", { value: "mouse" })
    return e
}

let stage: HTMLElement
let image: HTMLImageElement
let slider: HTMLInputElement
let cropper: AvatarCropper
let level: AnimationLevel

function setup(): void {
    stage = document.createElement("div")
    stage.tabIndex = 0
    image = document.createElement("img")
    slider = document.createElement("input")
    slider.type = "range"
    slider.max = "1000"
    stage.append(image, slider)
    document.body.append(stage)
    stage.getBoundingClientRect = (): DOMRect => rect(184)
    Object.defineProperty(image, "naturalWidth", { value: 1200 })
    Object.defineProperty(image, "naturalHeight", { value: 900 })
    cropper = createAvatarCropper({ stage, image, slider, inset: 18, level: () => level })
    cropper.load()
}

beforeEach(() => {
    level = "low"
    setup()
})

afterEach(() => {
    cropper.destroy()
    stage.remove()
})

let frame = { imageWidth: 1200, imageHeight: 900, diameter: 148 }

describe("createAvatarCropper", () => {
    it("loads at cover fit, centred", () => {
        expect(cropper.state.scale).toBeCloseTo(minCropScale(frame))
        expect(cropper.state.x).toBe(0)
        expect(image.style.transform).toContain("translate(-50%, -50%)")
        expect(stage.style.getPropertyValue("--yorozu-avatar-crop-diameter")).toBe("148px")
    })

    it("pans 1:1 inside the bounds", () => {
        stage.dispatchEvent(pointer("pointerdown", 92, 92))
        stage.dispatchEvent(pointer("pointermove", 102, 92))
        expect(cropper.state.x).toBeCloseTo(10)
        stage.dispatchEvent(pointer("pointerup", 102, 92))
    })

    it("clamps hard past the edge when motion is reduced", () => {
        let b = cropBounds(frame, minCropScale(frame))
        stage.dispatchEvent(pointer("pointerdown", 92, 92))
        stage.dispatchEvent(pointer("pointermove", 392, 92))
        expect(cropper.state.x).toBeCloseTo(b.x)
        stage.dispatchEvent(pointer("pointerup", 392, 92))
    })

    it("rubber-bands past the edge with full motion", () => {
        level = "high"
        let b = cropBounds(frame, minCropScale(frame))
        stage.dispatchEvent(pointer("pointerdown", 92, 92))
        stage.dispatchEvent(pointer("pointermove", 392, 92))
        expect(cropper.state.x).toBeGreaterThan(b.x)
        expect(cropper.state.x).toBeLessThanOrEqual(b.x + 40)
    })

    it("springs back to a legal state on release (instant at low)", async () => {
        stage.dispatchEvent(pointer("pointerdown", 92, 92))
        stage.dispatchEvent(pointer("pointermove", 392, 92))
        stage.dispatchEvent(pointer("pointerup", 392, 92))
        await Promise.resolve()
        let b = cropBounds(frame, minCropScale(frame))
        expect(cropper.state.x).toBeCloseTo(b.x)
    })

    it("zooms with + and resets with 0", async () => {
        stage.dispatchEvent(new KeyboardEvent("keydown", { key: "+", bubbles: true }))
        await Promise.resolve()
        expect(cropper.state.scale).toBeCloseTo(minCropScale(frame) * 1.25)
        stage.dispatchEvent(new KeyboardEvent("keydown", { key: "0", bubbles: true }))
        await Promise.resolve()
        expect(cropper.state.scale).toBeCloseTo(minCropScale(frame))
    })

    it("moves the crop window with the arrow keys", () => {
        stage.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }))
        expect(cropper.state.x).toBeCloseTo(8)
    })

    it("maps the slider to the zoom", () => {
        slider.value = "1000"
        slider.dispatchEvent(new Event("input"))
        expect(cropper.state.scale).toBeCloseTo(minCropScale(frame) * 4)
    })

    it("returns the crop rect in natural pixels", () => {
        expect(cropper.rect()).toEqual({ x: 150, y: 0, size: 900 })
    })

    it("stops listening after destroy", () => {
        cropper.destroy()
        stage.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }))
        expect(cropper.state.x).toBe(0)
    })

    it("leaves arrow keys to the focused slider and does not pan", () => {
        slider.focus()
        let e = new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true })
        slider.dispatchEvent(e)
        expect(e.defaultPrevented).toBe(false)
        expect(cropper.state.x).toBe(0)
    })

    it("toBlob resolves null for a cross-origin image", async () => {
        image.src = "https://example.invalid/avatar.png"
        let proto = HTMLCanvasElement.prototype
        let prevContext = proto.getContext
        let prevToBlob = proto.toBlob
        proto.getContext = (() => ({ drawImage() {} })) as unknown as typeof proto.getContext
        proto.toBlob = (() => {
            throw new DOMException("The operation is insecure.", "SecurityError")
        }) as unknown as typeof proto.toBlob
        try {
            expect(await cropper.toBlob()).toBeNull()
        } finally {
            proto.getContext = prevContext
            proto.toBlob = prevToBlob
        }
    })

    it("passes zoom percent to announce", async () => {
        let percents: unknown[] = []
        cropper.destroy()
        cropper = createAvatarCropper({
            stage,
            image,
            slider,
            inset: 18,
            level: () => level,
            announce: (value) => percents.push(value),
        })
        cropper.load()
        stage.dispatchEvent(new KeyboardEvent("keydown", { key: "+", bubbles: true }))
        await Promise.resolve()
        expect(percents).toEqual([125])
    })
})
