import { EmailExtractError } from "./errors"
import { createEmailExtractor } from "./extractor"
import { sniffBytes } from "./sniff"
import type { ExtractEmailsOptions, ExtractInput, ExtractResult } from "./types"

const DEFAULT_CHUNK = 256 * 1024
const DEFAULT_MAX_BYTES = 64 * 1024 * 1024
const YIELD_AFTER_MS = 12

const BINARY_MESSAGES: Record<string, string> = {
    xlsx: "This is an Excel workbook. Save it as CSV and try again.",
    xls: "This is an old Excel workbook. Save it as CSV and try again.",
    zip: "This is a zip archive. Unzip it and choose the CSV, TXT or VCF inside.",
    pdf: "PDF isn't supported. Copy the text and paste it instead.",
    image: "This is an image, not a list of addresses.",
    gzip: "This file is compressed. Unpack it first.",
    binary: "This file isn't text.",
}

/** Sync variant for strings that are already in memory (paste). Same result as extractEmails(string). */
export function extractEmailsFromString(
    text: string,
    options: Omit<ExtractEmailsOptions, "signal" | "onProgress"> = {},
): ExtractResult {
    let ex = createEmailExtractor(options, { encoding: "utf-16", bytes: text.length * 2 })
    let size = options.chunkSize ?? DEFAULT_CHUNK
    for (let i = 0; i < text.length && ex.open; i += size) ex.push(text.slice(i, i + size))
    return ex.finish()
}

export async function extractEmails(input: ExtractInput, options: ExtractEmailsOptions = {}): Promise<ExtractResult> {
    let signal = options.signal
    let size = options.chunkSize ?? DEFAULT_CHUNK
    let maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES
    let lastYield = now()
    let checkpoint = async (): Promise<void> => {
        throwIfAborted(signal)
        if (now() - lastYield >= YIELD_AFTER_MS) {
            await new Promise<void>((resolve) => setTimeout(resolve, 0))
            lastYield = now()
            throwIfAborted(signal)
        }
    }
    throwIfAborted(signal)

    if (typeof input === "string") {
        let ex = createEmailExtractor(options, { encoding: "utf-16", bytes: input.length * 2 })
        for (let i = 0; i < input.length && ex.open; i += size) {
            ex.push(input.slice(i, i + size))
            options.onProgress?.({
                loaded: Math.min(input.length, i + size),
                total: input.length,
                emails: ex.found,
                invalid: ex.invalidCount,
            })
            await checkpoint()
        }
        return ex.finish()
    }

    let total: number | undefined
    let fileName = options.fileName
    let mime: string | undefined
    let reader: ReadableStreamDefaultReader<Uint8Array>
    if (typeof Blob !== "undefined" && input instanceof Blob) {
        total = input.size
        mime = input.type || undefined
        fileName ??= (input as Blob & { name?: string }).name
        if (total > maxBytes)
            throw new EmailExtractError("too-large", `File is ${byteSize(total)}; the limit is ${byteSize(maxBytes)}.`)
        reader = blobReader(input, size)
    } else if (input instanceof ArrayBuffer || input instanceof Uint8Array) {
        let bytes = input instanceof Uint8Array ? input : new Uint8Array(input)
        total = bytes.byteLength
        if (total > maxBytes)
            throw new EmailExtractError("too-large", `Input is ${byteSize(total)}; the limit is ${byteSize(maxBytes)}.`)
        reader = bytesReader(bytes, size)
    } else {
        reader = (input as ReadableStream<Uint8Array>).getReader()
    }

    let decoder: TextDecoder | null = null
    let ex: ReturnType<typeof createEmailExtractor> | null = null
    let loaded = 0
    let first = true
    try {
        while (true) {
            let { value, done } = await reader.read()
            if (done) break
            if (!value || !value.byteLength) continue
            loaded += value.byteLength
            if (loaded > maxBytes) throw new EmailExtractError("too-large", `Input is over ${byteSize(maxBytes)}.`)
            if (first) {
                first = false
                let sniff = sniffBytes(value.subarray(0, 8192), options.encoding ?? "utf-8")
                if (sniff.kind === "binary") {
                    throw new EmailExtractError(
                        sniff.detected === "binary" ? "binary" : "unsupported-format",
                        BINARY_MESSAGES[sniff.detected],
                        sniff.detected,
                    )
                }
                decoder = new TextDecoder(sniff.encoding)
                ex = createEmailExtractor({ ...options, fileName }, { encoding: sniff.encoding, bytes: total, mime })
            }
            ex!.push(decoder!.decode(value, { stream: true }))
            options.onProgress?.({ loaded, total, emails: ex!.found, invalid: ex!.invalidCount })
            if (!ex!.open) break
            await checkpoint()
        }
    } finally {
        reader.releaseLock?.()
    }
    if (!ex)
        ex = createEmailExtractor({ ...options, fileName }, { encoding: options.encoding ?? "utf-8", bytes: 0, mime })
    else ex.push(decoder!.decode())
    let result = ex.finish()
    result.stats.bytes = loaded
    return result
}

/** Reads with Blob.slice so chunk size (and progress granularity) is ours, not the engine's. */
function blobReader(blob: Blob, size: number): ReadableStreamDefaultReader<Uint8Array> {
    let offset = 0
    return new ReadableStream<Uint8Array>({
        async pull(controller): Promise<void> {
            if (offset >= blob.size) return controller.close()
            let part = new Uint8Array(await blob.slice(offset, offset + size).arrayBuffer())
            offset += size
            controller.enqueue(part)
        },
    }).getReader()
}

function bytesReader(bytes: Uint8Array, size: number): ReadableStreamDefaultReader<Uint8Array> {
    let offset = 0
    return new ReadableStream<Uint8Array>({
        pull(controller): void {
            if (offset >= bytes.byteLength) return controller.close()
            controller.enqueue(bytes.subarray(offset, offset + size))
            offset += size
        },
    }).getReader()
}

function throwIfAborted(signal?: AbortSignal): void {
    if (signal?.aborted) throw signal.reason ?? new DOMException("The operation was aborted.", "AbortError")
}

function byteSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1048576) return `${Math.round((bytes / 1024) * 10) / 10} KB`
    return `${Math.round((bytes / 1048576) * 10) / 10} MB`
}

function now(): number {
    return typeof performance !== "undefined" ? performance.now() : Date.now()
}
