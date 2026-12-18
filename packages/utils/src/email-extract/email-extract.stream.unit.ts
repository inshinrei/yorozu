import { describe, expect, it } from "vitest"
import { createEmailExtractor, EmailExtractError, extractEmails, extractEmailsFromString, sniffBytes } from "./index"
import type { ExtractResult } from "./index"

let rng =
    (seed: number): (() => number) =>
    () => {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff
        return seed / 0x7fffffff
    }

let sig = (r: ExtractResult): string =>
    JSON.stringify([
        r.emails.map((e) => [e.email, e.name ?? "", e.source.line, e.source.row ?? 0, e.occurrences]),
        r.invalid.map((i) => [i.text, i.reason]),
        r.stats.duplicates,
        r.stats.invalid,
    ])

let chunked = (text: string, sizes: () => number, format: "txt" | "csv" | "vcf" | "eml" | "html"): ExtractResult => {
    let ex = createEmailExtractor({ format })
    for (let i = 0; i < text.length; ) {
        let n = Math.max(1, Math.floor(sizes()))
        ex.push(text.slice(i, i + n))
        i += n
    }
    return ex.finish()
}

const SAMPLES: Record<"txt" | "csv" | "vcf" | "eml" | "html", string> = {
    txt: 'Ada <ada@math.org>, "Byron, G" <gb@poet.uk>;\r\nmailto:m@x.io?s=1 a..b@x.com icon@2x.png\u2028o\'b@x.ie A@X.COM a@x.com «q@x.jp» taro＠example.jp\n',
    csv: 'name;email;note\r\n"Smith; Ann";ann@x.com;"a@b.com\nnext"\r\n"Q ""q""";q@x.com;\r\nBo;bo@x.com;\r\n',
    vcf: "BEGIN:VCARD\r\nFN:Vee\r\n  One\r\nEMAIL:v1@x.com\r\nEND:VCARD\r\nBEGIN:VCARD\r\nN:Two;Vee;;;\r\nEMAIL:v2@x.com\r\nEND:VCARD\r\n",
    eml: 'From: "Al" <al@x.com>\r\nTo: b@x.com,\r\n  "Cee" <c@x.com>\r\nMessage-ID: <1@x.com>\r\n\r\nbody d@x.com\r\n',
    html: '<a href="mailto:h%40x.com">h&#64;x.com</a> k&commat;x&period;com Ann &lt;ann&#x40;x.com&gt;',
}

describe("email-extract: chunk boundaries", () => {
    for (let format of Object.keys(SAMPLES) as Array<keyof typeof SAMPLES>) {
        it(`${format}: every split point gives the same result as one string`, () => {
            let text = SAMPLES[format].repeat(3)
            let whole = sig(extractEmailsFromString(text, { format }))
            for (let cut = 1; cut < text.length; cut++) {
                let ex = createEmailExtractor({ format })
                ex.push(text.slice(0, cut))
                ex.push(text.slice(cut))
                expect(sig(ex.finish()), `cut at ${cut}`).toBe(whole)
            }
        })

        it(`${format}: random chunk sizes (1–64) give the same result`, () => {
            let text = SAMPLES[format].repeat(20)
            let whole = sig(extractEmailsFromString(text, { format }))
            let r = rng(7)
            for (let run = 0; run < 40; run++) expect(sig(chunked(text, () => 1 + r() * 64, format))).toBe(whole)
        })
    }

    it("one character at a time", () => {
        let text = SAMPLES.txt.repeat(4)
        expect(sig(chunked(text, () => 1, "txt"))).toBe(sig(extractEmailsFromString(text, { format: "txt" })))
    })

    it("auto format waits for 4 KiB before choosing", () => {
        let ex = createEmailExtractor()
        expect(ex.push("BEGIN:VCARD\nEMAIL:a@x.com\nEND:VCARD\n")).toEqual([])
        expect(ex.format).toBeNull()
        let r = ex.finish()
        expect(r.stats.format).toBe("vcf")
        expect(r.emails.length).toBe(1)
    })
})

