import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"
let css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "tokens.css"), "utf8")

type RGBA = [number, number, number, number]

function parse(c: string): RGBA {
    c = c.trim()
    let m = c.match(/^rgba?\(([^)]+)\)$/)
    if (m) {
        let p = m[1]!.split(",").map((x) => parseFloat(x))
        return [p[0]!, p[1]!, p[2]!, p[3] ?? 1]
    }
    let h = c.replace("#", "")
    if (h.length === 3) h = [...h].map((x) => x + x).join("")
    let n = [0, 2, 4, 6].map((i) => (i < h.length ? parseInt(h.slice(i, i + 2), 16) : 255))
    return [n[0]!, n[1]!, n[2]!, n[3]! / 255]
}

function over(top: string, base: [number, number, number]): [number, number, number] {
    let [r, g, b, a] = parse(top)
    return [r * a + base[0] * (1 - a), g * a + base[1] * (1 - a), b * a + base[2] * (1 - a)]
}

function lum([r, g, b]: [number, number, number]): number {
    let f = (v: number): number => {
        v /= 255
        return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
    }
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}

function contrast(layers: string[], fg: string, page: string): number {
    let p = parse(page)
    let bg: [number, number, number] = [p[0], p[1], p[2]]
    for (let l of layers) bg = over(l, bg)
    let f = over(fg, bg)
    let [a, b] = [lum(bg), lum(f)].sort((x, y) => y - x)
    return (a! + 0.05) / (b! + 0.05)
}

function tokenValue(css: string, selector: string, name: string): string {
    let blocks = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) =>
        m[1]!
            .trim()
            .split(/,\s*/)
            .some((s) => s.trim() === selector || s.trim().endsWith(selector)),
    )
    for (let b of blocks) {
        let m = b[2]!.match(new RegExp(`${name.replace(/[-]/g, "\\-")}:\\s*([^;]+);`))
        if (m) return m[1]!.trim()
    }
    return ""
}

describe("@yorozu/ui theme defaults", () => {
    it("cropper dims .55 in light and .62 in dark, with data-theme overrides", () => {
        expect(css).toContain("--yorozu-avatar-crop-dim: rgba(0, 0, 0, 0.55)")
        expect(css).toContain("--yorozu-avatar-crop-dim: rgba(0, 0, 0, 0.62)")
        expect(css).toContain(':where([data-theme="dark"]) [data-yorozu-avatar-crop]')
        expect(css).toContain('[data-yorozu-avatar-crop][data-theme="light"]')
    })
    it("light scrollbar hover thumb reaches 3:1 on the hot track", () => {
        let thumb = tokenValue(css, "[data-yorozu-scroll-rail]", "--yorozu-scroll-thumb-hover-bg")
        expect(thumb).toBe("rgba(0, 0, 0, 0.43)")
        for (let bg of ["#fcfcfc", "#f4f4f4", "#ffffff"])
            expect(contrast(["rgba(0, 0, 0, 0.05)", thumb], bg, bg)).toBeGreaterThanOrEqual(3)
    })
})
