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
    Object.defineProperty(image, "naturalWidth", { value: 1200, configurable: true })
    Object.defineProperty(image, "naturalHeight", { value: 900, configurable: true })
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

    it("writes the slider fill stop from zoom", () => {
        expect(slider.style.getPropertyValue("--yorozu-avatar-crop-slider-v")).toBe("0%")
        slider.value = "1000"
        slider.dispatchEvent(new Event("input"))
        expect(slider.style.getPropertyValue("--yorozu-avatar-crop-slider-v")).toBe("100%")
    })

    it("clears drag capture and the dragging flag on destroy", () => {
        let released: number[] = []
        stage.setPointerCapture = (): void => {}
        stage.releasePointerCapture = (id: number): void => {
            released.push(id)
        }
        stage.dispatchEvent(pointer("pointerdown", 92, 92))
        expect("yorozuAvatarCropDragging" in stage.dataset).toBe(true)
        cropper.destroy()
        expect("yorozuAvatarCropDragging" in stage.dataset).toBe(false)
        expect(released).toEqual([1])
    })

    it("sets touch-action none and restores the previous value", () => {
        cropper.destroy()
        stage.style.touchAction = "pan-y"
        cropper = createAvatarCropper({ stage, image, slider, inset: 18, level: () => level })
        expect(stage.style.touchAction).toBe("none")
        cropper.destroy()
        expect(stage.style.touchAction).toBe("pan-y")
        cropper = createAvatarCropper({ stage, image, slider, inset: 18, level: () => level })
        cropper.load()
    })

    it("scales the pan when the stage size changes", () => {
        stage.dispatchEvent(pointer("pointerdown", 92, 92))
        stage.dispatchEvent(pointer("pointermove", 102, 92))
        stage.dispatchEvent(pointer("pointerup", 102, 92))
        expect(cropper.state.x).toBeCloseTo(10)
        stage.getBoundingClientRect = (): DOMRect => rect(368)
        cropper.relayout()
        expect(cropper.state.x).toBeCloseTo(10 * (332 / 148))
    })

    it("load does nothing when the image has no width", () => {
        let before = cropper.state
        Object.defineProperty(image, "naturalWidth", { value: 0, configurable: true })
        expect(cropper.load()).toBe(false)
        expect(cropper.state).toEqual(before)
    })

    it("sets aria-valuetext from valueText", async () => {
        cropper.destroy()
        cropper = createAvatarCropper({
            stage,
            image,
            slider,
            inset: 18,
            level: () => level,
            valueText: (percent) => `Zoom ${percent} %`,
        })
        expect(cropper.load()).toBe(true)
        expect(slider.getAttribute("aria-valuetext")).toBe("Zoom 100 %")
        stage.dispatchEvent(new KeyboardEvent("keydown", { key: "+", bubbles: true }))
        await Promise.resolve()
        expect(slider.getAttribute("aria-valuetext")).toBe("Zoom 125 %")
    })

    it("toBlob fills JPEG with white, skips upscale, and uses high smoothing", async () => {
        Object.defineProperty(image, "naturalWidth", { value: 32, configurable: true })
        Object.defineProperty(image, "naturalHeight", { value: 32, configurable: true })
        cropper.load()
        let sizes: number[] = []
        let fill: string[] = []
        let quality: string[] = []
        let proto = HTMLCanvasElement.prototype
        let prevContext = proto.getContext
        let prevToBlob = proto.toBlob
        let prevWidth = Object.getOwnPropertyDescriptor(proto, "width")
        Object.defineProperty(proto, "width", {
            configurable: true,
            set(value: number) {
                sizes.push(value)
            },
            get(): number {
                return sizes.at(-1) ?? 0
            },
        })
        proto.getContext = (() => ({
            drawImage(): void {},
            fillRect(): void {},
            set fillStyle(value: string) {
                fill.push(value)
            },
            set imageSmoothingEnabled(_value: boolean) {},
            set imageSmoothingQuality(value: string) {
                quality.push(value)
            },
        })) as unknown as typeof proto.getContext
        proto.toBlob = ((cb: BlobCallback) => {
            cb(new Blob(["x"]))
        }) as unknown as typeof proto.toBlob
        try {
            expect(await cropper.toBlob()).not.toBeNull()
            expect(sizes.at(-1)).toBe(32)
            expect(fill).toContain("#ffffff")
            expect(quality).toContain("high")
            sizes = []
            expect(await cropper.toBlob({ upscale: true, size: 64 })).not.toBeNull()
            expect(sizes.at(-1)).toBe(64)
            fill = []
            expect(await cropper.toBlob({ type: "image/png" })).not.toBeNull()
            expect(fill).toEqual([])
            expect(await cropper.toBlob({ type: "image/png", background: "#00ff00" })).not.toBeNull()
            expect(fill).toContain("#00ff00")
        } finally {
            proto.getContext = prevContext
            proto.toBlob = prevToBlob
            if (prevWidth) Object.defineProperty(proto, "width", prevWidth)
            else delete (proto as { width?: unknown }).width
        }
    })
})
