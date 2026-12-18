import { isBreak } from "./chars"
import { EmailCollector } from "./collector"
import { detectFormat, decodeHtmlChunk, guessDelimiter, htmlSafeCut, looksLikeHeader, readCsvHeader } from "./formats"
import type { CsvHeaderInfo } from "./formats"
import { scanText } from "./scanner"
import type { ScanConfig, ScanSink } from "./scanner"
import { compileEmailTemplate } from "./template"
import type {
    EmailSource,
    ExtractEmailsOptions,
    ExtractedEmail,
    ExtractResult,
    InvalidReason,
    ResolvedFormat,
} from "./types"

/** Incremental extractor: feed decoded text in any chunk sizes, get the same result as one string. */
export interface EmailExtractor {
    /** Scans what is complete and returns the addresses that are new in this call. */
    push(chunk: string): Array<ExtractedEmail>
    /** Flushes the tail and returns the result. Call once. */
    finish(): ExtractResult
    /** Format in use (null while "auto" is still reading its first 4 KiB). */
    readonly format: ResolvedFormat | null
    readonly found: number
    readonly invalidCount: number
    /** False after `limit` was reached; callers can stop reading. */
    readonly open: boolean
}

export interface ExtractorMeta {
    encoding?: string
    bytes?: number
    mime?: string
}

const DEFAULT_LIMIT = 100_000
const DEFAULT_MAX_INVALID = 200
const HEAD = 4096
const TAIL_SEARCH = 4096
const FORCED_TAIL = 512
const LOOKBACK = 160
const MAX_LINE = 1 << 20
const MAX_FIELD = 1 << 20
const EML_ADDRESS_HEADERS: ReadonlySet<string> = /* @__PURE__ */ new Set([
    "from",
    "to",
    "cc",
    "bcc",
    "reply-to",
    "sender",
    "resent-from",
    "resent-to",
    "resent-cc",
    "delivered-to",
])

type Pending = { local: string; domain: string; source: EmailSource; name?: string }

