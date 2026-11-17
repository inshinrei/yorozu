import { describe, expect, it } from "vitest"
import * as resourceCache from "./index"

describe("package barrel", () => {
    it("exports the cache, drop strategies, schema helpers, and L1 map", () => {
        expect(typeof resourceCache.createResourceCache).toBe("function")
        expect(typeof resourceCache.dropDelete.apply).toBe("function")
        expect(typeof resourceCache.dropStripBlob).toBe("function")
        expect(typeof resourceCache.resourceSchema).toBe("function")
        expect(typeof resourceCache.resourceCollectionDef).toBe("function")
        expect(resourceCache.BY_EVICT_INDEX).toBe("by-evict")
        expect(resourceCache.BY_EVICT_CLASS_INDEX).toBe("by-evict-class")
        expect(typeof resourceCache.BytesLruMap).toBe("function")
        expect(typeof resourceCache.listEvictItems).toBe("function")
    })

    it("does not export ledger, collection decorator, or byte-cap pickers", () => {
        expect("BlobBytesLedger" in resourceCache).toBe(false)
        expect("attachBytesLedger" in resourceCache).toBe(false)
        expect("pickOldestOverBytesCap" in resourceCache).toBe(false)
        expect("pickOldestOverBytesCapOrdered" in resourceCache).toBe(false)
    })
})
