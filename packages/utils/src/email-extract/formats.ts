import type { ResolvedFormat } from "./types"

const EXT: Record<string, ResolvedFormat> = {
    csv: "csv",
    tsv: "tsv",
    tab: "tsv",
    txt: "txt",
    text: "txt",
    log: "txt",
    md: "txt",
    ldif: "txt",
    vcf: "vcf",
    vcard: "vcf",
    json: "json",
    ndjson: "json",
    html: "html",
    htm: "html",
    xhtml: "html",
    eml: "eml",
    mbox: "eml",
}

const MIME: Record<string, ResolvedFormat> = {
    "text/csv": "csv",
    "text/tab-separated-values": "tsv",
    "text/plain": "txt",
    "text/vcard": "vcf",
    "text/x-vcard": "vcf",
    "application/json": "json",
    "text/html": "html",
    "message/rfc822": "eml",
    "application/mbox": "eml",
}

/** File name and MIME type first, then a sniff of the first decoded characters. */
export function detectFormat(head: string, fileName?: string, mime?: string): ResolvedFormat {
    let dot = fileName ? fileName.lastIndexOf(".") : -1
    if (fileName && dot !== -1) {
        let hit = EXT[fileName.slice(dot + 1).toLowerCase()]
        if (hit) return hit
    }
    if (mime) {
        let hit = MIME[mime.split(";")[0].trim().toLowerCase()]
        if (hit && hit !== "txt") return hit
    }
    let start = head
        .slice(0, 4096)
        .replace(/^\uFEFF/, "")
        .trimStart()
    if (/^BEGIN:VCARD/i.test(start)) return "vcf"
    if (start.startsWith("{") || start.startsWith("[")) return "json"
    let low = start.slice(0, 512).toLowerCase()
    if (low.startsWith("<!doctype html") || low.startsWith("<html") || low.includes("<a ") || low.includes("<body"))
        return "html"
    if (looksLikeEml(start)) return "eml"
    if (guessDelimiter(start) !== null) return guessDelimiter(start) === "\t" ? "tsv" : "csv"
    return "txt"
}

function looksLikeEml(head: string): boolean {
    let lines = head.split(/\r?\n/, 12)
    let hits = 0
    for (let line of lines) {
        let colon = line.indexOf(":")
        if (colon <= 0) continue
        let name = line.slice(0, colon).toLowerCase()
        if (
            name === "from" ||
            name === "to" ||
            name === "subject" ||
            name === "date" ||
            name === "received" ||
            name === "message-id" ||
            name === "return-path" ||
            name === "mime-version"
        )
            hits++
    }
    return hits >= 2 || head.startsWith("From ")
}

/**
 * Picks , ; tab or | from the first lines, counting only outside quotes. A delimiter wins when it appears on at least
 * 2 lines with the same non-zero count on most of them. Returns null for prose.
 */
export function guessDelimiter(head: string): "," | ";" | "\t" | "|" | null {
    let lines: Array<string> = []
    let cur = ""
    let quoted = false
    for (let i = 0; i < head.length && lines.length < 20; i++) {
        let c = head[i]
        if (c === '"') quoted = !quoted
        if (!quoted && (c === "\n" || c === "\r")) {
            if (cur.trim()) lines.push(cur)
            cur = ""
            continue
        }
        if (!quoted) cur += c
    }
    if (cur.trim() && lines.length < 20 && head.length < 4096) lines.push(cur)
    if (lines.length < 2) return null
    let best: "," | ";" | "\t" | "|" | null = null
    let bestScore = 0
    for (let d of ["\t", ";", ",", "|"] as const) {
        let counts = lines.map((line) => line.split(d).length - 1)
        let first = counts[0]
        if (first === 0) continue
        let same = counts.filter((n) => n === first).length
        let score = (same / counts.length) * 10 + Math.min(first, 10) / 10
        if (same / counts.length >= 0.6 && score > bestScore) {
            best = d
            bestScore = score
        }
    }
    return best
}

const EMAIL_HEADER = /(^|[^a-z])(e-?mail|mail|почта|メール|correo|courriel)/i
const NAME_HEADER = /^(name|full ?name|display ?name|contact|фио|名前|氏名|nombre|nom)$/i
const FIRST_HEADER = /^(first ?name|given ?name|имя|名)$/i
const LAST_HEADER = /^(last ?name|surname|family ?name|фамилия|姓)$/i

export interface CsvHeaderInfo {
    emailColumns: Array<number>
    nameColumn: number
    firstColumn: number
    lastColumn: number
}

export function readCsvHeader(cells: ReadonlyArray<string>): CsvHeaderInfo {
    let info: CsvHeaderInfo = { emailColumns: [], nameColumn: -1, firstColumn: -1, lastColumn: -1 }
    cells.forEach((raw, i) => {
        let cell = raw.trim()
        if (EMAIL_HEADER.test(cell)) info.emailColumns.push(i)
        else if (info.nameColumn === -1 && NAME_HEADER.test(cell)) info.nameColumn = i
        else if (info.firstColumn === -1 && FIRST_HEADER.test(cell)) info.firstColumn = i
        else if (info.lastColumn === -1 && LAST_HEADER.test(cell)) info.lastColumn = i
    })
    return info
}

export function looksLikeHeader(cells: ReadonlyArray<string>): boolean {
    return cells.every((c) => !c.includes("@")) && cells.some((c) => /\p{L}/u.test(c))
}

export function decodeHtmlChunk(text: string): string {
    if (text.indexOf("&") === -1 && text.indexOf("%40") === -1 && text.indexOf("%40".toLowerCase()) === -1) return text
    return text
        .replace(/&(?:#0*64|#[xX]0*40|commat);|%40/g, "@")
        .replace(/&(?:#0*46|#[xX]0*2[eE]|period);/g, ".")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&amp;/g, "&")
}

const ENTITY_LOOKBACK = 10
const PERCENT_LOOKBACK = 2

export function htmlSafeCut(text: string): number {
    let amp = text.lastIndexOf("&")
    if (amp === -1 || amp < text.length - ENTITY_LOOKBACK) {
        let pct = text.lastIndexOf("%")
        return pct !== -1 && pct >= text.length - PERCENT_LOOKBACK ? pct : text.length
    }
    return text.indexOf(";", amp) === -1 ? amp : text.length
}
