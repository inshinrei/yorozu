import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

let here = dirname(fileURLToPath(import.meta.url))
let pkgRoot = join(here, "..")

let tokenNames = [
    "--yorozu-toast-z",
    "--yorozu-toast-inset",
    "--yorozu-toast-gap",
    "--yorozu-toast-max-inline",
    "--yorozu-toast-radius",
    "--yorozu-toast-padding",
    "--yorozu-toast-min-block",
    "--yorozu-toast-item-gap",
    "--yorozu-toast-color",
    "--yorozu-toast-font-family",
    "--yorozu-toast-font-size",
    "--yorozu-toast-line",
    "--yorozu-toast-bg",
    "--yorozu-toast-blur",
    "--yorozu-toast-saturate",
    "--yorozu-toast-border",
    "--yorozu-toast-shadow",
    "--yorozu-toast-close-color",
    "--yorozu-toast-close-hover",
    "--yorozu-toast-close-size",
    "--yorozu-toast-close-gutter",
    "--yorozu-toast-close-inset",
    "--yorozu-toast-close-ms",
    "--yorozu-toast-close-ease",
    "--yorozu-toast-action-decoration",
    "--yorozu-toast-action-focus-bg",
    "--yorozu-toast-action-focus-color",
    "--yorozu-toast-action-focus-outline",
    "--yorozu-toast-progress-size",
    "--yorozu-toast-progress",
    "--yorozu-toast-stack-offset",
]

