import { ASCII, CH_DOMAIN, CH_LOCAL, CH_LOCAL_RFC, isBreak, isWideBreak } from "./chars"
import type { InvalidReason, LocalSyntax } from "./types"

export interface ScanSink {
    email(local: string, domain: string, start: number, name: string | undefined): void
    invalid(text: string, reason: InvalidReason, start: number): void
    readonly open: boolean
}

export type ScanNames = "list" | "field"

export interface ScanConfig {
    syntax: LocalSyntax
    quotedLocal: boolean
    names?: ScanNames
}

const MAX_LOCAL = 64
const MAX_DOMAIN = 253
const MAX_ADDRESS = 254
const NAME_LOOKBACK = 128
const RETINA_EXT: ReadonlySet<string> = /* @__PURE__ */ new Set([
    "png",
    "jpg",
    "jpeg",
    "gif",
    "webp",
    "svg",
    "avif",
    "heic",
])

export function scanText(
    text: string,
    from: number,
    to: number,
    floor: number,
    end: number,
    cfg: ScanConfig,
    sink: ScanSink,
): void {
    let localBits = cfg.syntax === "standard" ? CH_LOCAL : CH_LOCAL | CH_LOCAL_RFC
    let unicodeLocal = cfg.syntax === "unicode"
    let at = text.indexOf("@", from)
    let consumed = from
    while (at !== -1 && at < to && sink.open) {
        if (at < consumed) {
            at = text.indexOf("@", consumed)
            continue
        }
        let ls = at
        let foreign = false
        while (ls > floor) {
            let c = text.charCodeAt(ls - 1)
            if (c < 128) {
                if ((ASCII[c] & localBits) === 0) break
            } else if (isWideBreak(c)) break
            else if (!unicodeLocal) foreign = true
            ls--
        }
        let de = at + 1
        while (de < end) {
            let c = text.charCodeAt(de)
            if (c < 128 ? (ASCII[c] & CH_DOMAIN) === 0 : isWideBreak(c)) break
            de++
        }
        consumed = de
        let next = de < end ? text.charCodeAt(de) : -1
        let local = text.slice(ls, at)
        let domain = text.slice(at + 1, de)
        while (local.length && (local.charCodeAt(0) === 39 || local.charCodeAt(0) === 96)) {
            local = local.slice(1)
            ls++
        }
        let trimmed = domain.length
        while (trimmed > 0) {
            let c = domain.charCodeAt(trimmed - 1)
            if (c !== 46 && c !== 45) break
            trimmed--
        }
        if (trimmed !== domain.length) domain = domain.slice(0, trimmed)
        let before = ls > floor ? text.charCodeAt(ls - 1) : -1

        if (next === 64 || before === 64) {
            sink.invalid(text.slice(ls, Math.min(at + 1 + domain.length, ls + 80)), "multiple-at", ls)
        } else if (local.length === 0 && before === 34) {
            let q = cfg.quotedLocal ? quotedStart(text, at - 1, floor) : -1
            if (q === -1) sink.invalid(text.slice(Math.max(floor, at - 40), at + 1 + domain.length), "quoted-local", at)
            else {
                let reason = checkDomain(domain)
                if (reason) sink.invalid(text.slice(q, at + 1 + domain.length), reason, q)
                else sink.email(text.slice(q, at), domain, q, nameBefore(text, q, floor, cfg.names ?? "list"))
            }
        } else if (domain.length === 0 && next === 91) {
            sink.invalid(text.slice(ls, Math.min(at + 1 + domain.length, ls + 80)), "domain-literal", ls)
        } else {
            let reason: InvalidReason | null = foreign ? "local-unicode" : (checkLocal(local) ?? checkDomain(domain))
            if (!reason && local.length + 1 + domain.length > MAX_ADDRESS) reason = "too-long"
            if (!reason && isRetinaAsset(domain)) reason = "asset-name"
            if (reason) sink.invalid(text.slice(ls, Math.min(at + 1 + domain.length, ls + 80)), reason, ls)
            else
                sink.email(
                    local,
                    domain,
                    ls,
                    before === 60 ? nameBefore(text, ls - 1, floor, cfg.names ?? "list") : undefined,
                )
        }
        at = text.indexOf("@", consumed)
    }
}

