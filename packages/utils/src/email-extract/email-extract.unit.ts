import { describe, expect, it } from "vitest"
import { compileEmailTemplate, detectFormat, extractEmailsFromString, guessDelimiter, wildcardMatch } from "./index"
import type { ExtractEmailsOptions } from "./index"

type Opts = Omit<ExtractEmailsOptions, "signal" | "onProgress">
let emails = (text: string, options: Opts = {}): Array<string> =>
    extractEmailsFromString(text, options).emails.map((e) => e.email)
let reasons = (text: string, options: Opts = {}): Array<string> =>
    extractEmailsFromString(text, options).invalid.map((i) => i.reason)

describe("email-extract: delimiters", () => {
    it("splits on spaces, commas, semicolons, tabs and every line break kind", () => {
        let text =
            "a@x.com b@x.com,c@x.com;d@x.com\te@x.com\r\nf@x.com\rg@x.com\nh@x.com\u2028i@x.com\u2029j@x.com\u0085k@x.com"
        expect(emails(text, { format: "txt" })).toEqual(
            ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k"].map((l) => l + "@x.com"),
        )
    })

    it("counts lines for CRLF, CR, LF, NEL, U+2028 and U+2029", () => {
        let r = extractEmailsFromString("a@x.com\r\nb@x.com\rc@x.com\nd@x.com\u2028e@x.com\u2029f@x.com\u0085g@x.com", {
            format: "txt",
        })
        expect(r.emails.map((e) => e.source.line)).toEqual([1, 2, 3, 4, 5, 6, 7])
    })

    it("handles runs of mixed separators and empty entries", () => {
        expect(emails(" ,, ;\n\n a@x.com ,;, \t b@x.com ,,,", { format: "txt" })).toEqual(["a@x.com", "b@x.com"])
    })

    it("treats non-ASCII spaces, guillemets, curly quotes and CJK punctuation as breaks", () => {
        expect(
            emails("«a@x.com» “b@x.com” c@x.com\u00a0d@x.com、e@x.com。 f@x.com，g@x.com", { format: "txt" }),
        ).toEqual(["a", "b", "c", "d", "e", "f", "g"].map((l) => l + "@x.com"))
    })

    it("reads fullwidth ＠", () => {
        expect(emails("taro＠example.jp")).toEqual(["taro@example.jp"])
    })
})

describe("email-extract: wrappers and names", () => {
    it("reads angle-bracket forms with names, quoted names with commas", () => {
        let r = extractEmailsFromString('Ada Lovelace <ada@math.org>, "Byron, George" <gb@poet.uk>; <solo@x.com>', {
            format: "txt",
        })
        expect(r.emails.map((e) => [e.email, e.name])).toEqual([
            ["ada@math.org", "Ada Lovelace"],
            ["gb@poet.uk", "Byron, George"],
            ["solo@x.com", undefined],
        ])
    })

    it("strips mailto:, query strings, quotes, apostrophes and trailing punctuation", () => {
        expect(
            emails("mailto:m@x.io?subject=hi 'q@x.com' (p@x.com). Mail z@x.com! ok y@x.com... [w@x.com]", {
                format: "txt",
            }),
        ).toEqual(["m@x.io", "q@x.com", "p@x.com", "z@x.com", "y@x.com", "w@x.com"])
    })

    it("keeps apostrophes inside a local part", () => {
        expect(emails("o'brien@x.ie")).toEqual(["o'brien@x.ie"])
    })
})

