import { describe, expect, it } from "vitest"
import { edgeDelta1d } from "./index"

describe("edgeDelta1d", () => {
    let range = { start: 100, end: 400 }
    let zone = 60
    let maxStep = 18

    it("is negative in the start zone, positive in the end zone, and 0 in the middle", () => {
        expect(edgeDelta1d(120, range, zone, maxStep, "stop")).toBe(-8)
        expect(edgeDelta1d(380, range, zone, maxStep, "stop")).toBe(8)
        expect(edgeDelta1d(250, range, zone, maxStep, "stop")).toBe(0)
    })

    it("matches the sortable stop curve, including outside the range and a short span", () => {
        expect(edgeDelta1d(105, range, zone, maxStep, "stop")).toBeCloseTo(-15.125, 10)
        expect(edgeDelta1d(140, range, zone, maxStep, "stop")).toBe(-2)
        expect(edgeDelta1d(50, range, zone, maxStep, "stop")).toBe(0)
        expect(edgeDelta1d(450, range, zone, maxStep, "stop")).toBe(0)
        expect(edgeDelta1d(1, { start: 0, end: 4 }, zone, maxStep, "stop")).toBe(0)
        expect(edgeDelta1d(-10, { start: 0, end: 4 }, zone, maxStep, "clamp")).toBe(0)
    })

    it("uses full magnitude past either edge when overshoot is clamp", () => {
        expect(edgeDelta1d(50, range, zone, maxStep, "clamp")).toBe(-maxStep)
        expect(edgeDelta1d(450, range, zone, maxStep, "clamp")).toBe(maxStep)
    })
})