describe("default iOS liquid-glass toast styles", () => {
    it("tokens.css defines each --yorozu-toast-* variable and dark scheme", () => {
        let css = readFileSync(join(here, "tokens.css"), "utf8")
        for (let name of tokenNames) {
            expect(css).toContain(name)
        }
        expect(css).toContain("--yorozu-toast-z: 1200")
        expect(css).toContain("--yorozu-toast-blur: 20px")
        expect(css).toContain("--yorozu-toast-saturate: 180%")
        expect(css).toContain("--yorozu-toast-bg: rgba(255, 255, 255, 0.72)")
        expect(css).toContain("--yorozu-toast-close-gutter: 2.5rem")
        expect(css).toContain("--yorozu-toast-close-inset: 0.85rem")
        expect(css).toContain("--yorozu-toast-close-ms: 200ms")
        expect(css).toContain("--yorozu-toast-close-ease: cubic-bezier(0.25, 0.1, 0.25, 1)")
        expect(css).toContain("--yorozu-toast-action-decoration: underline")
        expect(css).toContain("--yorozu-toast-action-focus-bg: rgba(0, 0, 0, 0.08)")
        expect(css).toContain("--yorozu-toast-action-focus-color: initial")
        expect(css).toContain("--yorozu-toast-action-focus-outline: none")
        expect(css).toContain("--yorozu-toast-action-focus-bg: rgba(255, 255, 255, 0.12)")
        expect(css).toContain("--yorozu-toast-progress-size: 2px")
        expect(css).toContain("--yorozu-toast-progress: currentColor")
        expect(css).toContain("--yorozu-toast-stack-offset: 8px")
        expect(css).toContain("prefers-color-scheme: dark")
    })

    it("default.css imports tokens and applies glass without focus ring or host tokens", () => {
        let css = readFileSync(join(here, "default.css"), "utf8")
        expect(css).toContain('@import "./tokens.css"')
        expect(css).toContain("backdrop-filter")
        expect(css).toContain("-webkit-backdrop-filter")
        expect(css).toContain("outline: none")
        expect(css).toContain("[data-yorozu-toast-root]")
        expect(css).toContain("[data-yorozu-toast]")
        expect(css).toContain("[data-yorozu-toast].exiting")
        expect(css).toContain("[data-yorozu-toast-content]")
        expect(css).toContain("[data-yorozu-toast-icon]")
        expect(css).toContain("[data-yorozu-toast-text]")
        expect(css).toContain("[data-yorozu-toast-action]")
        expect(css).toContain("[data-yorozu-toast-close]")
        expect(css).toContain("[data-yorozu-toast][data-permanent] [data-yorozu-toast-close]")
        expect(css).toContain("overflow: hidden")
        expect(css).toContain("padding-inline-end: var(--yorozu-toast-close-gutter)")
        expect(css).toContain("inset-inline-end: var(--yorozu-toast-close-inset)")
        expect(css).toContain("opacity var(--yorozu-toast-close-ms) var(--yorozu-toast-close-ease)")
        expect(css).toContain("[data-yorozu-toast-progress]")
        expect(css).toContain("pointer-events: none")
        expect(css).not.toMatch(/\[data-permanent\][^\n]*\[data-yorozu-toast-close\][^}]*display:\s*none/)
        expect(css).toContain('[data-yorozu-toast-lane="permanent"]')
        expect(css).toContain('[data-yorozu-toast-lane="stack"]')
        expect(css).toContain('[data-stack-depth="0"]')
        expect(css).toContain("padding-block-start: calc(var(--yorozu-toast-stack-offset) * 3)")
        expect(css).toContain("padding-block-end: calc(var(--yorozu-toast-stack-offset) * 3)")
        expect(css).toContain('[data-yorozu-toast-root][data-placement="bottom-left"]')
        expect(css).toContain('[data-yorozu-toast-root][data-placement="bottom-center"]')
        expect(css).toContain('[data-yorozu-toast-root][data-placement="bottom-right"]')
        expect(css).toContain('[data-yorozu-toast-root][data-placement="top-left"]')
        expect(css).toContain('[data-yorozu-toast-root][data-placement="top-center"]')
        expect(css).toContain('[data-yorozu-toast-root][data-placement="top-right"]')
        expect(css).toContain("opacity: 0")
        expect(css).not.toContain("@keyframes")
        expect(css).not.toContain("outline: auto")
        expect(css).not.toContain(".toast-item .toast-exiting")
        expect(css).not.toContain("--vkui")
        expect(css).not.toContain("vkui")
    })

    it("action underline and focus fill are tokens, static in both motion modes", () => {
        let css = readFileSync(join(here, "default.css"), "utf8")
        let action = css.match(/(?:^|\n)\[data-yorozu-toast-action\]\s*\{[^}]*\}/)?.[0] ?? ""
        expect(action).toContain("text-decoration: var(--yorozu-toast-action-decoration, underline)")
        expect(action).not.toContain("outline")

        let focus =
            css.match(
                /\[data-yorozu-toast-action\]:focus-visible,\s*\[data-yorozu-toast-close\]:focus-visible\s*\{[^}]*\}/,
            )?.[0] ?? ""
        expect(focus).toContain("background: var(--yorozu-toast-action-focus-bg, rgba(0, 0, 0, 0.08))")
        expect(focus).toContain("outline: var(--yorozu-toast-action-focus-outline, none)")
        expect(focus).not.toContain("transition")
        expect(focus).not.toContain("outline: auto")
        expect(focus).not.toContain("animation")
        expect(css).toContain("color: var(--yorozu-toast-action-focus-color, inherit)")
        expect(css).toContain(
            "color: var(--yorozu-toast-action-focus-color, var(--yorozu-toast-close-color))",
        )

        let reduced =
            [...css.matchAll(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\n\}/g)]
                .map((match) => match[0])
                .find((block) => block.includes("[data-yorozu-toast-action]:focus-visible")) ?? ""
        expect(reduced).toContain("[data-yorozu-toast-close]:focus-visible")
        expect(reduced).toContain("background: var(--yorozu-toast-action-focus-bg, rgba(0, 0, 0, 0.08))")
        expect(reduced).toContain("outline: var(--yorozu-toast-action-focus-outline, none)")
        expect(reduced).toContain("color: var(--yorozu-toast-action-focus-color, inherit)")
        expect(reduced).toContain("color: var(--yorozu-toast-action-focus-color, var(--yorozu-toast-close-color))")
        expect(reduced).toContain("transition: none")
        expect(reduced).not.toContain("@keyframes")

        let forced =
            [...css.matchAll(/@media \(forced-colors: active\) \{[\s\S]*?\n\}/g)]
                .map((match) => match[0])
                .find((block) => block.includes("[data-yorozu-toast-action]:focus-visible")) ?? ""
        expect(forced).toContain("[data-yorozu-toast-close]:focus-visible")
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
