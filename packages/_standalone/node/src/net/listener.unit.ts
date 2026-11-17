import { describe, expect, it } from "vitest"
import { ListenerClosedError } from "@yorozu/net"
import { listenTCP } from "./functions"
import { listenWs } from "./websocket"

describe("node listeners", () => {
    it("TCP accept after close throws ListenerClosedError", async () => {
        let listener = await listenTCP({ address: "127.0.0.1", port: 0 })
        listener.close()
        await new Promise((resolve) => setTimeout(resolve, 50))
        await expect(listener.accept()).rejects.toBeInstanceOf(ListenerClosedError)
    })

    it("websocket accept after close throws ListenerClosedError", async () => {
        let listener = listenWs({ host: "127.0.0.1", port: 0 })
        listener.close()
        await new Promise((resolve) => setTimeout(resolve, 50))
        await expect(listener.accept()).rejects.toBeInstanceOf(ListenerClosedError)
    })
})
