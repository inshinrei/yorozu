import { describe, expect, it } from "vitest"
import { PartialReadError } from "../errors"
import { uint32be, uint32le, uint64be, uint64le, uint8 } from "./numbers"

class MockSyncReadable {
    protected _data: Uint8Array
    protected _pos = 0

    constructor(data: Uint8Array) {
        this._data = data
    }

    readSync(size: number): Uint8Array {
        if (this._pos >= this._data.length) return new Uint8Array(0)
        let n = Math.min(size, this._data.length - this._pos)
        let slice = this._data.subarray(this._pos, this._pos + n)
        this._pos += n
        return slice
    }
}

describe("unsigned number readers", () => {
    it("uint32le keeps the high bit unsigned", () => {
        expect(uint32le(new Uint8Array([0x00, 0x00, 0x00, 0x80]))).toBe(0x80000000)
        expect(uint32le(new Uint8Array([0xff, 0xff, 0xff, 0xff]))).toBe(0xffffffff)
    })

    it("uint32be keeps the high bit unsigned", () => {
        expect(uint32be(new Uint8Array([0x80, 0x00, 0x00, 0x00]))).toBe(0x80000000)
        expect(uint32be(new Uint8Array([0xff, 0xff, 0xff, 0xff]))).toBe(0xffffffff)
    })

    it("uint64le keeps a full 64-bit value unsigned", () => {
        expect(uint64le(new Uint8Array(8).fill(0xff))).toBe(0xffffffffffffffffn)
        expect(uint64le(new Uint8Array([0x00, 0x00, 0x00, 0x80, 0x00, 0x00, 0x00, 0x00]))).toBe(0x80000000n)
    })

    it("uint64be keeps a full 64-bit value unsigned", () => {
        expect(uint64be(new Uint8Array(8).fill(0xff))).toBe(0xffffffffffffffffn)
        expect(uint64be(new Uint8Array([0x00, 0x00, 0x00, 0x00, 0x80, 0x00, 0x00, 0x00]))).toBe(0x80000000n)
    })

    it("uint8 throws PartialReadError on a short read", () => {
        let readable = new MockSyncReadable(new Uint8Array(0))
        expect(() => uint8(readable)).toThrow(PartialReadError)
    })
})
