import { afterEach, describe, expect, it, vi } from "vitest"
import { openMemoryDb } from "@yorozu/db"
import { createTestLog, type TestLog } from "@yorozu/log"
import { BytesLruMap } from "./bytes-lru-map"
import { createResourceCache } from "./cache"
import { dropDelete, dropStripBlob, type DropReason } from "./drop"
import { resourceSchema, type ResourceRow } from "./row"

const STORY_MSGS: ReadonlySet<string> = new Set(["start", "skip", "retry", "done", "never-happen"])

function story(log: TestLog): string[] {
    return log
        .collect()
        .map((r) => (r.level === "error" ? "error" : r.msg))
        .filter((m) => m === "error" || STORY_MSGS.has(m))
}

function blobOf(n: number): Blob {
    return new Blob([new Uint8Array(n)])
}

async function filesCol() {
    let db = await openMemoryDb(resourceSchema("t", ["files"]))
    return db.collection<ResourceRow>("files")
}

afterEach(() => {
    vi.restoreAllMocks()
})

describe("createResourceCache", () => {
    it("under cap uses getBytesTotal only and does not scan on evict(bytes)", async () => {
        let col = await filesCol()
        let scan = vi.spyOn(col, "scan")
        let cache = createResourceCache({
            collection: col,
            drop: dropStripBlob(),
            caps: { maxBytes: 1000 },
        })
        await cache.put({ key: "a", storedAt: Date.now(), blob: blobOf(10), meta: {} })
        scan.mockClear()
        await cache.evict("bytes")
        expect(scan).not.toHaveBeenCalled()
        expect(await cache.getBytesTotal()).toBe(10)
    })

    it("over cap + strip removes the oldest blob and keeps the meta row", async () => {
        let col = await filesCol()
        let cache = createResourceCache({
            collection: col,
            drop: dropStripBlob(),
            caps: { maxBytes: 10 },
        })
        await cache.put({ key: "old", storedAt: 1, blob: blobOf(10), meta: { i: 1 } })
        await cache.put({ key: "new", storedAt: 2, blob: blobOf(10), meta: { i: 2 } })
        let old = await col.get("old")
        expect(old).toMatchObject({ key: "old", storedAt: 1, bytes: 0, meta: { i: 1 } })
        expect(old?.blob).toBeUndefined()
        let neu = await col.get("new")
        expect(neu?.blob).toBeTruthy()
        expect(neu?.bytes).toBe(10)
        expect(await cache.getBytesTotal()).toBe(10)
    })

    it("over cap + delete removes the oldest row", async () => {
        let col = await filesCol()
        let cache = createResourceCache({
            collection: col,
            drop: dropDelete,
            caps: { maxBytes: 10 },
        })
        await cache.put({ key: "old", storedAt: 1, blob: blobOf(10), meta: {} })
        await cache.put({ key: "new", storedAt: 2, blob: blobOf(10), meta: {} })
        expect(await col.get("old")).toBeNull()
        expect(await col.get("new")).not.toBeNull()
        expect(await col.count()).toBe(1)
    })

    it("TTL scans by-evict keysOnly with lt cutoff then drops", async () => {
        let now = 1_700_000_000_000
        vi.spyOn(Date, "now").mockReturnValue(now)
        let col = await filesCol()
        let scan = vi.spyOn(col, "scan")
        let cache = createResourceCache({
            collection: col,
            drop: dropDelete,
            caps: { maxAgeMs: 1000 },
        })
        await cache.put({ key: "old", storedAt: now - 5000, blob: blobOf(1), meta: {} })
        await cache.put({ key: "keep", storedAt: now - 100, blob: blobOf(1), meta: {} })
        scan.mockClear()
        await cache.evict("meta")
        expect(scan).toHaveBeenCalledWith("by-evict", { keysOnly: true, lt: [now - 1000] })
        expect(await col.get("old")).toBeNull()
        expect(await col.get("keep")).not.toBeNull()
    })

    it("count cap drops extra oldest rows", async () => {
        let col = await filesCol()
        let cache = createResourceCache({
            collection: col,
            drop: dropDelete,
            caps: { maxEntries: 2 },
        })
        await cache.put({ key: "a", storedAt: 1, blob: blobOf(1), meta: {} })
        await cache.put({ key: "b", storedAt: 2, blob: blobOf(1), meta: {} })
        await cache.put({ key: "c", storedAt: 3, blob: blobOf(1), meta: {} })
        expect(await col.count()).toBe(3)
        await cache.evict("meta")
        expect(await col.get("a")).toBeNull()
        expect(await col.get("b")).not.toBeNull()
        expect(await col.get("c")).not.toBeNull()
        expect(await col.count()).toBe(2)
    })

    it("count eviction scans by-evict keysOnly with limit extra", async () => {
        let col = await filesCol()
        let scan = vi.spyOn(col, "scan")
        let cache = createResourceCache({
            collection: col,
            drop: dropDelete,
            caps: { maxEntries: 2 },
        })
        await cache.put({ key: "a", storedAt: 1, blob: blobOf(1), meta: {} })
        await cache.put({ key: "b", storedAt: 2, blob: blobOf(1), meta: {} })
        await cache.put({ key: "c", storedAt: 3, blob: blobOf(1), meta: {} })
        scan.mockClear()
        await cache.evict("meta")
        expect(scan).toHaveBeenCalledWith("by-evict", { keysOnly: true, limit: 1 })
        expect(await col.count()).toBe(2)
        expect(await col.get("a")).toBeNull()
    })

    it("get miss populates L1 so the second get does not hit the collection", async () => {
        let col = await filesCol()
        let l1 = new BytesLruMap<string, ResourceRow>({ maxBytes: 1000, sizeOf: (r) => r.bytes })
        let cache = createResourceCache({ collection: col, drop: dropDelete, l1 })
        await col.put({ key: "a", storedAt: 1, bytes: 4, blob: blobOf(4), meta: {} })
        let get = vi.spyOn(col, "get")
        expect((await cache.get("a"))?.key).toBe("a")
        expect(get).toHaveBeenCalledTimes(1)
        get.mockClear()
        expect((await cache.get("a"))?.key).toBe("a")
        expect(get).not.toHaveBeenCalled()
        expect(cache.peekL1("a")?.bytes).toBe(4)
    })

    it("put of a blob larger than maxBytes does not call collection.put", async () => {
        let col = await filesCol()
        let put = vi.spyOn(col, "put")
        let cache = createResourceCache({
            collection: col,
            drop: dropDelete,
            caps: { maxBytes: 5 },
        })
        await cache.put({ key: "huge", storedAt: 1, blob: blobOf(10), meta: {} })
        expect(put).not.toHaveBeenCalled()
        expect(await col.get("huge")).toBeNull()
        expect(await cache.get("huge")).toBeNull()
    })

    it("setCaps shrink trims immediately", async () => {
        let col = await filesCol()
        let cache = createResourceCache({
            collection: col,
            drop: dropDelete,
            caps: { maxBytes: 100 },
        })
        await cache.put({ key: "old", storedAt: 1, blob: blobOf(10), meta: {} })
        await cache.put({ key: "new", storedAt: 2, blob: blobOf(10), meta: {} })
        expect(await col.count()).toBe(2)
        await cache.setCaps({ maxBytes: 10 })
        expect(await col.get("old")).toBeNull()
        expect(await col.get("new")).not.toBeNull()
        expect(await cache.getBytesTotal()).toBe(10)
    })

    it("fires L1 onEvict and onDropped on bytes drop", async () => {
        let col = await filesCol()
        let evicted: string[] = []
        let dropped: Array<{ keys: string[]; reason: DropReason }> = []
        let l1 = new BytesLruMap<string, ResourceRow>({
            maxBytes: 1000,
            maxEntries: 1,
            sizeOf: (r) => r.bytes,
            onEvict: (key) => {
                evicted.push(key)
            },
        })
        let cache = createResourceCache({
            collection: col,
            drop: dropDelete,
            caps: { maxBytes: 15 },
            l1,
            onDropped: (keys, reason) => {
                dropped.push({ keys, reason })
            },
        })
        await cache.put({ key: "old", storedAt: 1, blob: blobOf(10), meta: {} })
        await cache.put({ key: "new", storedAt: 2, blob: blobOf(10), meta: {} })
        expect(dropped).toEqual([{ keys: ["old"], reason: "bytes" }])
        expect(evicted).toEqual(["old"])
        expect(cache.peekL1("old")).toBeUndefined()
        expect(cache.peekL1("new")?.key).toBe("new")
    })

    it("evictMetaEveryNPuts: 1 runs TTL/count after put", async () => {
        let now = 1_700_000_000_000
        vi.spyOn(Date, "now").mockReturnValue(now)
        let col = await filesCol()
        let scan = vi.spyOn(col, "scan")
        let cache = createResourceCache({
            collection: col,
            drop: dropDelete,
            caps: { maxAgeMs: 1000, maxEntries: 1 },
            evictMetaEveryNPuts: 1,
        })
        await cache.put({ key: "keep", storedAt: now, blob: blobOf(1), meta: {} })
        await cache.put({ key: "old", storedAt: now - 10_000, blob: blobOf(1), meta: {} })
        expect(scan).toHaveBeenCalledWith("by-evict", { keysOnly: true, lt: [now - 1000] })
        expect(await col.get("old")).toBeNull()
        expect(await col.get("keep")).not.toBeNull()
        expect(await col.count()).toBe(1)
    })

    it("bytes trim logs skip under cap and start/done when trimming", async () => {
        let col = await filesCol()
        let raw = createTestLog("yorozu-resource-cache", "evict")
        let cache = createResourceCache({
            collection: col,
            drop: dropDelete,
            caps: { maxBytes: 15 },
            log: raw,
        })
        await cache.put({ key: "old", storedAt: 1, blob: blobOf(10), meta: {} })
        await cache.put({ key: "new", storedAt: 2, blob: blobOf(10), meta: {} })
        expect(story(raw)).toEqual(["skip", "start", "done"])
        expect(await col.get("old")).toBeNull()
    })

    it("get prefers L1 then collection; delete and clear drop both", async () => {
        let col = await filesCol()
        let l1 = new BytesLruMap<string, ResourceRow>({
            maxBytes: 1000,
            sizeOf: (r) => r.bytes,
        })
        let cache = createResourceCache({
            collection: col,
            drop: dropDelete,
            l1,
        })
        await cache.put({ key: "a", storedAt: 1, blob: blobOf(4), meta: {} })
        let get = vi.spyOn(col, "get")
        expect((await cache.get("a"))?.key).toBe("a")
        expect(get).not.toHaveBeenCalled()
        expect(cache.peekL1("a")?.bytes).toBe(4)

        await cache.delete(["a"])
        expect(await cache.get("a")).toBeNull()
        expect(cache.peekL1("a")).toBeUndefined()

        await cache.put({ key: "b", storedAt: 2, blob: blobOf(2), meta: {} })
        await cache.clear()
        expect(await col.count()).toBe(0)
        expect(cache.peekL1("b")).toBeUndefined()
        expect(await cache.getBytesTotal()).toBe(0)
    })

    it("get does not fill L1 after a concurrent delete of that key", async () => {
        let col = await filesCol()
        let l1 = new BytesLruMap<string, ResourceRow>({
            maxBytes: 1000,
            sizeOf: (r) => r.bytes,
        })
        let cache = createResourceCache({
            collection: col,
            drop: dropDelete,
            l1,
        })
        await col.put({ key: "a", storedAt: 1, bytes: 4, blob: blobOf(4), meta: {} })
        let stale = await col.get("a")
        let origGet = col.get.bind(col)

        let release!: () => void
        let gate = new Promise<void>((resolve) => {
            release = resolve
        })
        let staleOnce = true
        vi.spyOn(col, "get").mockImplementation(async (key: string) => {
            await gate
            if (staleOnce) {
                staleOnce = false
                return stale
            }
            return origGet(key)
        })

        let pending = cache.get("a")
        await cache.delete(["a"])
        release()
        expect(await pending).toBeNull()
        expect(cache.peekL1("a")).toBeUndefined()
        vi.mocked(col.get).mockRestore()
        expect(await cache.get("a")).toBeNull()
    })

    it("peekL1 does not promote L1 eviction order", async () => {
        let col = await filesCol()
        let l1 = new BytesLruMap<string, ResourceRow>({
            maxBytes: 100,
            maxEntries: 2,
            sizeOf: (r) => r.bytes || 1,
        })
        let cache = createResourceCache({
            collection: col,
            drop: dropDelete,
            l1,
        })
        await cache.put({ key: "a", storedAt: 1, blob: blobOf(1), meta: {} })
        await cache.put({ key: "b", storedAt: 2, blob: blobOf(1), meta: {} })
        expect(cache.peekL1("a")?.key).toBe("a")
        await cache.put({ key: "c", storedAt: 3, blob: blobOf(1), meta: {} })
        expect(cache.peekL1("a")).toBeUndefined()
        expect(cache.peekL1("b")?.key).toBe("b")
        expect(cache.peekL1("c")?.key).toBe("c")
    })

    it("preferDrop drops thumbs before same-age originals on bytes trim", async () => {
        let col = await filesCol()
        let cache = createResourceCache({
            collection: col,
            drop: dropDelete,
            caps: { maxBytes: 10 },
            preferDrop: ["thumb"],
        })
        await cache.put({ key: "orig", storedAt: 1, blob: blobOf(10), class: "original", meta: {} })
        await cache.put({ key: "thumb", storedAt: 2, blob: blobOf(10), class: "thumb", meta: {} })
        expect(await col.get("thumb")).toBeNull()
        expect(await col.get("orig")).not.toBeNull()
    })

    it("preferDrop bytes trim scans keysOnly and does not pass includeClass as values", async () => {
        let col = await filesCol()
        let scan = vi.spyOn(col, "scan")
        let cache = createResourceCache({
            collection: col,
            drop: dropDelete,
            caps: { maxBytes: 10 },
            preferDrop: ["thumb"],
        })
        await cache.put({ key: "orig", storedAt: 1, blob: blobOf(10), class: "original", meta: {} })
        scan.mockClear()
        await cache.put({ key: "thumb", storedAt: 2, blob: blobOf(10), class: "thumb", meta: {} })
        expect(scan.mock.calls.some((c) => c[1]?.keysOnly === false)).toBe(false)
        expect(scan).toHaveBeenCalledWith("by-evict", expect.objectContaining({ keysOnly: true }))
        expect(scan).toHaveBeenCalledWith("by-evict-class", expect.objectContaining({ keysOnly: true }))
        expect(await col.get("thumb")).toBeNull()
        expect(await col.get("orig")).not.toBeNull()
    })

    it("without preferDrop, oldest storedAt still wins even if it is original", async () => {
        let col = await filesCol()
        let cache = createResourceCache({
            collection: col,
            drop: dropDelete,
            caps: { maxBytes: 10 },
        })
        await cache.put({ key: "orig", storedAt: 1, blob: blobOf(10), class: "original", meta: {} })
        await cache.put({ key: "thumb", storedAt: 2, blob: blobOf(10), class: "thumb", meta: {} })
        expect(await col.get("orig")).toBeNull()
        expect(await col.get("thumb")).not.toBeNull()
    })

    it("put larger than maxBytes deletes the previous row", async () => {
        let col = await filesCol()
        let cache = createResourceCache({
            collection: col,
            drop: dropDelete,
            caps: { maxBytes: 5 },
        })
        await cache.put({ key: "a", storedAt: 1, blob: blobOf(4), meta: {} })
        await cache.put({ key: "a", storedAt: 2, blob: blobOf(10), meta: {} })
        expect(await cache.get("a")).toBeNull()
        expect(await col.get("a")).toBeNull()
    })

    it("drops the previous L1 value when the replacement does not fit", async () => {
        let col = await filesCol()
        let l1 = new BytesLruMap<string, ResourceRow>({ maxBytes: 5, sizeOf: (row) => row.bytes })
        let cache = createResourceCache({
            collection: col,
            drop: dropDelete,
            l1,
            caps: { maxBytes: 100 },
        })
        await cache.put({ key: "a", storedAt: 1, blob: blobOf(4), meta: {} })
        expect(cache.peekL1("a")?.bytes).toBe(4)
        await cache.put({ key: "a", storedAt: 2, blob: blobOf(9), meta: {} })
        expect(cache.peekL1("a")).toBeUndefined()
        expect((await cache.get("a"))?.bytes).toBe(9)
        expect((await col.get("a"))?.bytes).toBe(9)
    })
})