describe("email-extract: inputs", () => {
    let text = Array.from({ length: 3000 }, (_, i) => `User ${i} <user${i}@example.com>`).join("\n")

    it("Blob, bytes, ArrayBuffer and ReadableStream match the string result", async () => {
        let base = sig(extractEmailsFromString(text, { format: "txt" }))
        let bytes = new TextEncoder().encode(text)
        expect(sig(await extractEmails(new Blob([text]), { format: "txt", chunkSize: 1000 }))).toBe(base)
        expect(sig(await extractEmails(bytes, { format: "txt", chunkSize: 333 }))).toBe(base)
        expect(sig(await extractEmails(bytes.buffer, { format: "txt" }))).toBe(base)
        let stream = new Blob([bytes]).stream()
        expect(sig(await extractEmails(stream, { format: "txt" }))).toBe(base)
        expect(sig(await extractEmails(text, { format: "txt", chunkSize: 4096 }))).toBe(base)
    })

    it("decodes UTF-8 split inside a multi-byte character", async () => {
        let s = "Имя Фамилия <a@пример.рф>\n".repeat(500)
        let r = await extractEmails(new TextEncoder().encode(s), { format: "txt", chunkSize: 7 })
        expect(r.emails.map((e) => [e.email, e.name])).toEqual([["a@пример.рф", "Имя Фамилия"]])
        expect(r.duplicates).toBe(499)
    })

    it("UTF-16 LE and BE with BOM, UTF-16 LE without BOM, UTF-8 BOM", async () => {
        let s = "a@x.com, b@x.com"
        let le = new Uint8Array(2 + s.length * 2)
        let be = new Uint8Array(2 + s.length * 2)
        le.set([0xff, 0xfe])
        be.set([0xfe, 0xff])
        for (let i = 0; i < s.length; i++) {
            le[2 + i * 2] = s.charCodeAt(i)
            be[3 + i * 2] = s.charCodeAt(i)
        }
        expect((await extractEmails(le)).emails.length).toBe(2)
        expect((await extractEmails(be)).emails.length).toBe(2)
        expect((await extractEmails(le.subarray(2))).stats.encoding).toBe("utf-16le")
        let bom8 = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode(s)])
        expect((await extractEmails(bom8)).emails.map((e) => e.email)).toEqual(["a@x.com", "b@x.com"])
    })

    it("rejects binary fast with a named kind", async () => {
        let zip = new Uint8Array([0x50, 0x4b, 3, 4, ...new TextEncoder().encode("xl/workbook.xml")])
        await expect(extractEmails(zip)).rejects.toMatchObject({ code: "unsupported-format", detected: "xlsx" })
        await expect(extractEmails(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]))).rejects.toMatchObject({
            detected: "pdf",
        })
        await expect(extractEmails(new Uint8Array([1, 0, 2, 0, 0, 0, 9, 0, 0, 5]))).rejects.toBeInstanceOf(
            EmailExtractError,
        )
        expect(sniffBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]))).toEqual({
            kind: "binary",
            detected: "image",
        })
    })

    it("rejects inputs over maxBytes before reading", async () => {
        await expect(extractEmails(new Blob(["a@x.com ".repeat(100)]), { maxBytes: 100 })).rejects.toMatchObject({
            code: "too-large",
        })
    })

    it("states a small limit in bytes and kilobytes", async () => {
        await expect(extractEmails(new Uint8Array(15), { maxBytes: 4 })).rejects.toThrow(
            "Input is 15 B; the limit is 4 B.",
        )
        await expect(extractEmails(new Uint8Array(2000), { maxBytes: 1500 })).rejects.toThrow(
            "Input is 2 KB; the limit is 1.5 KB.",
        )
    })

    it("abort rejects with the signal reason", async () => {
        let ctl = new AbortController()
        let p = extractEmails(new Blob([text.repeat(20)]), {
            chunkSize: 1024,
            signal: ctl.signal,
            onProgress: (pr) => {
                if (pr.loaded > 4096) ctl.abort(new Error("stop"))
            },
        })
        await expect(p).rejects.toThrow("stop")
    })

    it("progress is monotonic and ends at total", async () => {
        let seen: Array<number> = []
        let blob = new Blob([text])
        await extractEmails(blob, { chunkSize: 4096, onProgress: (p) => seen.push(p.loaded) })
        expect(seen.length).toBeGreaterThan(1)
        expect([...seen].sort((a, b) => a - b)).toEqual(seen)
        expect(seen.at(-1)).toBe(blob.size)
    })

    it("limit stops reading early", async () => {
        let r = await extractEmails(new Blob([text]), { limit: 10, chunkSize: 512 })
        expect(r.emails.length).toBe(10)
        expect(r.stats.truncated).toBe(true)
        expect(r.stats.bytes).toBeLessThan(new Blob([text]).size)
    })

    it("empty input", async () => {
        expect((await extractEmails(new Blob([]))).emails).toEqual([])
        expect(extractEmailsFromString("").emails).toEqual([])
    })
})
