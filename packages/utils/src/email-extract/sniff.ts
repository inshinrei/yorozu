export type SniffResult =
    | { kind: "text"; encoding: string; bom: number }
    | { kind: "binary"; detected: "xlsx" | "zip" | "pdf" | "image" | "gzip" | "xls" | "binary" }

export function sniffBytes(head: Uint8Array, fallbackEncoding = "utf-8"): SniffResult {
    let b = head
    if (b.length >= 3 && b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf)
        return { kind: "text", encoding: "utf-8", bom: 3 }
    if (b.length >= 2 && b[0] === 0xff && b[1] === 0xfe) return { kind: "text", encoding: "utf-16le", bom: 2 }
    if (b.length >= 2 && b[0] === 0xfe && b[1] === 0xff) return { kind: "text", encoding: "utf-16be", bom: 2 }
    if (b.length >= 4 && b[0] === 0x50 && b[1] === 0x4b && (b[2] === 3 || b[2] === 5 || b[2] === 7)) {
        return {
            kind: "binary",
            detected: containsAscii(b, "xl/") || containsAscii(b, "[Content_Types]") ? "xlsx" : "zip",
        }
    }
    if (b.length >= 4 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46)
        return { kind: "binary", detected: "pdf" }
    if (b.length >= 2 && b[0] === 0x1f && b[1] === 0x8b) return { kind: "binary", detected: "gzip" }
    if (b.length >= 4 && b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0)
        return { kind: "binary", detected: "xls" }
    if (isImage(b)) return { kind: "binary", detected: "image" }
    let n = Math.min(b.length, 8192)
    let evenZero = 0
    let oddZero = 0
    let control = 0
    for (let i = 0; i < n; i++) {
        let c = b[i]
        if (c === 0) {
            if (i % 2 === 0) evenZero++
            else oddZero++
        } else if (c < 32 && c !== 9 && c !== 10 && c !== 13 && c !== 12 && c !== 27) control++
    }
    let half = n / 2
    if (n >= 4 && oddZero > half * 0.3 && evenZero < half * 0.05) return { kind: "text", encoding: "utf-16le", bom: 0 }
    if (n >= 4 && evenZero > half * 0.3 && oddZero < half * 0.05) return { kind: "text", encoding: "utf-16be", bom: 0 }
    if (evenZero + oddZero > 0 || control > n * 0.05) return { kind: "binary", detected: "binary" }
    return { kind: "text", encoding: fallbackEncoding, bom: 0 }
}

function isImage(b: Uint8Array): boolean {
    if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return true
    if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return true
    if (b.length >= 4 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) return true
    return (
        b.length >= 12 &&
        b[0] === 0x52 &&
        b[1] === 0x49 &&
        b[2] === 0x46 &&
        b[3] === 0x46 &&
        b[8] === 0x57 &&
        b[9] === 0x45
    )
}

function containsAscii(b: Uint8Array, needle: string): boolean {
    let n = Math.min(b.length, 8192)
    outer: for (let i = 0; i + needle.length <= n; i++) {
        for (let j = 0; j < needle.length; j++) if (b[i + j] !== needle.charCodeAt(j)) continue outer
        return true
    }
    return false
}
