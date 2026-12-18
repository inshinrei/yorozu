import { EmailExtractError } from "./errors"
import { extractEmails } from "./extract"
import type { ExtractEmailsOptions, ExtractResult } from "./types"

/**
 * The part of `DataTransfer` a paste or drop event gives (`event.clipboardData`). Structural on purpose:
 * tests and non-DOM hosts can pass a plain object.
 */
export interface ClipboardDataLike {
    getData(format: string): string
    files?: ArrayLike<Blob & { name?: string }>
    items?: ArrayLike<{ kind: string; getAsFile(): (Blob & { name?: string }) | null }>
}

export type ClipboardSource =
    | { kind: "file"; file: Blob & { name?: string }; files: Array<Blob & { name?: string }> }
    | { kind: "text"; text: string }
    | { kind: "html"; text: string }
    | { kind: "empty" }

const HAS_AT = /@|\uFF20/u
const HTML_ADDRESS = /@|\uFF20|mailto:|&#0*64;|&#x0*40;|%40/iu
const REFUSED_FILE_EXT: ReadonlySet<string> = /* @__PURE__ */ new Set([
    "png",
    "jpg",
    "jpeg",
    "gif",
    "webp",
    "svg",
    "avif",
    "heic",
    "pdf",
    "zip",
    "gz",
    "xlsx",
    "xls",
])

function filesOf(data: ClipboardDataLike): Array<Blob & { name?: string }> {
    let files = data.files ? Array.from(data.files) : []
    if (!files.length && data.items) {
        for (let item of Array.from(data.items)) {
            if (item.kind !== "file") continue
            let file = item.getAsFile()
            if (file) files.push(file)
        }
    }
    return files
}

function read(data: ClipboardDataLike, type: string): string {
    try {
        return data.getData(type) || ""
    } catch {
        return ""
    }
}

function textSource(data: ClipboardDataLike): ClipboardSource {
    let plain = read(data, "text/plain") || read(data, "text")
    let html = read(data, "text/html")
    if (HAS_AT.test(plain)) return { kind: "text", text: plain }
    if (html && HTML_ADDRESS.test(html)) return { kind: "html", text: html }
    if (plain.trim()) return { kind: "text", text: plain }
    if (html.trim()) return { kind: "html", text: html }
    return { kind: "empty" }
}

function addressSource(
    data: ClipboardDataLike,
): { kind: "text"; text: string } | { kind: "html"; text: string } | null {
    let picked = textSource(data)
    if (picked.kind === "text" && HAS_AT.test(picked.text)) return picked
    if (picked.kind === "html" && HTML_ADDRESS.test(picked.text)) return picked
    return null
}

function fileLooksRefused(file: Blob & { name?: string }): boolean {
    let type = (file.type || "").toLowerCase()
    if (type.startsWith("image/")) return true
    if (
        type === "application/pdf" ||
        type === "application/zip" ||
        type === "application/x-zip-compressed" ||
        type === "application/gzip" ||
        type === "application/x-gzip" ||
        type === "application/vnd.ms-excel" ||
        type === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    )
        return true
    let name = file.name || ""
    let dot = name.lastIndexOf(".")
    return dot !== -1 && REFUSED_FILE_EXT.has(name.slice(dot + 1).toLowerCase())
}

export function readClipboardSource(data: ClipboardDataLike | null | undefined): ClipboardSource {
    if (!data || typeof data.getData !== "function") return { kind: "empty" }
    let files = filesOf(data)
    if (files.length) {
        let address = addressSource(data)
        if (address && fileLooksRefused(files[0])) return address
        return { kind: "file", file: files[0], files }
    }
    return textSource(data)
}

export interface ClipboardExtractResult extends ExtractResult {
    /** Which clipboard representation was read. `empty` gives an empty result instead of throwing. */
    source: ClipboardSource["kind"]
    /** Name of the pasted file, when `source` is `file`. */
    fileName?: string
}

/**
 * Extracts addresses from `event.clipboardData` in a `paste` handler. Call it synchronously from the handler
 * (clipboard data is only readable during the event) and `await` the returned promise afterwards.
 * HTML payloads are parsed as HTML (links, `mailto:`, entities).
 */
export async function extractEmailsFromClipboard(
    data: ClipboardDataLike | null | undefined,
    options: ExtractEmailsOptions = {},
): Promise<ClipboardExtractResult> {
    let source = readClipboardSource(data)
    if (source.kind === "empty") {
        let result = await extractEmails("", options)
        return { ...result, source: "empty" }
    }
    if (source.kind === "file") {
        try {
            let result = await extractEmails(source.file, { fileName: source.file.name, ...options })
            return { ...result, source: "file", fileName: source.file.name }
        } catch (error) {
            let address = data ? addressSource(data) : null
            if (!address || !isRefusedPayload(error)) throw error
            return extractTextSource(address, options)
        }
    }
    return extractTextSource(source, options)
}

function isRefusedPayload(error: unknown): boolean {
    return error instanceof EmailExtractError && (error.code === "binary" || error.code === "unsupported-format")
}

async function extractTextSource(
    source: { kind: "text"; text: string } | { kind: "html"; text: string },
    options: ExtractEmailsOptions,
): Promise<ClipboardExtractResult> {
    if (source.kind === "html") {
        let result = await extractEmails(source.text, { format: "html", ...options })
        return { ...result, source: "html" }
    }
    let result = await extractEmails(source.text, options)
    return { ...result, source: "text" }
}
