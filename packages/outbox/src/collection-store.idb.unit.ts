import "fake-indexeddb/auto"
import { afterEach, describe, expect, it } from "vitest"
import { createIdbDriver } from "@yorozu/db-idb"
import type { Db } from "@yorozu/db"
import { createOutboxStore } from "./collection-store"
import { outboxCollectionDef } from "./schema"

let open: Db[] = []

afterEach(async () => {
    await Promise.all(open.map((db) => db.close()))
    open = []
})

describe("createOutboxStore indexedDB", () => {
    it("two connections on one database name do not both claim one id", async () => {
        let name = `outbox-claim-${Date.now()}`
        let schema = {
            name,
            version: 1,
            collections: [outboxCollectionDef()],
        }
        let first = await createIdbDriver({ dbName: name }).open(schema)
        let second = await createIdbDriver({ dbName: name }).open(schema)
        open.push(first, second)
        let storeA = createOutboxStore({ collection: first.collection("outbox"), db: first })
        let storeB = createOutboxStore({ collection: second.collection("outbox"), db: second })
        let id = await storeA.enqueue({ type: "send", payload: { n: 1 } })
        let [left, right] = await Promise.all([storeA.claim(30_000), storeB.claim(30_000)])
        let ids = [left?.id, right?.id].filter((value) => value != null)
        expect(ids).toEqual([id])
    })
})
