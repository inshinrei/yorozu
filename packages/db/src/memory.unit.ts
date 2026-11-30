import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"
import { openMemoryDb } from "./memory"
import type { DbSchema } from "./types"

let here = dirname(fileURLToPath(import.meta.url))

type ResourceRow = {
    key: string
    storedAt: number
    bytes: number
    blob?: Blob
    meta: Record<string, unknown>
}

const schema: DbSchema = {
    name: "t",
    version: 1,
    collections: [
        {
            name: "files",
            keyPath: "key",
            indexes: [{ name: "by-evict", keyPath: ["storedAt", "bytes"] }],
        },
    ],
}

function row(partial: Partial<ResourceRow> & Pick<ResourceRow, "key">): ResourceRow {
    return {
        storedAt: 0,
        bytes: 0,
        meta: {},
        ...partial,
    }
}

describe("openMemoryDb", () => {
    it("put/get/delete/count/getAll", async () => {
        let db = await openMemoryDb(schema)
        let col = db.collection<ResourceRow>("files")
        let a = row({ key: "a", storedAt: 1, bytes: 8 })
        let b = row({ key: "b", storedAt: 2, bytes: 4 })
        await col.put(a)
        await col.put(b)
        expect(await col.get("a")).toEqual(a)
        expect(await col.get("missing")).toBeNull()
        expect(await col.count()).toBe(2)
        expect(await col.getAll()).toEqual([a, b])
        await col.delete(["a"])
        expect(await col.get("a")).toBeNull()
        expect(await col.count()).toBe(1)
        await col.clear()
        expect(await col.count()).toBe(0)
        expect(db.schema).toEqual(schema)
        expect(col.name).toBe("files")
    })

    it("getMany order matches keys, missing → null", async () => {
        let db = await openMemoryDb(schema)
        let col = db.collection<ResourceRow>("files")
        let a = row({ key: "a" })
        await col.put(a)
        expect(await col.getMany(["a", "missing", "a"])).toEqual([a, null, a])
    })

    it("putMany writes all rows", async () => {
        let db = await openMemoryDb(schema)
        let col = db.collection<ResourceRow>("files")
        let a = row({ key: "a", storedAt: 1 })
        let b = row({ key: "b", storedAt: 2 })
        await col.putMany([a, b])
        expect(await col.get("a")).toEqual(a)
        expect(await col.get("b")).toEqual(b)
        expect(await col.count()).toBe(2)
    })

    it("scan __pk walks primary keys in key order", async () => {
        let db = await openMemoryDb(schema)
        let col = db.collection<ResourceRow>("files")
        let c = row({ key: "c" })
        let a = row({ key: "a" })
        let b = row({ key: "b" })
        await col.putMany([c, a, b])
        let hits = await col.scan("__pk")
        expect(hits.map((h) => h.primaryKey)).toEqual(["a", "b", "c"])
        expect(hits[0]?.indexKey).toBe("a")
        expect(hits[0]?.value).toEqual(a)
        let bounded = await col.scan("__pk", { gte: "b", lt: "c" })
        expect(bounded.map((h) => h.primaryKey)).toEqual(["b"])
    })

    it("scan by-evict keysOnly: no value, lt [cutoff] excludes storedAt === cutoff", async () => {
        let db = await openMemoryDb(schema)
        let col = db.collection<ResourceRow>("files")
        let blob = new Blob(["x"])
        await col.putMany([
            row({ key: "old", storedAt: 19, bytes: 99, blob }),
            row({ key: "edge", storedAt: 20, bytes: 8, blob }),
            row({ key: "new", storedAt: 21, bytes: 1, blob }),
        ])
        let hits = await col.scan("by-evict", { lt: [20], keysOnly: true })
        expect(hits.map((h) => h.primaryKey)).toEqual(["old"])
        expect(hits[0]?.indexKey).toEqual([19, 99])
        expect(hits[0]).not.toHaveProperty("value")
        expect(hits[0]).not.toHaveProperty("blob")
    })

    it("scan direction rev returns highest keys first and applies limit from that end", async () => {
        let db = await openMemoryDb(schema)
        let col = db.collection<ResourceRow>("files")
        await col.putMany([row({ key: "a" }), row({ key: "b" }), row({ key: "c" }), row({ key: "d" })])
        let all = await col.scan("__pk", { direction: "rev", keysOnly: true })
        expect(all.map((h) => h.primaryKey)).toEqual(["d", "c", "b", "a"])
        let limited = await col.scan("__pk", { direction: "rev", keysOnly: true, limit: 2 })
        expect(limited.map((h) => h.primaryKey)).toEqual(["d", "c"])
        let fwd = await col.scan("__pk", { keysOnly: true, limit: 2 })
        expect(fwd.map((h) => h.primaryKey)).toEqual(["a", "b"])
        let bounded = await col.scan("__pk", { gte: "b", lt: "d", direction: "rev", keysOnly: true })
        expect(bounded.map((h) => h.primaryKey)).toEqual(["c", "b"])
    })

    it("nested transact throws", async () => {
        let db = await openMemoryDb(schema)
        await expect(
            db.transact(["files"], "rw", async (inner) => {
                await inner.transact(["files"], "rw", async () => undefined)
            }),
        ).rejects.toThrow()
    })

    it("outer transact from inside a transact throws nested, does not hang", async () => {
        let db = await openMemoryDb(schema)
        let result = await Promise.race([
            db
                .transact(["files"], "rw", async () => {
                    await db.transact(["files"], "rw", async () => undefined)
                })
                .then(
                    () => "ok" as const,
                    (err: unknown) => err,
                ),
            new Promise<"timeout">((resolve) => setTimeout(() => resolve("timeout"), 500)),
        ])
        expect(result).toBeInstanceOf(Error)
        expect((result as Error).message).toMatch(/nested transact/)
    })

    it("serializes concurrent transact", async () => {
        let db = await openMemoryDb(schema)
        let col = db.collection<ResourceRow>("files")
        let order: string[] = []
        let started!: () => void
        let startedP = new Promise<void>((resolve) => {
            started = resolve
        })
        let p1 = db.transact(["files"], "rw", async () => {
            order.push("start-1")
            started()
            await new Promise((r) => setTimeout(r, 20))
            await col.put(row({ key: "a" }))
            order.push("end-1")
        })
        await startedP
        let p2 = db.transact(["files"], "rw", async () => {
            order.push("start-2")
            await col.put(row({ key: "b" }))
            order.push("end-2")
        })
        await Promise.all([p1, p2])
        expect(order).toEqual(["start-1", "end-1", "start-2", "end-2"])
    })

    it("transact r rejects writes and allows reads", async () => {
        let db = await openMemoryDb(schema)
        let col = db.collection<ResourceRow>("files")
        await col.put(row({ key: "a" }))
        await db.transact(["files"], "r", async (tx) => {
            let inner = tx.collection<ResourceRow>("files")
            expect(await inner.get("a")).toEqual(row({ key: "a" }))
            await expect(inner.put(row({ key: "b" }))).rejects.toThrow(/read-only transact/)
            await expect(inner.putMany([row({ key: "c" })])).rejects.toThrow(/read-only transact/)
            await expect(inner.delete(["a"])).rejects.toThrow(/read-only transact/)
            await expect(inner.clear()).rejects.toThrow(/read-only transact/)
        })
        expect(await col.get("a")).toEqual(row({ key: "a" }))
        expect(await col.get("b")).toBeNull()
        await db.transact(["files"], "rw", async (tx) => {
            await tx.collection<ResourceRow>("files").put(row({ key: "b" }))
        })
        expect(await col.get("b")).toEqual(row({ key: "b" }))
    })

    it("outer put during read transact is allowed", async () => {
        let db = await openMemoryDb(schema)
        let started!: () => void
        let gate = new Promise<void>((r) => {
            started = r
        })
        let txP = db.transact(["files"], "r", async (tx) => {
            started()
            await tx.collection("files").get("a")
            await new Promise((r) => setTimeout(r, 20))
            return tx.collection("files").get("a")
        })
        await gate
        await db.collection("files").put({ key: "a", storedAt: 1, bytes: 0, meta: {} })
        await txP
        expect(await db.collection("files").get("a")).toMatchObject({ key: "a" })
    })

    it("callback collection rejects writes in read transact", async () => {
        let db = await openMemoryDb(schema)
        await expect(
            db.transact(["files"], "r", (tx) =>
                tx.collection("files").put({ key: "x", storedAt: 1, bytes: 0, meta: {} }),
            ),
        ).rejects.toThrow(/read-only/)
    })

    it("unknown collection / unknown index throws", async () => {
        let db = await openMemoryDb(schema)
        expect(() => db.collection("nope")).toThrow()
        let col = db.collection<ResourceRow>("files")
        await expect(col.scan("nope")).rejects.toThrow()
    })

    it("does not statically import node:async_hooks or node:module", () => {
        let src = readFileSync(join(here, "memory.ts"), "utf8")
        expect(src).not.toMatch(/node:async_hooks/)
        expect(src).not.toMatch(/node:module/)
    })

    it("flush() resolves", async () => {
        let db = await openMemoryDb(schema)
        let col = db.collection<ResourceRow>("files")
        await col.put(row({ key: "a" }), { flush: "batch" })
        await expect(db.flush()).resolves.toBeUndefined()
        expect(await col.get("a")).toEqual(row({ key: "a" }))
        await expect(db.close()).resolves.toBeUndefined()
    })

    it("flush rejects when signal is already aborted", async () => {
        let db = await openMemoryDb(schema)
        let signal = AbortSignal.abort()
        await expect(db.flush({ reason: "hidden", signal })).rejects.toMatchObject({ name: "AbortError" })
    })

    it("coerces a non-string primary key field to string", async () => {
        let db = await openMemoryDb(schema)
        let col = db.collection<ResourceRow>("files")
        await col.put({ key: 1, storedAt: 0, bytes: 0, meta: {} } as unknown as ResourceRow)
        expect(await col.get("1")).toEqual({ key: "1", storedAt: 0, bytes: 0, meta: {} })
    })

    it("does not alias put/get row objects", async () => {
        let db = await openMemoryDb(schema)
        let col = db.collection<ResourceRow>("files")
        let rec = row({ key: "a", storedAt: 1 })
        await col.put(rec)
        rec.storedAt = 99
        let got = await col.get("a")
        expect(got).toEqual(row({ key: "a", storedAt: 1 }))
        got!.storedAt = 42
        expect(await col.get("a")).toMatchObject({ storedAt: 1 })
        let many = await col.getMany(["a"])
        many[0]!.storedAt = 7
        expect(await col.get("a")).toMatchObject({ storedAt: 1 })
    })

    it("getAll and scan value hits do not alias stored rows", async () => {
        let db = await openMemoryDb(schema)
        let col = db.collection<ResourceRow>("files")
        await col.put(row({ key: "a", storedAt: 1 }))
        let all = await col.getAll()
        all[0]!.storedAt = 99
        expect(await col.get("a")).toMatchObject({ storedAt: 1 })
        let hits = await col.scan("by-evict")
        hits[0]!.value!.storedAt = 7
        expect(await col.get("a")).toMatchObject({ storedAt: 1 })
    })

    it("unique index rejects a second primary key and keeps the first row", async () => {
        let db = await openMemoryDb({
            name: "t",
            version: 1,
            collections: [
                {
                    name: "users",
                    keyPath: "id",
                    indexes: [{ name: "by-email", keyPath: "email", unique: true }],
                },
            ],
        })
        let col = db.collection<{ id: string; email: string }>("users")
        await col.put({ id: "1", email: "a@b.c" })
        await expect(col.put({ id: "2", email: "a@b.c" })).rejects.toThrow(/unique/)
        expect(await col.get("1")).toEqual({ id: "1", email: "a@b.c" })
        expect(await col.get("2")).toBeNull()
        await col.put({ id: "1", email: "c@d.e" })
        expect(await col.get("1")).toEqual({ id: "1", email: "c@d.e" })
    })
})
