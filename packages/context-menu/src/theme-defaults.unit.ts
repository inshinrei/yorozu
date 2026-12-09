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
const block = (sel: RegExp): string => css.match(sel)?.[0] ?? ""
const v = (b: string, n: string): string => b.match(new RegExp(`${n}:\\s*([^;]+);`))?.[1]?.trim() ?? ""
const light = block(/\[data-yorozu-menu\] \{[^}]*\}/)
const dark = block(/:where\(\[data-theme="dark"\]\) \[data-yorozu-menu\][^{]*\{[^}]*\}/)

describe("menu theme defaults", () => {
    it("light by default, dark from prefers-color-scheme, data-theme overrides either", () => {
        expect(css).toMatch(/@media \(prefers-color-scheme: dark\) \{\s*\[data-yorozu-menu\]/)
        expect(dark).toContain('[data-yorozu-menu][data-theme="dark"]')
        expect(css).toContain(':where([data-theme="light"]) [data-yorozu-menu]')
    })
    it("radius 12 / item 7, no hairline divider", () => {
        expect(v(light, "--yorozu-menu-radius")).toBe("0.75rem")
        expect(v(light, "--yorozu-menu-item-radius")).toBe("0.4375rem")
        expect(v(light, "--yorozu-menu-divider")).toBe("transparent")
    })
    for (let [name, b, page] of [
        ["light", light, "#ffffff"],
        ["dark", dark, "#000000"],
    ] as const) {
        const get = (n: string): string => v(b, n) || v(light, n)
        it(`${name}: text, hover, focus and disabled text are AA on the menu glass over a ${page} page`, () => {
            let bg = get("--yorozu-menu-bg")
            expect(contrast([bg], get("--yorozu-menu-color"), page)).toBeGreaterThanOrEqual(4.5)
            expect(
                contrast([bg, get("--yorozu-menu-item-hover")], get("--yorozu-menu-color"), page),
            ).toBeGreaterThanOrEqual(4.5)
            expect(
                contrast([bg, get("--yorozu-menu-item-focus")], get("--yorozu-menu-item-focus-color"), page),
            ).toBeGreaterThanOrEqual(4.5)
            expect(
                contrast([bg, get("--yorozu-menu-destructive")], get("--yorozu-menu-destructive-focus-color"), page),
            ).toBeGreaterThanOrEqual(4.5)
            let op = parseFloat(get("--yorozu-menu-disabled-opacity"))
            let c = get("--yorozu-menu-color")
            let rgb = c
                .replace("#", "")
                .match(/../g)!
                .map((h) => parseInt(h, 16))
            expect(contrast([bg], `rgba(${rgb.join(", ")}, ${op})`, page)).toBeGreaterThanOrEqual(4.5)
        })
    }
})
