export const CH_LOCAL: number = 1
export const CH_LOCAL_RFC: number = 2
export const CH_DOMAIN: number = 4
export const CH_BREAK: number = 8

export const ASCII: Uint8Array = /* @__PURE__ */ buildAscii()

function buildAscii(): Uint8Array {
    let t = new Uint8Array(128)
    let mark = (chars: string, bit: number): void => {
        for (let i = 0; i < chars.length; i++) t[chars.charCodeAt(i)] |= bit
    }
    for (let c = 48; c <= 57; c++) t[c] |= CH_LOCAL | CH_DOMAIN
    for (let c = 65; c <= 90; c++) t[c] |= CH_LOCAL | CH_DOMAIN
    for (let c = 97; c <= 122; c++) t[c] |= CH_LOCAL | CH_DOMAIN
    mark("._%+-'", CH_LOCAL)
    mark("-.", CH_DOMAIN)
    mark("!#$&*/=?^`{|}~", CH_LOCAL_RFC)
    for (let c = 0; c <= 32; c++) t[c] |= CH_BREAK
    t[127] |= CH_BREAK
    mark(',;<>()[]"', CH_BREAK)
    return t
}

export function isWideBreak(c: number): boolean {
    if (c === 0x85 || c === 0xa0 || c === 0xab || c === 0xbb || c === 0x1680 || c === 0x3000 || c === 0xfeff)
        return true
    if (c >= 0x2000 && c <= 0x200b) return true
    if (c >= 0x2018 && c <= 0x201f) return true
    if (c === 0x2028 || c === 0x2029 || c === 0x202f || c === 0x205f || c === 0x2039 || c === 0x203a) return true
    if (c === 0x3001 || c === 0x3002 || (c >= 0x3008 && c <= 0x3011)) return true
    return c === 0xff08 || c === 0xff09 || c === 0xff0c || c === 0xff1b || c === 0xff1c || c === 0xff1e
}

export function isBreak(c: number): boolean {
    return c < 128 ? (ASCII[c] & CH_BREAK) !== 0 : isWideBreak(c)
}