describe("email-extract: validation", () => {
    it("rejects with a reason", () => {
        let text = [
            "a..b@x.com",
            ".a@x.com",
            "a.@x.com",
            "x@y",
            "react@18.2.0",
            "icon@2x.png",
            "a@-x.com",
            "a@x-.com",
            "a@x..com",
            "@x.com",
            "a@",
            "josé@x.com",
            "a@[1.2.3.4]",
        ].join(" ")
        expect(reasons(text, { format: "txt" })).toEqual([
            "local-dots",
            "local-dots",
            "local-dots",
            "tld",
            "tld",
            "asset-name",
            "domain-label",
            "domain-label",
            "domain-label",
            "local-empty",
            "domain-empty",
            "local-unicode",
            "domain-literal",
        ])
    })

    it("enforces 64 / 253 / 254 limits", () => {
        expect(reasons("x".repeat(65) + "@x.com")).toEqual(["local-too-long"])
        expect(reasons("a@" + "b".repeat(64) + ".com")).toEqual(["domain-label"])
        let long = "a@" + Array.from({ length: 5 }, () => "b".repeat(60)).join(".") + ".com"
        expect(reasons(long)).toEqual(["domain-too-long"])
        let edge = "x".repeat(64) + "@" + Array.from({ length: 5 }, () => "b".repeat(40)).join(".") + ".com"
        expect(reasons(edge)).toEqual(["too-long"])
    })

    it("accepts IDN domains and xn-- TLDs and lowercases the domain", () => {
        let r = extractEmailsFromString("Mail@Пример.РФ a@b.XN--P1AI")
        expect(r.emails.map((e) => e.email)).toEqual(["Mail@пример.рф", "a@b.xn--p1ai"])
        expect(r.emails[0].key).toBe("mail@xn--e1afmkfd.xn--p1ai")
    })

    it("reports a@b@c as multiple-at", () => {
        expect(reasons("a@b@c.com")).toContain("multiple-at")
        expect(emails("a@b@c.com")).toEqual([])
    })

    it("quoted local parts are off by default and opt-in", () => {
        expect(reasons('"john doe"@x.com')).toEqual(["quoted-local"])
        expect(emails('"john doe"@x.com', { template: { quotedLocal: true } })).toEqual(['"john doe"@x.com'])
    })

    it("rfc and unicode syntaxes widen the local part", () => {
        expect(emails("a!b@x.com")).toEqual(["b@x.com"])
        expect(emails("a!b@x.com", { template: "rfc" })).toEqual(["a!b@x.com"])
        expect(emails("josé@x.com", { template: "unicode" })).toEqual(["josé@x.com"])
    })
})

describe("email-extract: dedupe", () => {
    it("dedupes case-insensitively by default and counts occurrences", () => {
        let r = extractEmailsFromString("A@X.com a@x.com a@x.COM b@x.com")
        expect(r.emails.map((e) => [e.email, e.occurrences])).toEqual([
            ["A@x.com", 3],
            ["b@x.com", 1],
        ])
        expect(r.duplicates).toBe(2)
    })

    it("keeps case of local part as a separate key when asked, folds plus tags when asked", () => {
        expect(emails("A@x.com a@x.com", { dedupe: { lowercaseLocal: false } })).toEqual(["A@x.com", "a@x.com"])
        expect(emails("a+news@x.com a@x.com", { dedupe: { foldPlusTags: true } })).toEqual(["a+news@x.com"])
        expect(emails("a@x.com a@x.com", { dedupe: false })).toEqual(["a@x.com", "a@x.com"])
    })

    it("stops at limit and flags truncation", () => {
        let r = extractEmailsFromString("a@x.com b@x.com c@x.com d@x.com", { limit: 2 })
        expect(r.emails.length).toBe(2)
        expect(r.stats.truncated).toBe(true)
    })
})

describe("email-extract: templates", () => {
    it("wildcard pattern string", () => {
        expect(emails("a@company.com b@other.com c@sub.company.com", { template: "*@company.com" })).toEqual([
            "a@company.com",
        ])
        expect(emails("a@company.com c@sub.company.com", { template: "*@*company.com" })).toEqual([
            "a@company.com",
            "c@sub.company.com",
        ])
    })

    it("pattern list, domains allowlist, exclude and predicate", () => {
        expect(emails("a@x.com b@y.com c@z.com", { template: ["*@x.com", "*@z.com"] })).toEqual(["a@x.com", "c@z.com"])
        expect(emails("a@x.com b@sub.x.com", { template: { domains: ["*.x.com"] } })).toEqual(["b@sub.x.com"])
        expect(emails("a@x.com noreply@x.com", { template: { exclude: ["noreply@*", "*-bounces@*"] } })).toEqual([
            "a@x.com",
        ])
        expect(emails("a@x.com bb@x.com", { template: (e) => e.local.length > 1 })).toEqual(["bb@x.com"])
    })

    it("counts template rejects as filtered", () => {
        let r = extractEmailsFromString("a@x.com b@y.com", { template: "*@x.com" })
        expect(r.stats.filtered).toBe(1)
        expect(r.invalid[0]).toMatchObject({ text: "b@y.com", reason: "template" })
    })

    it("wildcardMatch is a plain glob", () => {
        expect(wildcardMatch("*@x.com", "a@x.com")).toBe(true)
        expect(wildcardMatch("a?c@*", "abc@x")).toBe(true)
        expect(wildcardMatch("*a*a*a*b", "a".repeat(200))).toBe(false)
        expect(compileEmailTemplate().syntax).toBe("standard")
    })
})

