import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

let here = dirname(fileURLToPath(import.meta.url))
let pkgRoot = join(here, "..")

let tokenNames = [
    "--yorozu-confirm-min-width",
    "--yorozu-confirm-max-width",
    "--yorozu-confirm-padding",
    "--yorozu-confirm-radius",
    "--yorozu-confirm-z",
    "--yorozu-confirm-color",
    "--yorozu-confirm-font-family",
    "--yorozu-confirm-font-size",
    "--yorozu-confirm-bg",
    "--yorozu-confirm-blur",
    "--yorozu-confirm-saturate",
    "--yorozu-confirm-border",
    "--yorozu-confirm-shadow",
    "--yorozu-confirm-title-weight",
    "--yorozu-confirm-title-size",
    "--yorozu-confirm-title-line",
    "--yorozu-confirm-desc-color",
    "--yorozu-confirm-desc-size",
    "--yorozu-confirm-desc-line",
    "--yorozu-confirm-desc-margin",
    "--yorozu-confirm-actions-margin",
    "--yorozu-confirm-danger-bg",
    "--yorozu-confirm-danger-color",
    "--yorozu-confirm-danger-focus-bg",
    "--yorozu-confirm-danger-focus-color",
    "--yorozu-confirm-danger-focus-outline",
    "--yorozu-confirm-danger-radius",
    "--yorozu-confirm-danger-padding",
    "--yorozu-confirm-danger-size",
    "--yorozu-confirm-danger-min-width",
    "--yorozu-confirm-disabled-opacity",
]

describe("default iOS liquid-glass confirm styles", () => {
    it("tokens.css defines each --yorozu-confirm-* variable and dark scheme", () => {
        let css = readFileSync(join(here, "tokens.css"), "utf8")
        for (let name of tokenNames) {
            expect(css).toContain(name)
        }
        expect(css).toContain("--yorozu-confirm-z: 1100")
        expect(css).toContain("--yorozu-confirm-blur: 20px")
        expect(css).toContain("--yorozu-confirm-saturate: 180%")
        expect(css).toContain("--yorozu-confirm-danger-bg: #ff3b30")
        expect(css).toContain(
            "--yorozu-confirm-danger-focus-bg: color-mix(in srgb, var(--yorozu-confirm-danger-bg) 80%, black)",
        )
        expect(css).toContain("--yorozu-confirm-danger-focus-color: var(--yorozu-confirm-danger-color)")
        expect(css).toContain("--yorozu-confirm-danger-focus-outline: none")
        expect(css).toContain("--yorozu-confirm-bg: rgba(255, 255, 255, 0.72)")
        expect(css).toContain("prefers-color-scheme: dark")
    })

    it("default.css imports tokens and applies glass without focus ring or host tokens", () => {
        let css = readFileSync(join(here, "default.css"), "utf8")
        expect(css).toContain('@import "./tokens.css"')
        expect(css).toContain("backdrop-filter")
        expect(css).toContain("-webkit-backdrop-filter")
        expect(css).toContain("outline: none")
        expect(css).toContain("[data-yorozu-confirm]")
        expect(css).toContain("[data-yorozu-confirm-danger]")
        expect(css).not.toContain("outline: auto")
        expect(css).not.toContain("outline-offset")
        expect(css).not.toContain("--vkui")
        expect(css).not.toContain("vkui")
        expect(css).toContain("[data-yorozu-confirm-root]")
        expect(css).toContain("[data-yorozu-confirm-backdrop]")
        expect(css).toContain("[data-yorozu-confirm].closing")
        expect(css).toContain("[data-yorozu-confirm-title]")
        expect(css).toContain("[data-yorozu-confirm-desc]")
        expect(css).toContain("[data-yorozu-confirm-actions]")
        expect(css).toContain("[data-yorozu-confirm-danger]:disabled")
    })

    it("danger focus fill is a token and static in both motion modes", () => {
        let css = readFileSync(join(here, "default.css"), "utf8")
        let focus = css.match(/\[data-yorozu-confirm-danger\]:focus-visible\s*\{[^}]*\}/)?.[0] ?? ""
        expect(focus).toContain(
            "background: var(--yorozu-confirm-danger-focus-bg, color-mix(in srgb, var(--yorozu-confirm-danger-bg) 80%, black))",
        )
        expect(focus).toContain("color: var(--yorozu-confirm-danger-focus-color, var(--yorozu-confirm-danger-color))")
        expect(focus).toContain("outline: var(--yorozu-confirm-danger-focus-outline, none)")
        expect(focus).not.toContain("transition")
        expect(focus).not.toContain("outline: auto")
        expect(focus).not.toContain("animation")

        let reduced =
            [...css.matchAll(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\n\}/g)]
                .map((match) => match[0])
                .find((block) => block.includes("[data-yorozu-confirm-danger]:focus-visible")) ?? ""
        expect(reduced).toContain(
            "background: var(--yorozu-confirm-danger-focus-bg, color-mix(in srgb, var(--yorozu-confirm-danger-bg) 80%, black))",
        )
        expect(reduced).toContain("color: var(--yorozu-confirm-danger-focus-color, var(--yorozu-confirm-danger-color))")
        expect(reduced).toContain("outline: var(--yorozu-confirm-danger-focus-outline, none)")
        expect(reduced).toContain("transition: none")
        expect(reduced).not.toContain("@keyframes")

        let forced =
            [...css.matchAll(/@media \(forced-colors: active\) \{[\s\S]*?\n\}/g)]
                .map((match) => match[0])
                .find((block) => block.includes("[data-yorozu-confirm-danger]:focus-visible")) ?? ""
        expect(forced).toContain("outline: 2px solid CanvasText")
        expect(forced).not.toContain("outline: none")
    })

    it("package.json exports tokens.css and default.css", () => {
        let pkg = JSON.parse(readFileSync(join(pkgRoot, "package.json"), "utf8")) as {
            exports: Record<string, string>
        }
        expect(pkg.exports["./tokens.css"]).toBe("./src/tokens.css")
        expect(pkg.exports["./default.css"]).toBe("./src/default.css")
    })
})
