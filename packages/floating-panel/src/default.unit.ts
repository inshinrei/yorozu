import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

let here = dirname(fileURLToPath(import.meta.url))
let pkgRoot = join(here, "..")

let tokenDefaults: Record<string, string> = {
    "--yorozu-floating-panel-bg": "#ffffff",
    "--yorozu-floating-panel-color": "#0d0d0d",
    "--yorozu-floating-panel-blur": "20px",
    "--yorozu-floating-panel-saturate": "180%",
    "--yorozu-floating-panel-radius": "20px",
    "--yorozu-floating-panel-shadow": "0 12px 40px rgba(0, 0, 0, 0.18)",
    "--yorozu-floating-panel-focus-bg": "#111111",
    "--yorozu-floating-panel-focus-color": "#ffffff",
    "--yorozu-floating-panel-field-focus-bg": "rgba(0, 0, 0, 0.08)",
}

describe("default floating panel styles", () => {
    it("tokens.css defines each token default", () => {
        let css = readFileSync(join(here, "tokens.css"), "utf8")
        expect(css).toContain("[data-yorozu-floating-panel]")
        for (let [name, value] of Object.entries(tokenDefaults)) {
            expect(css).toContain(`${name}: ${value}`)
        }
    })

    it("dark scheme and data-theme dark use the dark background, and light wins back", () => {
        let css = readFileSync(join(here, "tokens.css"), "utf8")
        expect(css).toContain("prefers-color-scheme: dark")
        expect(css).toContain("--yorozu-floating-panel-bg: #161616")
        expect(css).toContain("--yorozu-floating-panel-shadow: 0 12px 40px rgba(0, 0, 0, 0.5)")
        expect(css).toContain(':where([data-theme="dark"]) [data-yorozu-floating-panel]')
        expect(css).toContain('[data-yorozu-floating-panel][data-theme="dark"]')
        expect(css).toContain(':where([data-theme="light"]) [data-yorozu-floating-panel]')
        expect(css).toContain('[data-yorozu-floating-panel][data-theme="light"]')
    })

    it("default.css fixes the panel, uses the glass mix, and falls back to a solid background", () => {
        let css = readFileSync(join(here, "default.css"), "utf8")
        expect(css).toContain('@import "./tokens.css"')
        let rootRule = css.match(/\[data-yorozu-floating-panel\]\s*\{[^}]*\}/)
        expect(rootRule?.[0]).toContain("position: fixed")
        expect(rootRule?.[0]).toContain("flex-direction: column")
        expect(rootRule?.[0]).toContain("overflow: hidden")
        expect(css).toContain("color-mix(in srgb, var(--yorozu-floating-panel-bg) 88%, transparent)")
        expect(css).toContain(
            "backdrop-filter: blur(var(--yorozu-floating-panel-blur)) saturate(var(--yorozu-floating-panel-saturate))",
        )
        expect(css).toContain("prefers-reduced-transparency: reduce")
        expect(css).toContain("@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))")
        expect(css).toContain("[data-yorozu-floating-panel-handle]")
        expect(css).toContain("background: var(--yorozu-floating-panel-bg)")
        expect(css).toContain("backdrop-filter: none")
        expect(css).toContain(':where([data-yorozu-floating-panel]) :where(button, a, [role="button"]):focus-visible')
        expect(css).toContain(":where([data-yorozu-floating-panel]) :where(input, textarea, select):focus-visible")
        expect(css).toContain("var(--yorozu-floating-panel-focus-color)")
        expect(css).toContain("outline: none")
        expect(css).toContain("var(--yorozu-floating-panel-focus-bg)")
        expect(css).toContain("forced-colors: active")
        expect(css).toContain("border: 1px solid CanvasText")
        expect(css).toContain("outline: 2px solid Highlight")
    })

    it("package.json exports tokens.css and default.css", () => {
        let pkg = JSON.parse(readFileSync(join(pkgRoot, "package.json"), "utf8")) as {
            exports: Record<string, string>
            sideEffects: string[]
        }
        expect(pkg.exports["."]).toBe("./src/index.ts")
        expect(pkg.exports["./tokens.css"]).toBe("./src/tokens.css")
        expect(pkg.exports["./default.css"]).toBe("./src/default.css")
        expect(pkg.sideEffects).toEqual(["*.css"])
    })
})
