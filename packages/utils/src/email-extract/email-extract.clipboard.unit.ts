import { describe, expect, it } from "vitest"
import { extractEmailsFromClipboard, extractEmailsFromString, readClipboardSource } from "./index"
import type { ClipboardDataLike } from "./index"

function clip(data: Record<string, string>, files: Array<Blob & { name?: string }> = []): ClipboardDataLike {
    return {
        getData: (type) => data[type] ?? "",
        files,
        items: files.map((file) => ({ kind: "file", getAsFile: () => file })),
    }
}

const emails = (r: { emails: Array<{ email: string }> }) => r.emails.map((e) => e.email)

describe("plain text paste", () => {
    it("reads a single address", async () => {
        let r = await extractEmailsFromClipboard(clip({ "text/plain": "ann@example.com" }))
        expect(r.source).toBe("text")
        expect(emails(r)).toEqual(["ann@example.com"])
    })
    it("reads comma, semicolon, space and newline separated lists", async () => {
        let r = await extractEmailsFromClipboard(
            clip({ "text/plain": "a@example.com, b@example.org; c@example.net d@example.dev\ne@example.io" }),
        )
        expect(emails(r)).toEqual(["a@example.com", "b@example.org", "c@example.net", "d@example.dev", "e@example.io"])
    })
    it("keeps display names from Name <email>", () => {
        let r = extractEmailsFromString('"Doe, Ann" <ann@example.com>, Bob <bob@example.org>')
        expect(r.emails.map((e) => e.name)).toEqual(["Doe, Ann", "Bob"])
    })
    it("reads a spreadsheet copy (tab separated with a header)", async () => {
        let r = await extractEmailsFromClipboard(
            clip({ "text/plain": "Name\tEmail\nAnn\tann@example.com\nBob\tbob@example.org" }),
        )
        expect(emails(r)).toEqual(["ann@example.com", "bob@example.org"])
        expect(r.emails[0].name).toBe("Ann")
    })
    it("reads messy copied text and counts duplicates", async () => {
        let text =
            "From: Ann <ann@example.com>\n  to bob@example.org, cc: ANN@example.com ... (carol@example.net)\n- dan@example.org"
        let r = await extractEmailsFromClipboard(clip({ "text/plain": text }))
        expect(emails(r)).toEqual(["ann@example.com", "bob@example.org", "carol@example.net", "dan@example.org"])
        expect(r.stats.duplicates).toBe(1)
    })
    it("returns an empty result for text without addresses", async () => {
        let r = await extractEmailsFromClipboard(clip({ "text/plain": "just some notes" }))
        expect(r.source).toBe("text")
        expect(r.emails).toEqual([])
    })
    it("returns an empty result for an empty clipboard or null", async () => {
        expect((await extractEmailsFromClipboard(clip({}))).source).toBe("empty")
        expect((await extractEmailsFromClipboard(null)).emails).toEqual([])
    })
})

describe("html clipboard", () => {
    it("falls back to text/html when the plain text lost the address", async () => {
        let r = await extractEmailsFromClipboard(
            clip({ "text/plain": "Rich Person", "text/html": '<a href="mailto:rich@example.com">Rich Person</a>' }),
        )
        expect(r.source).toBe("html")
        expect(emails(r)).toEqual(["rich@example.com"])
        expect(r.stats.format).toBe("html")
    })
    it("prefers plain text when it has the address", () => {
        let s = readClipboardSource(clip({ "text/plain": "ann@example.com", "text/html": "<b>ann@example.com</b>" }))
        expect(s.kind).toBe("text")
    })
    it("reads an HTML fragment with entities", async () => {
        let r = await extractEmailsFromClipboard(
            clip({ "text/html": "<!--StartFragment--><p>Ann &lt;ann@example.com&gt;</p><!--EndFragment-->" }),
        )
        expect(emails(r)).toEqual(["ann@example.com"])
    })
})

describe("pasted files", () => {
    it("reads a pasted file before any text", async () => {
        let file = Object.assign(new Blob(["name,email\nAnn,filed@example.com\n"], { type: "text/csv" }), {
            name: "list.csv",
        })
        let r = await extractEmailsFromClipboard(clip({ "text/plain": "list.csv" }, [file]))
        expect(r.source).toBe("file")
        expect(r.fileName).toBe("list.csv")
        expect(emails(r)).toEqual(["filed@example.com"])
    })
    it("reads files exposed only through items", () => {
        let file = Object.assign(new Blob(["x@example.com"]), { name: "x.txt" })
        let s = readClipboardSource({ getData: () => "", items: [{ kind: "file", getAsFile: () => file }] })
        expect(s.kind).toBe("file")
    })
})

describe("image next to text", () => {
    let png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10])
    it("reads the address when the file is an image", async () => {
        let file = Object.assign(new Blob([png], { type: "image/png" }), { name: "image.png" })
        let data = clip({ "text/plain": "ada@example.com" }, [file])
        expect(readClipboardSource(data).kind).toBe("text")
        let r = await extractEmailsFromClipboard(data)
        expect(r.source).toBe("text")
        expect(emails(r)).toEqual(["ada@example.com"])
    })
    it("reads a mailto link when the plain text has no address", async () => {
        let file = Object.assign(new Blob([png], { type: "image/png" }), { name: "image.png" })
        let data = clip({ "text/html": '<a href="mailto:ada@example.com">Ada</a>' }, [file])
        expect(readClipboardSource(data).kind).toBe("html")
        let r = await extractEmailsFromClipboard(data)
        expect(r.source).toBe("html")
        expect(emails(r)).toEqual(["ada@example.com"])
    })
    it("keeps the image error when the text has no address", async () => {
        let file = Object.assign(new Blob([png], { type: "image/png" }), { name: "image.png" })
        await expect(extractEmailsFromClipboard(clip({ "text/plain": "a photo" }, [file]))).rejects.toMatchObject({
            code: "unsupported-format",
            detected: "image",
        })
    })
    it("falls back after sniffing an image that has no type or name", async () => {
        let file = new Blob([png])
        let data = clip({ "text/plain": "ada@example.com" }, [file])
        expect(readClipboardSource(data).kind).toBe("file")
        let r = await extractEmailsFromClipboard(data)
        expect(r.source).toBe("text")
        expect(emails(r)).toEqual(["ada@example.com"])
    })
})

describe("options", () => {
    it("passes options through", async () => {
        let r = await extractEmailsFromClipboard(clip({ "text/plain": "a@example.com b@other.org" }), {
            template: "*@example.com",
        })
        expect(emails(r)).toEqual(["a@example.com"])
        expect(r.stats.filtered).toBe(1)
    })
})
