import { describe, expect, it } from "vitest"
import { FakeConnection } from "./fake"
import { ConnectionClosedError } from "./errors"

describe("FakeConnection", () => {
    it("write does not wake a blocked read", async () => {
        let conn = new FakeConnection("127.0.0.1")
        let into = new Uint8Array(8)
        let pending = conn.read(into)

        await conn.write(new Uint8Array([1, 2, 3]))

        let raced = await Promise.race([
            pending.then((n) => ({ n })),
            new Promise((resolve) => setTimeout(() => resolve("pending"), 20)),
        ])
        expect(raced).toBe("pending")

        conn.writeIntoRx(new Uint8Array([9, 8, 7]))
        expect(await pending).toBe(3)
        expect(into.subarray(0, 3)).toEqual(new Uint8Array([9, 8, 7]))
    })

    it("close unblocks a pending read with ConnectionClosedError", async () => {
        let conn = new FakeConnection("127.0.0.1")
        let pending = conn.read(new Uint8Array(8))
        conn.close()
        await expect(pending).rejects.toThrow(ConnectionClosedError)
    })
})
