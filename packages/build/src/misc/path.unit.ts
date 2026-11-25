import { describe, expect, it } from "vitest"
import { stripTrailingSlash } from "./path"

describe("stripTrailingSlash", () => {
    it("strips trailing forward slashes and backslashes", () => {
        expect(stripTrailingSlash("foo/")).toBe("foo")
        expect(stripTrailingSlash("foo\\")).toBe("foo")
        expect(stripTrailingSlash("foo\\\\")).toBe("foo")
        expect(stripTrailingSlash("foo")).toBe("foo")
    })
})
