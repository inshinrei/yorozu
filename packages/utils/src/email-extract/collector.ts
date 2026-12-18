import { LruMap } from "../structures/lru-map"
import type { CompiledTemplate } from "./template"
import type { DedupeOptions, EmailSource, ExtractedEmail, InvalidCandidate, InvalidReason } from "./types"

const IDN_CACHE: LruMap<string, string> = /* @__PURE__ */ new LruMap(2048)

/** Lowercases a domain and maps an IDN U-label domain to ASCII (punycode) through WHATWG URL when it is available. */
export function domainKey(domain: string): string {
    let lower = domain.toLowerCase()
    let ascii = true
    for (let i = 0; i < lower.length; i++) {
        if (lower.charCodeAt(i) >= 128) {
            ascii = false
            break
        }
    }
    if (ascii) return lower
    let hit = IDN_CACHE.get(lower)
    if (hit !== undefined) return hit
    let out = lower.normalize("NFC")
    try {
        out = new URL("http://" + out).hostname || out
    } catch {}
    IDN_CACHE.set(lower, out)
    return out
}

export class EmailCollector {
    readonly emails: Array<ExtractedEmail> = []
    readonly invalid: Array<InvalidCandidate> = []
    candidates = 0
    duplicates = 0
    invalidCount = 0
    filtered = 0
    truncated = false
    protected _byKey: Map<string, ExtractedEmail> = new Map()
    protected _dedupe: boolean
    protected _lowerLocal: boolean
    protected _foldPlus: boolean
    protected _limit: number
    protected _maxInvalid: number
    protected _template: CompiledTemplate

    constructor(
        template: CompiledTemplate,
        dedupe: boolean | DedupeOptions | undefined,
        limit: number,
        maxInvalid: number,
    ) {
        this._template = template
        this._dedupe = dedupe !== false
        let opts: DedupeOptions = typeof dedupe === "object" ? dedupe : {}
        this._lowerLocal = opts.lowercaseLocal !== false
        this._foldPlus = opts.foldPlusTags === true
        this._limit = limit
        this._maxInvalid = maxInvalid
    }

    get open(): boolean {
        return !this.truncated
    }

    add(local: string, domain: string, source: EmailSource, name?: string): void {
        this.candidates++
        let dk = domainKey(domain)
        let shownDomain = domain.toLowerCase()
        let email = local + "@" + shownDomain
        let lower = local.toLowerCase() + "@" + dk
        let accept = this._template.accept
        if (accept && !accept({ email, local, domain: shownDomain, name }, lower)) {
            this.filtered++
            this.reject(email, "template", source)
            return
        }
        let keyLocal = this._lowerLocal ? local.toLowerCase() : local
        if (this._foldPlus) {
            let plus = keyLocal.indexOf("+")
            if (plus > 0) keyLocal = keyLocal.slice(0, plus)
        }
        let key = keyLocal + "@" + dk
        if (this._dedupe) {
            let seen = this._byKey.get(key)
            if (seen) {
                seen.occurrences++
                if (!seen.name && name) seen.name = cleanName(name)
                this.duplicates++
                return
            }
        }
        if (this.emails.length >= this._limit) {
            this.truncated = true
            return
        }
        let item: ExtractedEmail = { email, key, local, domain: shownDomain, source, occurrences: 1 }
        let shownName = name ? cleanName(name) : undefined
        if (shownName) item.name = shownName
        this.emails.push(item)
        if (this._dedupe) this._byKey.set(key, item)
    }

    get keepsInvalid(): boolean {
        return this.invalid.length < this._maxInvalid
    }

    countInvalid(): void {
        this.candidates++
        this.invalidCount++
    }

    reject(text: string, reason: InvalidReason, source: EmailSource): void {
        if (reason !== "template") this.candidates++
        this.invalidCount++
        if (this.invalid.length < this._maxInvalid)
            this.invalid.push({ text: text.length > 80 ? text.slice(0, 80) : text, reason, source })
    }
}

function cleanName(name: string): string | undefined {
    let out = name.replace(/\s+/g, " ").trim()
    return out || undefined
}
