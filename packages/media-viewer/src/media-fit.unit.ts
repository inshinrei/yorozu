import { describe, expect, it } from "vitest"
import { calculateSingleMediaBox, DEFAULT_MEDIA_MIN_VISIBLE, fitMediaInCell } from "./media-fit"

let desktop = { maxWidth: 420, maxHeight: 440, minWidth: 200, minHeight: 96, maxUpscale: 2 }
let phone = { maxWidth: 280, maxHeight: 360, minWidth: 168, minHeight: 72, maxUpscale: 2 }

describe("fitMediaInCell", () => {
    it("covers when the media matches the cell", () => {
        let fit = fitMediaInCell(300, 200, 1500, 1000)
        expect(fit).toEqual({ mode: "cover", visible: 1, fill: null, inner: { x: 0, y: 0, width: 300, height: 200 } })
    })

    it("covers at exactly minVisible and contains just below it", () => {
        expect(fitMediaInCell(90, 100, 100, 100, { minVisible: 0.9 }).mode).toBe("cover")
        expect(fitMediaInCell(89, 100, 100, 100, { minVisible: 0.9 }).mode).toBe("contain")
    })

    it("defaults minVisible to 0.9", () => {
        expect(DEFAULT_MEDIA_MIN_VISIBLE).toBe(0.9)
        expect(fitMediaInCell(100, 100, 85, 100).mode).toBe("contain")
    })

    it("centres a narrow media with side fill", () => {
        let fit = fitMediaInCell(200, 440, 600, 1800)
        expect(fit.mode).toBe("contain")
        expect(fit.fill).toBe("x")
        expect(fit.inner).toEqual({ x: 27, y: 0, width: 147, height: 440 })
        expect(fit.visible).toBeCloseTo(0.733, 3)
    })

    it("centres a panorama with top and bottom fill", () => {
        let fit = fitMediaInCell(420, 96, 3200, 400)
        expect(fit.fill).toBe("y")
        expect(fit.inner.height).toBe(53)
        expect(fit.inner.y).toBe(22)
    })

    it("never upscales past maxUpscale and fills around", () => {
        let fit = fitMediaInCell(200, 96, 48, 48, { maxUpscale: 2 })
        expect(fit.mode).toBe("contain")
        expect(fit.inner).toEqual({ x: 52, y: 0, width: 96, height: 96 })
    })

    it("returns cover for empty sizes", () => {
        expect(fitMediaInCell(0, 0, 10, 10).mode).toBe("cover")
        expect(fitMediaInCell(10, 10, 0, 10).inner).toEqual({ x: 0, y: 0, width: 10, height: 10 })
    })
})

describe("calculateSingleMediaBox", () => {
    it("16:9 takes max width", () => {
        let box = calculateSingleMediaBox({ width: 1600, height: 900 }, desktop)
        expect([box.width, box.height, box.by, box.fit.mode]).toEqual([420, 236, "media", "cover"])
    })

    it("9:16 stops at max height without fill", () => {
        let box = calculateSingleMediaBox({ width: 900, height: 1600 }, desktop)
        expect([box.width, box.height, box.fit.mode]).toEqual([248, 440, "cover"])
    })

    it("1:3 is held at min width with side fill", () => {
        let box = calculateSingleMediaBox({ width: 600, height: 1800 }, desktop)
        expect([box.width, box.height, box.by, box.fit.fill]).toEqual([200, 440, "min", "x"])
    })

    it("8:1 is held at min height with top and bottom fill", () => {
        let box = calculateSingleMediaBox({ width: 3200, height: 400 }, desktop)
        expect([box.width, box.height, box.fit.fill]).toEqual([420, 96, "y"])
    })

    it("a short caption does not widen; a long one widens to max", () => {
        expect(calculateSingleMediaBox({ width: 900, height: 1600 }, { ...desktop, captionWidth: 120 }).width).toBe(248)
        let wide = calculateSingleMediaBox({ width: 900, height: 1600 }, { ...desktop, captionWidth: 600 })
        expect([wide.width, wide.by, wide.fit.fill]).toEqual([420, "caption", "x"])
        expect(wide.fit.inner.x).toBe((420 - wide.fit.inner.width) / 2)
    })

    it("a wider box grows taller first so less is cropped", () => {
        let box = calculateSingleMediaBox({ width: 1200, height: 1600 }, { ...phone, captionWidth: 400 })
        expect([box.width, box.height, box.fit.mode]).toEqual([280, 360, "cover"])
    })

    it("tiny images keep the min box and a 2x image", () => {
        let box = calculateSingleMediaBox({ width: 48, height: 48 }, desktop)
        expect([box.width, box.height, box.fit.inner.width]).toEqual([200, 96, 96])
    })

    it("keeps the inner rect inside the box", () => {
        for (let size of [
            { width: 3200, height: 400 },
            { width: 600, height: 1800 },
            { width: 48, height: 48 },
            { width: 900, height: 1600 },
        ]) {
            for (let opts of [desktop, phone]) {
                for (let captionWidth of [0, 500]) {
                    let box = calculateSingleMediaBox(size, { ...opts, captionWidth })
                    let { x, y, width, height } = box.fit.inner
                    expect(x >= 0 && y >= 0 && x + width <= box.width + 1 && y + height <= box.height + 1).toBe(true)
                }
            }
        }
    })
})
