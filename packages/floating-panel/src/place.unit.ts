import { describe, expect, it } from "vitest"
import { clampBox, edgesAt, initialBox, moveBox, narrowBox, parsePanelBox, snapBox } from "./place"

let container = { x: 0, y: 0, width: 1200, height: 800 }
let minSize = { w: 360, h: 420 }

describe("floating panel place", () => {
    it("clamps position into the margin and raises size to the minimum", () => {
        expect(clampBox({ x: -40, y: 900, w: 200, h: 100 }, container, 16, minSize)).toEqual({
            x: 16,
            y: 364,
            w: 360,
            h: 420,
        })
    })

    it("leaves a box that already fits", () => {
        let box = { x: 100, y: 80, w: 400, h: 500 }
        expect(clampBox(box, container, 16, minSize)).toEqual(box)
    })

    it("snaps to an edge within 48px", () => {
        let result = snapBox({ x: 16 + 48, y: 200, w: 400, h: 420 }, container, 16, 48, minSize)
        expect(result.edges).toEqual(["left"])
        expect(result.box.x).toBe(16)
        expect(result.box.y).toBe(200)
    })

    it("does not snap past 48px", () => {
        let result = snapBox({ x: 16 + 49, y: 200, w: 400, h: 420 }, container, 16, 48, minSize)
        expect(result.edges).toEqual([])
        expect(result.box).toEqual({ x: 65, y: 200, w: 400, h: 420 })
    })

    it("places a narrow bottom box on the margin", () => {
        expect(narrowBox({ x: 0, y: 0, width: 800, height: 1000 }, 16, 0.72)).toEqual({
            x: 16,
            y: 264,
            w: 768,
            h: 720,
        })
    })

    it("mirrors the default dock in RTL and keeps an explicit dock", () => {
        expect(
            initialBox({
                container,
                explicitDock: false,
                direction: "rtl",
            }),
        ).toEqual({ x: 24, y: 76, w: 400, h: 640 })
        expect(
            initialBox({
                container,
                dock: "top-right",
                explicitDock: true,
                direction: "rtl",
            }).x,
        ).toBe(776)
        expect(
            initialBox({
                container,
                explicitDock: false,
                direction: "ltr",
            }),
        ).toEqual({ x: 776, y: 76, w: 400, h: 640 })
    })

    it("moves on physical arrow keys", () => {
        let box = { x: 100, y: 80, w: 400, h: 420 }
        expect(moveBox(box, "ArrowLeft", 24)).toEqual({ x: 76, y: 80, w: 400, h: 420 })
        expect(moveBox(box, "ArrowRight", 96)).toEqual({ x: 196, y: 80, w: 400, h: 420 })
        expect(moveBox(box, "ArrowUp", 24)).toEqual({ x: 100, y: 56, w: 400, h: 420 })
        expect(moveBox(box, "ArrowDown", 24)).toEqual({ x: 100, y: 104, w: 400, h: 420 })
    })

    it("parses a finite box and rejects anything else", () => {
        expect(parsePanelBox(JSON.stringify({ x: 1, y: 2, w: 3, h: 4 }))).toEqual({ x: 1, y: 2, w: 3, h: 4 })
        expect(parsePanelBox(null)).toBeNull()
        expect(parsePanelBox("not json")).toBeNull()
        expect(parsePanelBox("[]")).toBeNull()
        expect(parsePanelBox('{"x":1,"y":2,"w":3}')).toBeNull()
        expect(parsePanelBox('{"x":1e309,"y":1,"w":1,"h":1}')).toBeNull()
    })
    it("edgesAt reports touched edges without moving", () => {
        let container = { x: 0, y: 0, width: 1200, height: 800 }
        expect(edgesAt({ x: 784, y: 16, w: 400, h: 640 }, container, 16)).toEqual(["right", "top"])
        expect(edgesAt({ x: 760, y: 100, w: 400, h: 640 }, container, 16)).toEqual([])
    })
})
