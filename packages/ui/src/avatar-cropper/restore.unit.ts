// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { cropBounds, minCropScale } from "./geometry"
import { createAvatarCropper, type AvatarCropper } from "./session"

const rect = (s: number): DOMRect => ({
    left: 0,
    top: 0,
    right: s,
    bottom: s,
    width: s,
    height: s,
    x: 0,
    y: 0,
    toJSON() {},
})
let stage: HTMLElement
let image: HTMLImageElement
let cropper: AvatarCropper
let reasons: string[]
const frame = { imageWidth: 1200, imageHeight: 900, diameter: 148 }

function pointer(type: string, x: number, y: number, id: number = 1): Event {
    let e = new MouseEvent(type, { clientX: x, clientY: y, bubbles: true, cancelable: true, button: 0 })
    Object.defineProperty(e, "pointerId", { value: id })
    Object.defineProperty(e, "pointerType", { value: "mouse" })
    return e
}

beforeEach(() => {
    stage = document.createElement("div")
    image = document.createElement("img")
    stage.append(image)
    document.body.append(stage)
    stage.getBoundingClientRect = (): DOMRect => rect(184)
    Object.defineProperty(image, "naturalWidth", { value: 1200, configurable: true })
    Object.defineProperty(image, "naturalHeight", { value: 900, configurable: true })
    reasons = []
    cropper = createAvatarCropper({ stage, image, inset: 18, level: () => "low", onChange: (_s, r) => reasons.push(r) })
    cropper.load()
})
afterEach(() => {
    cropper.destroy()
    stage.remove()
})

describe("setState restores a saved crop", () => {
    it("restores a legal state exactly and reports reason api", () => {
        let s = minCropScale(frame) * 2
        let saved = { scale: s, x: 20, y: -10 }
        let out = cropper.setState(saved)
        expect(out).toEqual(saved)
        expect(cropper.state).toEqual(saved)
        expect(image.style.transform).toContain(`scale(${s})`)
        expect(reasons.at(-1)).toBe("api")
    })

    it("clamps a state that no longer fits (zoom and pan)", () => {
        let out = cropper.setState({ scale: 0.01, x: 9999, y: -9999 })
        let min = minCropScale(frame)
        expect(out.scale).toBeCloseTo(min)
        let b = cropBounds(frame, out.scale)
        expect(Math.abs(out.x)).toBeLessThanOrEqual(b.x + 1e-9)
        expect(Math.abs(out.y)).toBeLessThanOrEqual(b.y + 1e-9)
    })

    it("ignores non-finite fields and keeps the current value for them", () => {
        let before = { ...cropper.state }
        let out = cropper.setState({ scale: Number.NaN, x: Number.POSITIVE_INFINITY, y: Number.NaN })
        expect(out).toEqual(before)
        expect(Number.isFinite(out.scale) && Number.isFinite(out.x) && Number.isFinite(out.y)).toBe(true)
    })

    it("rect() follows the restored state", () => {
        let before = cropper.rect()
        cropper.setState({ scale: minCropScale(frame) * 2, x: 0, y: 0 })
        expect(cropper.rect().size).toBeLessThan(before.size)
    })

    it("keeps the restored crop when a pointer move follows pointerdown", () => {
        stage.dispatchEvent(pointer("pointerdown", 92, 92))
        expect(stage.dataset.yorozuAvatarCropDragging).toBe("")
        let saved = { scale: minCropScale(frame) * 2, x: 20, y: -10 }
        cropper.setState(saved)
        stage.dispatchEvent(pointer("pointermove", 112, 80))
        expect(cropper.state).toEqual(saved)
        expect(reasons.at(-1)).toBe("api")
        expect(stage.dataset.yorozuAvatarCropDragging).toBeUndefined()
    })
})
