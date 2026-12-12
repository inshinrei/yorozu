export function encodeWaveform(units: ArrayLike<number>, bits: 5 = 5): Uint8Array {
    let width = bits
    let count = units.length
    let bytes = new Uint8Array(Math.ceil((count * width) / 8))
    let max = (1 << width) - 1
    for (let i = 0; i < count; i++) {
        let sample = units[i] ?? 0
        let clamped = Number.isFinite(sample) ? Math.min(1, Math.max(0, sample)) : 0
        let value = Math.round(clamped * max)
        let bit = i * width
        let word = value << (bit & 7)
        let lo = bit >> 3
        bytes[lo] = (bytes[lo] ?? 0) | (word & 255)
        let hi = lo + 1
        if (hi < bytes.length) bytes[hi] = (bytes[hi] ?? 0) | (word >> 8)
    }
    return bytes
}

export function decodeWaveform(encoded5bit: Uint8Array): number[] {
    let bitsCount = encoded5bit.length * 8
    let valuesCount = Math.floor(bitsCount / 5)
    if (!valuesCount) return []

    let result: number[] = []
    for (let i = 0; i < valuesCount; i++) {
        let byteIndex = Math.floor((i * 5) / 8)
        let bitShift = (i * 5) % 8
        let lo = encoded5bit[byteIndex] ?? 0
        let hi = encoded5bit[byteIndex + 1] ?? 0
        result.push(((lo + (hi << 8)) >> bitShift) & 0x1f)
    }
    return result
}
