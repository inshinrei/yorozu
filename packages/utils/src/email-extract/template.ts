import type { EmailParts, EmailPredicate, EmailTemplate, EmailTemplateObject, LocalSyntax } from "./types"

export interface CompiledTemplate {
    syntax: LocalSyntax
    quotedLocal: boolean
    /** null = no filter. */
    accept: ((parts: EmailParts, lower: string) => boolean) | null
}

const PRESETS: ReadonlyArray<string> = ["standard", "rfc", "unicode"]

export function compileEmailTemplate(template?: EmailTemplate): CompiledTemplate {
    if (template == null) return { syntax: "standard", quotedLocal: false, accept: null }
    if (typeof template === "function") return { syntax: "standard", quotedLocal: false, accept: byPredicate(template) }
    if (typeof template === "string") {
        if (PRESETS.includes(template)) return { syntax: template as LocalSyntax, quotedLocal: false, accept: null }
        return { syntax: "standard", quotedLocal: false, accept: byPatterns([template], []) }
    }
    if (isStringList(template)) return { syntax: "standard", quotedLocal: false, accept: byPatterns(template, []) }
    let obj = template as EmailTemplateObject
    let checks: Array<(parts: EmailParts, lower: string) => boolean> = []
    if (obj.domains && obj.domains.length) checks.push(byDomains(obj.domains))
    if (obj.patterns && obj.patterns.length) checks.push(byPatterns(obj.patterns, []))
    if (obj.exclude && obj.exclude.length) checks.push(byPatterns(["*"], obj.exclude))
    if (obj.test) checks.push(byPredicate(obj.test))
    return {
        syntax: obj.syntax ?? "standard",
        quotedLocal: obj.quotedLocal === true,
        accept: checks.length ? (parts, lower) => checks.every((check) => check(parts, lower)) : null,
    }
}

function isStringList(value: unknown): value is ReadonlyArray<string> {
    return Array.isArray(value) && value.every((item) => typeof item === "string")
}

function byPredicate(test: EmailPredicate): (parts: EmailParts) => boolean {
    return (parts) => test(parts) === true
}

function byDomains(domains: ReadonlyArray<string>): (parts: EmailParts) => boolean {
    let exact = new Set<string>()
    let suffixes: Array<string> = []
    let any = false
    for (let raw of domains) {
        let d = raw.trim().toLowerCase().replace(/^@/, "")
        if (d === "*") any = true
        else if (d.startsWith("*.")) suffixes.push(d.slice(1))
        else exact.add(d)
    }
    return (parts) => {
        if (any) return true
        let domain = parts.domain.toLowerCase()
        if (exact.has(domain)) return true
        for (let s of suffixes) if (domain.length > s.length && domain.endsWith(s)) return true
        return false
    }
}

function byPatterns(
    allow: ReadonlyArray<string>,
    deny: ReadonlyArray<string>,
): (parts: EmailParts, lower: string) => boolean {
    let a = allow.map((p) => p.trim().toLowerCase())
    let d = deny.map((p) => p.trim().toLowerCase())
    return (_parts, lower) => a.some((p) => wildcardMatch(p, lower)) && !d.some((p) => wildcardMatch(p, lower))
}

export function wildcardMatch(pattern: string, text: string): boolean {
    let p = 0
    let s = 0
    let star = -1
    let mark = 0
    while (s < text.length) {
        let pc = pattern.charCodeAt(p)
        if (p < pattern.length && (pc === 63 || pc === text.charCodeAt(s))) {
            p++
            s++
        } else if (p < pattern.length && pc === 42) {
            star = p++
            mark = s
        } else if (star !== -1) {
            p = star + 1
            s = ++mark
        } else {
            return false
        }
    }
    while (p < pattern.length && pattern.charCodeAt(p) === 42) p++
    return p === pattern.length
}
