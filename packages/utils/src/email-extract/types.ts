/** Where an address was found. Offsets are UTF-16 code units in the decoded text (after the html entity pass for `html`). */
export interface EmailSource {
    offset: number
    /** 1-based line of the token start. CRLF, CR, LF, NEL, U+2028 and U+2029 each end a line. */
    line: number
    /** 1-based CSV/TSV row (header is row 1) and 0-based column, only for csv and tsv. */
    row?: number
    column?: number
}

export interface ExtractedEmail {
    /** Address as written, with the domain lowercased. */
    email: string
    /** Dedupe key: lowercased domain (IDN as ASCII when available) and the local part per DedupeOptions. */
    key: string
    local: string
    domain: string
    /** Display name found next to the address: "Name <a@b.c>", vCard FN/N, a CSV name column, an eml header. */
    name?: string
    /** First place it was seen. */
    source: EmailSource
    occurrences: number
}

export type InvalidReason =
    | "local-empty"
    | "local-too-long"
    | "local-dots"
    | "local-chars"
    | "local-unicode"
    | "quoted-local"
    | "domain-empty"
    | "domain-too-long"
    | "domain-label"
    | "domain-literal"
    | "tld"
    | "multiple-at"
    | "too-long"
    | "asset-name"
    | "template"

export interface InvalidCandidate {
    /** The token, cut to 80 code units. */
    text: string
    reason: InvalidReason
    source: EmailSource
}

export type EmailSourceFormat = "auto" | "txt" | "csv" | "tsv" | "vcf" | "json" | "html" | "eml"
export type ResolvedFormat = Exclude<EmailSourceFormat, "auto">

export interface ExtractStats {
    format: ResolvedFormat
    encoding: string
    bytes: number
    chars: number
    lines: number
    /** Tokens that contained an '@' and were checked. */
    candidates: number
    /** Unique addresses kept (= emails.length). */
    unique: number
    /** Valid addresses dropped as repeats of an earlier key. */
    duplicates: number
    invalid: number
    /** Valid syntax, rejected by the template. Also counted in invalid. */
    filtered: number
    /** True when `limit` stopped the run. */
    truncated: boolean
    /** CSV columns that were scanned (names when a header was found). */
    columns?: Array<string | number>
    ms: number
}

export interface ExtractResult {
    emails: Array<ExtractedEmail>
    /** Up to `maxInvalid` entries; stats.invalid has the full count. */
    invalid: Array<InvalidCandidate>
    duplicates: number
    stats: ExtractStats
}

export interface ExtractProgress {
    /** Bytes read (Blob/stream/bytes) or characters scanned (string). */
    loaded: number
    total?: number
    emails: number
    invalid: number
}

export interface EmailParts {
    email: string
    local: string
    domain: string
    name?: string
}

export type EmailPredicate = (email: EmailParts) => boolean

/** Local-part syntax. standard: A–Z a–z 0–9 . _ % + - ' (dot-atom subset). rfc: full RFC 5322 dot-atom atext. unicode: rfc plus non-ASCII (RFC 6531). */
export type LocalSyntax = "standard" | "rfc" | "unicode"

export interface EmailTemplateObject {
    syntax?: LocalSyntax
    /** Accept "local"@domain. Off by default. */
    quotedLocal?: boolean
    /** Allowed domains. "company.com" is exact, "*.company.com" is any subdomain, "*" is any. */
    domains?: ReadonlyArray<string>
    /** Wildcard patterns over the whole lowercased address; '*' matches any run, '?' one character. Any match keeps it. */
    patterns?: ReadonlyArray<string>
    /** Patterns that reject. Checked after domains and patterns. */
    exclude?: ReadonlyArray<string>
    test?: EmailPredicate
}

/**
 * "standard" (default), "rfc", "unicode", a wildcard pattern such as "*@company.com",
 * a list of patterns (any match), an object, or a predicate.
 */
export type EmailTemplate = LocalSyntax | string | ReadonlyArray<string> | EmailTemplateObject | EmailPredicate

export interface DedupeOptions {
    /** Compare local parts case-insensitively. Default true (every large provider does). */
    lowercaseLocal?: boolean
    /** Treat a+tag@x.com as a@x.com. Default false. */
    foldPlusTags?: boolean
}

export interface CsvOptions {
    delimiter?: "," | ";" | "\t" | "|"
    /** "auto": only columns whose header looks like email when there are any, else all. */
    columns?: "auto" | "all" | ReadonlyArray<number | string>
    header?: boolean | "auto"
}

export interface ExtractEmailsOptions {
    template?: EmailTemplate
    format?: EmailSourceFormat
    /** Default true = { lowercaseLocal: true, foldPlusTags: false }. false keeps every occurrence. */
    dedupe?: boolean | DedupeOptions
    /** Most unique addresses to return. Default 100 000. */
    limit?: number
    /** Most invalid entries kept in the result list. Default 200. */
    maxInvalid?: number
    /** Biggest Blob/bytes input. Default 64 MiB. */
    maxBytes?: number
    /** TextDecoder label used when there is no BOM. Default "utf-8". */
    encoding?: string
    csv?: CsvOptions
    /** Used for format detection when the input is not a File. */
    fileName?: string
    signal?: AbortSignal
    onProgress?: (progress: ExtractProgress) => void
    /** Read size for Blob/stream and slice size for strings. Default 256 KiB. */
    chunkSize?: number
}

export type ExtractInput = string | Blob | ReadableStream<Uint8Array> | ArrayBuffer | Uint8Array