export function createEmailExtractor(options: ExtractEmailsOptions = {}, meta: ExtractorMeta = {}): EmailExtractor {
    let started = now()
    let template = compileEmailTemplate(options.template)
    let cfg: ScanConfig = { syntax: template.syntax, quotedLocal: template.quotedLocal }
    let fieldCfg: ScanConfig = { ...cfg, names: "field" }
    let col = new EmailCollector(
        template,
        options.dedupe,
        options.limit ?? DEFAULT_LIMIT,
        options.maxInvalid ?? DEFAULT_MAX_INVALID,
    )
    let format: ResolvedFormat | null = options.format && options.format !== "auto" ? options.format : null
    let head = ""
    let chars = 0
    let finished = false

    let line = 1
    let lineCursor = 0
    let prevCode = -1
    let advance = (text: string, base: number, abs: number): void => {
        let from = Math.max(lineCursor, base)
        for (let i = from - base; i < abs - base && i < text.length; i++) {
            let c = text.charCodeAt(i)
            if (c === 10) {
                if (prevCode !== 13) line++
            } else if (c === 13 || c === 0x85 || c === 0x2028 || c === 0x2029) line++
            prevCode = c
        }
        if (abs > lineCursor) lineCursor = abs
    }

    let sinkAt = (base: number, src: (start: number) => EmailSource, nameOverride?: string): ScanSink => ({
        email: (local, domain, start, name) => col.add(local, domain, src(base + start), nameOverride ?? name),
        invalid: (text, reason, start) =>
            col.keepsInvalid ? col.reject(text, reason, src(base + start)) : col.countInvalid(),
        get open(): boolean {
            return col.open
        },
    })

    let buf = ""
    let bufBase = 0
    let scanFrom = 0
    let htmlPending = ""
    let textFeed = (s: string, final: boolean): void => {
        if (format === "html") {
            let all = htmlPending + s
            let cut = final ? all.length : htmlSafeCut(all)
            htmlPending = all.slice(cut)
            s = decodeHtmlChunk(all.slice(0, cut))
        }
        buf += s
        let len = buf.length
        let tail = len
        if (!final) {
            tail = -1
            for (let i = len - 1; i >= scanFrom && i >= len - TAIL_SEARCH; i--) {
                if (isBreak(buf.charCodeAt(i))) {
                    tail = i
                    break
                }
            }
            if (tail === -1) tail = len - scanFrom > TAIL_SEARCH ? len - FORCED_TAIL : scanFrom
        }
        let text = buf
        let base = bufBase
        let src = (abs: number): EmailSource => {
            advance(text, base, abs)
            return { offset: abs, line }
        }
        scanText(text, scanFrom, tail, 0, len, cfg, sinkAt(base, src))
        advance(text, base, base + tail)
        let keep = Math.max(0, tail - LOOKBACK)
        buf = buf.slice(keep)
        bufBase += keep
        scanFrom = tail - keep
    }

    let pendingLine = ""
    let pendingBase = 0
    let lineAbs = 0
    let logical: { text: string; offset: number; line: number } | null = null
    let inCard = false
    let cardName: string | undefined
    let cardN: string | undefined
    let cardEmails: Array<Pending> = []
    let inHeaders = true

    let scanValue = (value: string, offset: number, ln: number, name?: string, into?: Array<Pending>): void => {
        let src = (abs: number): EmailSource => ({ offset: abs, line: ln })
        if (!into) {
            scanText(value, 0, value.length, 0, value.length, cfg, sinkAt(offset, src, name))
            return
        }
        scanText(value, 0, value.length, 0, value.length, cfg, {
            email: (local, domain, start) => {
                if (into.length < 100) into.push({ local, domain, source: src(offset + start) })
            },
            invalid: (text, reason, start) =>
                col.keepsInvalid ? col.reject(text, reason, src(offset + start)) : col.countInvalid(),
            get open(): boolean {
                return col.open
            },
        })
    }

    let handleLogical = (l: { text: string; offset: number; line: number }): void => {
        let text = l.text
        if (format === "vcf") {
            let upper = text.slice(0, 12).toUpperCase()
            if (upper.startsWith("BEGIN:VCARD")) {
                inCard = true
                cardName = undefined
                cardN = undefined
                cardEmails = []
                return
            }
            if (upper.startsWith("END:VCARD")) {
                let name = cardName ?? cardN
                for (let e of cardEmails) col.add(e.local, e.domain, e.source, name)
                inCard = false
                cardEmails = []
                return
            }
            let colon = propColon(text)
            if (!inCard || colon === -1) {
                scanValue(text, l.offset, l.line)
                return
            }
            let prop = text.slice(0, colon).split(";")[0].toUpperCase()
            let dot = prop.lastIndexOf(".")
            if (dot !== -1) prop = prop.slice(dot + 1)
            let value = text.slice(colon + 1)
            if (prop === "EMAIL") scanValue(value, l.offset + colon + 1, l.line, undefined, cardEmails)
            else if (prop === "FN") cardName = vcardText(value) || cardName
            else if (prop === "N") {
                let parts = value.split(";").map(vcardText)
                let n = [parts[3], parts[1], parts[2], parts[0], parts[4]].filter(Boolean).join(" ").trim()
                if (n) cardN = n
            }
            return
        }
        if (text.startsWith("From ")) {
            inHeaders = true
            return
        }
        if (!inHeaders) return
        if (text.trim() === "") {
            inHeaders = false
            return
        }
        let colon = text.indexOf(":")
        if (colon <= 0) return
        if (EML_ADDRESS_HEADERS.has(text.slice(0, colon).trim().toLowerCase()))
            scanValue(text.slice(colon + 1), l.offset + colon + 1, l.line)
    }

    let pushPhysical = (text: string, offset: number, ln: number): void => {
        let c = text.charCodeAt(0)
        if (logical && (c === 32 || c === 9) && (format === "vcf" || inHeaders)) {
            logical.text += format === "vcf" ? text.slice(1) : " " + text.trim()
            return
        }
        if (logical) handleLogical(logical)
        logical = { text, offset, line: ln }
    }

    let lineFeed = (s: string, final: boolean): void => {
        let text = pendingLine + s
        let base = pendingBase
        let start = 0
        for (let i = 0; i < text.length; i++) {
            let c = text.charCodeAt(i)
            if (c !== 10 && c !== 13 && c !== 0x2028 && c !== 0x2029) continue
            if (c === 13 && i + 1 >= text.length && !final) break
            pushPhysical(text.slice(start, i), base + start, lineAbs + 1)
            lineAbs++
            if (c === 13 && text.charCodeAt(i + 1) === 10) i++
            start = i + 1
        }
        let rest = text.slice(start)
        if (final || rest.length > MAX_LINE) {
            if (rest.length) {
                pushPhysical(rest, base + start, lineAbs + 1)
                lineAbs++
            }
            rest = ""
            start = text.length
        }
        if (final && logical) {
            handleLogical(logical)
            logical = null
            if (format === "vcf" && inCard) {
                let name = cardName ?? cardN
                for (let e of cardEmails) col.add(e.local, e.domain, e.source, name)
                cardEmails = []
            }
        }
        pendingLine = rest
        pendingBase = base + start
        line = lineAbs + 1
    }

    let delimiter = -1
    let quoted = false
    let afterQuote = false
    let field = ""
    let fieldStart = 0
    let fieldLine = 1
    let row = 1
    let column = 0
    let csvLine = 1
    let csvPrev = -1
    let csvBase = 0
    let header: CsvHeaderInfo | null = null
    let headerDecided = false
    let firstRow: Array<{ value: string; offset: number; line: number }> = []
    let scanColumns: ((c: number) => boolean) | null = null
    let columnLabels: Array<string | number> | undefined
    let rowNames: Map<number, string> = new Map()
    let rowEmails: Array<Pending> = []

    let chooseColumns = (cells: ReadonlyArray<string> | null): void => {
        let want = options.csv?.columns ?? "auto"
        header = cells ? readCsvHeader(cells) : null
        if (want === "all") {
            scanColumns = () => true
        } else if (want === "auto") {
            if (header && header.emailColumns.length) {
                let set = new Set(header.emailColumns)
                scanColumns = (c) => set.has(c)
                columnLabels = header.emailColumns.map((c) => (cells ? cells[c].trim() : c))
            } else scanColumns = () => true
        } else {
            let set = new Set<number>()
            for (let w of want) {
                if (typeof w === "number") set.add(w)
                else if (cells) {
                    let i = cells.findIndex((c) => c.trim().toLowerCase() === w.toLowerCase())
                    if (i !== -1) set.add(i)
                }
            }
            scanColumns = (c) => set.has(c)
            columnLabels = [...set].map((c) => (cells && cells[c] != null ? cells[c].trim() : c))
        }
    }

    let isNameColumn = (c: number): boolean =>
        header != null && (c === header.nameColumn || c === header.firstColumn || c === header.lastColumn)

    let rowName = (): string | undefined => {
        if (!header) return undefined
        let first = header.firstColumn !== -1 ? rowNames.get(header.firstColumn)?.trim() : ""
        let last = header.lastColumn !== -1 ? rowNames.get(header.lastColumn)?.trim() : ""
        let both = [first, last].filter(Boolean).join(" ")
        let full = header.nameColumn !== -1 ? rowNames.get(header.nameColumn)?.trim() : undefined
        return full || both || undefined
    }

    let scanField = (value: string, offset: number, ln: number, r: number, c: number): void => {
        let src = (abs: number): EmailSource => ({ offset: abs, line: ln, row: r, column: c })
        scanText(value, 0, value.length, 0, value.length, fieldCfg, {
            email: (local, domain, start, name) => {
                if (rowEmails.length < 1000) rowEmails.push({ local, domain, source: src(offset + start), name })
            },
            invalid: (text, reason, start) =>
                col.keepsInvalid ? col.reject(text, reason, src(offset + start)) : col.countInvalid(),
            get open(): boolean {
                return col.open
            },
        })
    }

    let endField = (): void => {
        let value = field
        field = ""
        if (row === 1 && !headerDecided) {
            firstRow.push({ value, offset: fieldStart, line: fieldLine })
        } else {
            if (isNameColumn(column)) rowNames.set(column, value)
            if (scanColumns!(column)) scanField(value, fieldStart, fieldLine, row, column)
        }
        column++
    }

    let endRow = (): void => {
        if (row === 1 && !headerDecided) {
            headerDecided = true
            let cells = firstRow.map((f) => f.value)
            let hdr = options.csv?.header
            let isHeader = hdr === "auto" || hdr == null ? looksLikeHeader(cells) : hdr
            chooseColumns(isHeader ? cells : null)
            if (!isHeader) {
                firstRow.forEach((f, i) => {
                    if (scanColumns!(i)) scanField(f.value, f.offset, f.line, 1, i)
                })
            }
            firstRow = []
        }
        let name = rowName()
        for (let e of rowEmails) col.add(e.local, e.domain, e.source, e.name ?? name)
        rowEmails = []
        rowNames.clear()
        row++
        column = 0
    }

    let csvHead = ""
    let csvFeed = (s: string, final: boolean): void => {
        if (delimiter === -1) {
            let fixed = options.csv?.delimiter ?? (format === "tsv" ? "\t" : null)
            if (fixed === null && !final && csvHead.length + s.length < HEAD) {
                csvHead += s
                return
            }
            s = csvHead + s
            csvHead = ""
            delimiter = (fixed ?? guessDelimiter(s.slice(0, HEAD)) ?? ",").charCodeAt(0)
        }
        let base = csvBase
        let segStart = 0
        let startField = (i: number): void => {
            fieldStart = base + i
            fieldLine = csvLine
        }
        if (column === 0 && field === "" && !quoted && !afterQuote && base === 0) startField(0)
        for (let i = 0; i < s.length; i++) {
            let c = s.charCodeAt(i)
            if (quoted) {
                if (c === 34) {
                    field += s.slice(segStart, i)
                    quoted = false
                    afterQuote = true
                    segStart = i + 1
                } else if (c === 10 || c === 13) {
                    if (!(c === 10 && csvPrev === 13)) csvLine++
                }
                csvPrev = c
                continue
            }
            if (afterQuote && c === 34) {
                field += '"'
                quoted = true
                afterQuote = false
                segStart = i + 1
                csvPrev = c
                continue
            }
            afterQuote = false
            if (c === 34 && s.slice(segStart, i).trim() === "" && field.trim() === "") {
                field = ""
                quoted = true
                segStart = i + 1
                fieldStart = base + i + 1
            } else if (c === delimiter) {
                field += s.slice(segStart, i)
                endField()
                segStart = i + 1
                startField(i + 1)
            } else if (c === 10 || c === 13) {
                if (c === 10 && csvPrev === 13) {
                    segStart = i + 1
                    startField(i + 1)
                    csvPrev = c
                    continue
                }
                field += s.slice(segStart, i)
                csvLine++
                endField()
                endRow()
                segStart = i + 1
                startField(i + 1)
            }
            csvPrev = c
            if (!col.open) break
        }
        field += s.slice(segStart)
        if (field.length > MAX_FIELD) {
            scanValue(field, fieldStart, fieldLine)
            field = ""
        }
        csvBase += s.length
        if (final) {
            if (field !== "" || column > 0) endField()
            if (column > 0 || (row === 1 && !headerDecided && firstRow.length)) endRow()
        }
        line = csvLine
    }

    let feed = (s: string, final: boolean): void => {
        if (s.indexOf("\uFF20") !== -1) s = s.replace(/\uFF20/g, "@")
        if (format === "csv" || format === "tsv") csvFeed(s, final)
        else if (format === "vcf" || format === "eml") lineFeed(s, final)
        else textFeed(s, final)
    }

    let push = (chunk: string): Array<ExtractedEmail> => {
        if (finished) throw new Error("push() after finish()")
        let before = col.emails.length
        chars += chunk.length
        if (format === null) {
            head += chunk
            if (head.length < HEAD) return []
            format = detectFormat(head, options.fileName, meta.mime)
            let all = head
            feed(all, false)
        } else {
            if (head.length < HEAD) head += chunk.slice(0, HEAD - head.length)
            feed(chunk, false)
        }
        return col.emails.slice(before)
    }

    let finish = (): ExtractResult => {
        if (finished) throw new Error("finish() called twice")
        finished = true
        if (format === null) {
            format = detectFormat(head, options.fileName, meta.mime)
            feed(head, true)
        } else feed("", true)
        let stats = {
            format,
            encoding: meta.encoding ?? "utf-16",
            bytes: meta.bytes ?? chars * 2,
            chars,
            lines: Math.max(1, line),
            candidates: col.candidates,
            unique: col.emails.length,
            duplicates: col.duplicates,
            invalid: col.invalidCount,
            filtered: col.filtered,
            truncated: col.truncated,
            ms: Math.round((now() - started) * 100) / 100,
            ...(columnLabels ? { columns: columnLabels } : {}),
        }
        return { emails: col.emails, invalid: col.invalid, duplicates: col.duplicates, stats }
    }

    return {
        push,
        finish,
        get format(): ResolvedFormat | null {
            return format
        },
        get found(): number {
            return col.emails.length
        },
        get invalidCount(): number {
            return col.invalidCount
        },
        get open(): boolean {
            return col.open
        },
    }
}

function propColon(line: string): number {
    let quoted = false
    for (let i = 0; i < line.length; i++) {
        let c = line.charCodeAt(i)
        if (c === 34) quoted = !quoted
        else if (c === 58 && !quoted) return i
    }
    return -1
}

function vcardText(value: string | undefined): string {
    if (!value) return ""
    return value.replace(/\\([,;nN\\])/g, (_m, ch: string) => (ch === "n" || ch === "N" ? " " : ch)).trim()
}

function now(): number {
    return typeof performance !== "undefined" ? performance.now() : Date.now()
}

export type { InvalidReason }