describe("email-extract: formats", () => {
    it("CSV: RFC 4180 quotes, commas and newlines inside fields, doubled quotes, email column preferred", () => {
        let csv =
            'name,email,note\n"Smith, Ann",ann@x.com,"cc a@b.com"\n"Multi\nLine",multi@x.com,\n"Quote ""Q""",q@x.com,x\n'
        let r = extractEmailsFromString(csv, { format: "csv" })
        expect(r.emails.map((e) => [e.email, e.name, e.source.row, e.source.column])).toEqual([
            ["ann@x.com", "Smith, Ann", 2, 1],
            ["multi@x.com", "Multi Line", 3, 1],
            ["q@x.com", 'Quote "Q"', 4, 1],
        ])
        expect(r.stats.columns).toEqual(["email"])
        expect(extractEmailsFromString(csv, { format: "csv", csv: { columns: "all" } }).emails.length).toBe(4)
    })

    it("CSV: semicolon (Excel RU/EU), first + last name columns, localized headers", () => {
        let r = extractEmailsFromString("Имя;Фамилия;Электронная почта\r\nИван;Петров;ivan@x.ru\r\n", {
            fileName: "people.csv",
        })
        expect(r.emails.map((e) => [e.email, e.name])).toEqual([["ivan@x.ru", "Иван Петров"]])
    })

    it("CSV without a header scans every column", () => {
        expect(emails("a@x.com,1\nb@x.com,2\n", { format: "csv" })).toEqual(["a@x.com", "b@x.com"])
    })

    it("TSV and unterminated quotes", () => {
        expect(emails("n\temail\nA\ta@x.com\n", { format: "tsv" })).toEqual(["a@x.com"])
        expect(emails('email\n"a@x.com', { format: "csv" })).toEqual(["a@x.com"])
    })

    it("vCard: EMAIL properties with FN / N names, ignores URLs with @handles", () => {
        let vcf =
            "BEGIN:VCARD\r\nVERSION:3.0\r\nEMAIL;TYPE=INTERNET:v1@x.com\r\nFN:Vee\r\n  One\r\nURL:https://x.com/@v1\r\nEND:VCARD\r\nBEGIN:VCARD\r\nN:Two;Vee;;;\r\nitem1.EMAIL:v2@x.com\r\nEND:VCARD\r\n"
        let r = extractEmailsFromString(vcf)
        expect(r.stats.format).toBe("vcf")
        expect(r.emails.map((e) => [e.email, e.name])).toEqual([
            ["v1@x.com", "Vee One"],
            ["v2@x.com", "Vee Two"],
        ])
    })

    it("eml/mbox: only address headers, folded lines, never Message-ID or body", () => {
        let eml =
            'From: "Al" <al@x.com>\nTo: b@x.com,\n  "Cee" <c@x.com>\nMessage-ID: <123@mail.x.com>\nSubject: hi\n\nbody d@x.com\nFrom someone\nCc: e@x.com\n'
        expect(extractEmailsFromString(eml, { format: "eml" }).emails.map((e) => [e.email, e.name])).toEqual([
            ["al@x.com", "Al"],
            ["b@x.com", undefined],
            ["c@x.com", "Cee"],
            ["e@x.com", undefined],
        ])
    })

    it("html: entities, %40 in mailto and names from &lt;…&gt;", () => {
        let html = '<p><a href="mailto:h%40x.com">h&#64;x.com</a> k&commat;x&period;com Ann &lt;ann&#x40;x.com&gt;</p>'
        let r = extractEmailsFromString(html, { format: "html" })
        expect(r.emails.map((e) => e.email)).toEqual(["h@x.com", "k@x.com", "ann@x.com"])
        expect(r.duplicates).toBe(1)
    })

    it("json is scanned as text", () => {
        expect(emails('[{"email":"a@x.com","friends":["b@x.com"]}]')).toEqual(["a@x.com", "b@x.com"])
    })

    it("detects formats by name, MIME and content", () => {
        expect(detectFormat("", "a.CSV")).toBe("csv")
        expect(detectFormat("", undefined, "text/vcard")).toBe("vcf")
        expect(detectFormat("BEGIN:VCARD\n")).toBe("vcf")
        expect(detectFormat("From: a@x.com\nTo: b@x.com\n")).toBe("eml")
        expect(detectFormat("<!DOCTYPE html><p>")).toBe("html")
        expect(detectFormat("a;b;c\n1;2;3\n")).toBe("csv")
        expect(detectFormat("hello there, write me at a@x.com")).toBe("txt")
        expect(guessDelimiter("a\tb\n1\t2\n")).toBe("\t")
    })
})
