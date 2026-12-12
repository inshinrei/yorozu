import { describe, expect, it } from "vitest"
import {
    createAnalyserSource,
    computePeaks,
    createLevelMeter,
    decodeWaveform,
    encodeWaveform,
    fitBars,
    levelToUnit,
    barsForWidth,
} from "./index"

function clickPcm(): Float32Array {
    let pcm = new Float32Array(48000)
    for (let i = 0; i < pcm.length; i++) pcm[i] = Math.sin(i / 10) * (i < 24000 ? 0.05 : 0.5)
    pcm[100] = 1
    return pcm
}

describe("levelToUnit", () => {
    it("maps silence and the floor to 0", () => {
        expect(levelToUnit(0)).toBe(0)
        expect(levelToUnit(10 ** (-50 / 20))).toBe(0)
    })

    it("rises across the check decibels and stays at or under 1", () => {
        let dbs = [-45, -35, -25, -15, -9, -6, -3, 0]
        let units = dbs.map((db) => levelToUnit(10 ** (db / 20)))
        for (let i = 1; i < units.length; i++) expect(units[i]).toBeGreaterThan(units[i - 1]!)
        expect(units[units.length - 1]).toBeLessThanOrEqual(1)
        expect(levelToUnit(10 ** (-6 / 20))).toBeLessThan(1)
    })

    it("lifts quiet speech above the straight line", () => {
        expect(levelToUnit(10 ** (-40 / 20))).toBeGreaterThan(10 / 44)
    })
})

describe("computePeaks", () => {
    it("is deterministic, maps silence to zeros, and damps a one-sample click", () => {
        let silent = computePeaks(new Float32Array(480), 4)
        expect(Array.from(silent)).toEqual([0, 0, 0, 0])

        let pcm = clickPcm()
        let first = computePeaks(pcm, 100, { sampleRate: 48000 })
        let second = computePeaks(pcm, 100, { sampleRate: 48000 })
        expect(Array.from(first)).toEqual(Array.from(second))
        expect(first[0]).toBeLessThan(first[90]!)
    })
})

describe("fitBars", () => {
    it("repeats the same fit and keeps the span max when shrinking", () => {
        let src = [0.25, 1, 0.5, 0]
        let first = Array.from(fitBars(src, 2))
        let second = Array.from(fitBars(src, 2))
        expect(first).toEqual([1, 0.5])
        expect(second).toEqual(first)
        expect(Math.max(...first)).toBe(1)
    })

    it("interpolates when growing", () => {
        expect(Array.from(fitBars([0, 1], 4))).toEqual([0, 0.25, 0.75, 1])
    })

    it("does not depend on an earlier fit of a different count", () => {
        let src = [1, 0, 0, 0]
        fitBars(src, 2)
        expect(Array.from(fitBars(src, 4))).toEqual([1, 0, 0, 0])
    })
})

describe("barsForWidth", () => {
    it("counts bars that fit, and never returns less than 1", () => {
        expect(barsForWidth(0, 3, 2)).toBe(1)
        expect(barsForWidth(13, 3, 2)).toBe(3)
    })
})

describe("encodeWaveform", () => {
    it("round-trips units within 1/31 and reads a full 5-bit sample", () => {
        let units = [0, 0.25, 0.5, 1, 1 / 31]
        let decoded = decodeWaveform(encodeWaveform(units))
        expect(decoded.length).toBeGreaterThanOrEqual(units.length)
        for (let i = 0; i < units.length; i++) {
            expect(Math.abs(decoded[i]! / 31 - units[i]!)).toBeLessThanOrEqual(1 / 31 + 1e-9)
        }
        expect(decodeWaveform(Uint8Array.of(0b00011111, 0))[0]).toBe(31)
    })
})

describe("createLevelMeter", () => {
    it("attacks within ten 10ms steps and releases more slowly", () => {
        let meter = createLevelMeter()
        let t = 0
        let y = 0
        for (let k = 0; k < 10; k++) {
            t += 10
            y = meter.push(1, t)
        }
        expect(y).toBeGreaterThan(0.85)
        let attack = y
        for (let k = 0; k < 10; k++) {
            t += 10
            y = meter.push(0, t)
            expect(y).toBeGreaterThan(0.3)
            expect(y).toBeLessThan(attack)
        }
    })
})

describe("non-finite and out-of-order input", () => {
    it("maps NaN to 0 and never poisons the meter", () => {
        expect(levelToUnit(Number.NaN)).toBe(0)
        let meter = createLevelMeter()
        meter.push(0.5, 1000)
        meter.push(Number.NaN, 1016)
        expect(Number.isFinite(meter.push(0.5, 1032))).toBe(true)
    })

    it("treats a clock that goes backwards as no time passing", () => {
        let meter = createLevelMeter()
        meter.push(0.5, 1000)
        meter.push(0.5, 1016)
        let before = meter.value
        let y = meter.push(0.9, 900)
        expect(y).toBeGreaterThanOrEqual(0)
        expect(y).toBeLessThanOrEqual(1)
        expect(y).toBeCloseTo(before, 6)
    })

    it("returns one bar for a non-finite width", () => {
        expect(barsForWidth(Number.NaN, 3, 2)).toBe(1)
        expect(barsForWidth(Number.POSITIVE_INFINITY, 3, 2)).toBe(1)
        expect(barsForWidth(100, 0, 0)).toBe(1)
    })
})

describe("createAnalyserSource", () => {
    it("throws when it would have to construct a missing AudioContext", () => {
        expect(typeof AudioContext).toBe("undefined")
        expect(() => createAnalyserSource({} as MediaStream)).toThrow(Error)
    })
})
