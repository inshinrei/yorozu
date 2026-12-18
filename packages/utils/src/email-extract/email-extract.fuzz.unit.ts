import { describe, expect, it } from "vitest"
import { createEmailExtractor, extractEmailsFromString } from "./index"

let rng =
    (seed: number): (() => number) =>
    () => {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff
        return seed / 0x7fffffff
    }

const ALPHABET = [
    "a",
    "b",
    "z",
    "0",
    "9",
    ".",
    "-",
    "_",
    "+",
    "'",
    "@",
    "@",
    "@",
    " ",
    ",",
    ";",
    "\t",
    "\n",
    "\r",
    "<",
    ">",
    '"',
    "(",
    ")",
    "é",
    "ж",
    "＠",
    "\u2028",
    ".com",
    ".ru",
    "x.io",
    "mailto:",
]

let randomText = (r: () => number, n: number): string => {
    let out = ""
    for (let i = 0; i < n; i++) out += ALPHABET[Math.floor(r() * ALPHABET.length)]
    return out
}

let validShape = (email: string): boolean => {
    let at = email.lastIndexOf("@")
    let local = email.slice(0, at)
    let domain = email.slice(at + 1)
    if (
        !/^[A-Za-z0-9._%+'-]{1,64}$/.test(local) ||
        local.startsWith(".") ||
        local.endsWith(".") ||
        local.includes("..")
    )
        return false
    if (domain.length > 253 || email.length > 254) return false
    let labels = domain.split(".")
    if (labels.length < 2) return false
    if (!labels.every((l) => l.length >= 1 && l.length <= 63 && !l.startsWith("-") && !l.endsWith("-"))) return false
    return /^([a-z]{2,}|xn--[a-z0-9-]+|[^\x00-\x7f]+)$/.test(labels[labels.length - 1])
}

describe("email-extract: fuzz", () => {
    it("never throws; every result has a valid shape and appears in the input", () => {
        let r = rng(42)
        for (let run = 0; run < 400; run++) {
            let text = randomText(r, 20 + Math.floor(r() * 300))
            let res = extractEmailsFromString(text, { format: "txt" })
            let hay = text.replace(/＠/g, "@").toLowerCase()
            for (let e of res.emails) {
                expect(validShape(e.email), e.email).toBe(true)
                expect(hay.includes(e.email.toLowerCase()), e.email).toBe(true)
            }
            expect(res.stats.unique + res.stats.duplicates + res.stats.invalid).toBe(res.stats.candidates)
        }
    })

    it("streaming with random cuts equals the one-shot result on random text (txt and csv)", () => {
        let r = rng(9)
        for (let run = 0; run < 300; run++) {
            let text = randomText(r, 50 + Math.floor(r() * 400))
            for (let format of ["txt", "csv"] as const) {
                let whole = extractEmailsFromString(text, { format })
                let ex = createEmailExtractor({ format })
                for (let i = 0; i < text.length; ) {
                    let n = 1 + Math.floor(r() * 40)
                    ex.push(text.slice(i, i + n))
                    i += n
                }
                let part = ex.finish()
                expect(part.emails.map((e) => e.email + e.source.line)).toEqual(
                    whole.emails.map((e) => e.email + e.source.line),
                )
                expect(part.stats.invalid).toBe(whole.stats.invalid)
            }
        }
    })
})

describe("email-extract: adversarial input stays linear (ReDoS-style)", () => {
    let n = 1 << 20
    let CASES: Record<string, (size: number) => string> = {
        "only @": (s) => "@".repeat(s),
        "long local then @": (s) => "a".repeat(s - 1) + "@",
        "a@ repeated": (s) => "a@".repeat(s / 2),
        "dots then domain": (s) => "a.".repeat(s / 2 - 4) + "@x.com",
        "a@b. repeated": (s) => "a@b.".repeat(s / 4),
        "hyphen labels": (s) => "a@" + "b-".repeat(s / 2 - 2),
        "quotes and @": (s) => '"a"@'.repeat(s / 4),
        "angle names": (s) => "<<<<a@x.com".repeat(s / 11),
        "no breaks, valid inside": (s) => ("x".repeat(60) + "@x.com").repeat(s / 66),
        "unicode run then @": (s) => "ж".repeat(s - 6) + "@x.com",
    }
    for (let [name, make] of Object.entries(CASES)) {
        it(`${name}: 4 MiB scans fast and 2× input stays under 5×`, () => {
            let time = (s: number): number => {
                let text = make(s)
                let best = Infinity
                for (let i = 0; i < 3; i++) {
                    let t = performance.now()
                    extractEmailsFromString(text, { format: "txt" })
                    best = Math.min(best, performance.now() - t)
                }
                return best
            }
            let small = time(n * 2)
            let big = time(n * 4)
            expect(big).toBeLessThan(1500)
            expect(big / Math.max(small, 1)).toBeLessThan(5)
        })
    }
})
