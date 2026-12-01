import { describe, expect, it } from "vitest"
import {
    AVATAR_CROP_RUBBER_MAX_PX,
    cropBounds,
    cropRect,
    legalizeCrop,
    minCropScale,
    scaleToSlider,
    sliderToScale,
    softCrop,
    springBackProgress,
    zoomCropAt,
    type CropFrame,
} from "./geometry"

let landscape: CropFrame = { imageWidth: 1200, imageHeight: 900, diameter: 148 }

describe("minCropScale", () => {
    it("covers the crop window exactly on the short side", () => {
        let s = minCropScale(landscape)
        expect(900 * s).toBeCloseTo(148)
        expect(1200 * s).toBeGreaterThan(148)
    })
})

describe("legalizeCrop", () => {
    it("clamps the zoom to [min, min × maxZoom]", () => {
        let min = minCropScale(landscape)
        expect(legalizeCrop(landscape, { scale: min / 2, x: 0, y: 0 }).scale).toBeCloseTo(min)
        expect(legalizeCrop(landscape, { scale: min * 10, x: 0, y: 0 }).scale).toBeCloseTo(min * 4)
    })

    it("keeps the image covering the window", () => {
        let min = minCropScale(landscape)
        let b = cropBounds(landscape, min)
        let s = legalizeCrop(landscape, { scale: min, x: 999, y: -999 })
        expect(s.x).toBeCloseTo(b.x)
        expect(s.y).toBeCloseTo(-b.y)
        expect(b.y).toBeCloseTo(0)
    })
})

describe("softCrop", () => {
    it("rubber-bands past the edge and never exceeds the cap", () => {
        let min = minCropScale(landscape)
        let b = cropBounds(landscape, min)
        let near = softCrop(landscape, { scale: min, x: b.x + 10, y: 0 }, { rubber: true })
        let far = softCrop(landscape, { scale: min, x: b.x + 10_000, y: 0 }, { rubber: true })
        expect(near.x).toBeGreaterThan(b.x)
        expect(near.x).toBeLessThan(b.x + 10)
        expect(far.x).toBeLessThanOrEqual(b.x + AVATAR_CROP_RUBBER_MAX_PX + 1e-9)
    })

    it("clamps hard without rubber (reduced motion)", () => {
        let min = minCropScale(landscape)
        let b = cropBounds(landscape, min)
        expect(softCrop(landscape, { scale: min, x: b.x + 60, y: 0 }, { rubber: false }).x).toBeCloseTo(b.x)
    })

    it("lets the zoom go a little under min while live", () => {
        let min = minCropScale(landscape)
        let s = softCrop(landscape, { scale: min * 0.5, x: 0, y: 0 }, { rubber: true }).scale
        expect(s).toBeLessThan(min)
        expect(s).toBeGreaterThan(min * 0.5)
    })
})

describe("zoomCropAt", () => {
    it("keeps the anchor point fixed", () => {
        let s0 = { scale: 1, x: 10, y: -4 }
        let p = { x: 30, y: 20 }
        let s1 = zoomCropAt(s0, 2, p)
        expect((p.x - s1.x) / s1.scale).toBeCloseTo((p.x - s0.x) / s0.scale)
        expect((p.y - s1.y) / s1.scale).toBeCloseTo((p.y - s0.y) / s0.scale)
    })
})

describe("cropRect", () => {
    it("is the centred square at cover fit", () => {
        let r = cropRect(landscape, { scale: minCropScale(landscape), x: 0, y: 0 })
        expect(r).toEqual({ x: 150, y: 0, size: 900 })
    })

    it("moves opposite to the image offset", () => {
        let min = minCropScale(landscape)
        let r = cropRect(landscape, { scale: min, x: 20, y: 0 })
        expect(r.x).toBeLessThan(150)
    })
})

describe("slider mapping", () => {
    it("round-trips", () => {
        for (let v of [0, 0.25, 0.5, 1]) expect(scaleToSlider(landscape, sliderToScale(landscape, v))).toBeCloseTo(v)
    })
})

describe("springBackProgress", () => {
    it("starts at 0, ends at 1, never overshoots", () => {
        expect(springBackProgress(0)).toBe(0)
        expect(springBackProgress(1)).toBeCloseTo(1)
        let prev = 0
        for (let i = 1; i <= 20; i++) {
            let v = springBackProgress(i / 20)
            expect(v).toBeGreaterThanOrEqual(prev)
            expect(v).toBeLessThanOrEqual(1 + 1e-9)
            prev = v
        }
    })
})