function quotedStart(text: string, closeQuote: number, floor: number): number {
    for (let i = closeQuote - 1; i >= floor && i >= closeQuote - MAX_LOCAL - 2; i--) {
        let c = text.charCodeAt(i)
        if (c === 10 || c === 13) return -1
        if (c === 34 && text.charCodeAt(i - 1) !== 92) return i
    }
    return -1
}

function checkLocal(local: string): InvalidReason | null {
    if (local.length === 0) return "local-empty"
    if (local.length > MAX_LOCAL) return "local-too-long"
    if (local.charCodeAt(0) === 46 || local.charCodeAt(local.length - 1) === 46 || local.includes(".."))
        return "local-dots"
    return null
}

export function checkDomain(domain: string): InvalidReason | null {
    if (domain.length === 0) return "domain-empty"
    if (domain.length > MAX_DOMAIN) return "domain-too-long"
    let labels = 0
    let start = 0
    for (let i = 0; i <= domain.length; i++) {
        if (i < domain.length && domain.charCodeAt(i) !== 46) continue
        let len = i - start
        if (len === 0 || len > 63) return "domain-label"
        if (domain.charCodeAt(start) === 45 || domain.charCodeAt(i - 1) === 45) return "domain-label"
        labels++
        if (i === domain.length) {
            let tld = domain.slice(start)
            if (!validTld(tld)) return "tld"
        }
        start = i + 1
    }
    return labels < 2 ? "domain-label" : null
}

function validTld(tld: string): boolean {
    if (tld.length < 2) return false
    if (tld.startsWith("xn--") || tld.startsWith("XN--")) return tld.length > 4
    for (let i = 0; i < tld.length; i++) {
        let c = tld.charCodeAt(i)
        let letter = (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c >= 128
        if (!letter) return false
    }
    return true
}

function isRetinaAsset(domain: string): boolean {
    let dot = domain.indexOf(".")
    let first = domain.slice(0, dot)
    if (first.length < 2 || (first.charCodeAt(first.length - 1) | 32) !== 120) return false
    for (let i = 0; i < first.length - 1; i++) {
        let c = first.charCodeAt(i)
        if (c < 48 || c > 57) return false
    }
    return RETINA_EXT.has(domain.slice(domain.lastIndexOf(".") + 1).toLowerCase())
}

function nameBefore(text: string, open: number, floor: number, names: ScanNames): string | undefined {
    let q = open - 1
    while (q > floor && text.charCodeAt(q) === 32) q--
    if (text.charCodeAt(q) === 34) {
        for (let j = q - 1; j >= floor && j >= q - NAME_LOOKBACK; j--) {
            let c = text.charCodeAt(j)
            if (c === 10 || c === 13) break
            if (c === 34) {
                let quotedName = text.slice(j + 1, q).trim()
                return quotedName && !quotedName.includes("@") ? quotedName : undefined
            }
        }
    }
    let i = open - 1
    let stop = Math.max(floor, open - NAME_LOOKBACK)
    while (i >= stop) {
        let c = text.charCodeAt(i)
        if (
            (c === 44 && names === "list") ||
            c === 59 ||
            c === 62 ||
            c === 10 ||
            c === 13 ||
            c === 9 ||
            c === 58 ||
            c === 0x2028
        )
            break
        i--
    }
    if (i < stop && stop > floor) return undefined
    let name = text.slice(i + 1, open).trim()
    if (
        name.length >= 2 &&
        (name.charCodeAt(0) === 34 || name.charCodeAt(0) === 39) &&
        name.charCodeAt(name.length - 1) === name.charCodeAt(0)
    ) {
        name = name.slice(1, -1).trim()
    }
    if (!name || name.includes("@") || name.length > 100) return undefined
    return name
}

export { isBreak }
