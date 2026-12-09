import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

let here = dirname(fileURLToPath(import.meta.url))
let pkgRoot = join(here, "..")

let tokenDefaults: Record<string, string> = {
    "--yorozu-island-rest-size": "40px",
    "--yorozu-island-max-width": "560px",
    "--yorozu-island-margin": "16px",
    "--yorozu-island-gap": "8px",
    "--yorozu-island-radius": "22px",
    "--yorozu-island-panel-radius": "22px",
    "--yorozu-island-z": "1100",
    "--yorozu-island-backdrop-z": "1099",
    "--yorozu-island-backdrop": "rgba(0, 0, 0, 0.4)",
    "--yorozu-island-bg": "rgba(252, 252, 252, 0.86)",
    "--yorozu-island-shadow": "0 1px 2px rgba(0, 0, 0, 0.06), 0 6px 20px rgba(0, 0, 0, 0.06)",
}

describe("default island styles", () => {
    it("tokens.css defines each --yorozu-island-* variable with the spec default", () => {
        let css = readFileSync(join(here, "tokens.css"), "utf8")
        expect(css).toContain("[data-yorozu-island]")
        for (let [name, value] of Object.entries(tokenDefaults)) {
            expect(css).toContain(`${name}: ${value}`)
        }
    })

    it("defines backdrop tokens on [data-yorozu-island-backdrop]", () => {
        let css = readFileSync(join(here, "tokens.css"), "utf8")
        let rule = css.match(/\[data-yorozu-island-backdrop\][^{]*\{[^}]*\}/)
        expect(rule?.[0]).toContain("--yorozu-island-backdrop-z: 1099")
        expect(rule?.[0]).toContain("--yorozu-island-backdrop: rgba(0, 0, 0, 0.4)")
    })

    it("default.css imports tokens, positions the shell, sets rest size, and uses z-index tokens", () => {
        let css = readFileSync(join(here, "default.css"), "utf8")
        expect(css).toContain('@import "./tokens.css"')
        expect(css).toContain("[data-yorozu-island-shell]")
        expect(css).toContain("[data-yorozu-island-panel]")
        expect(css).toContain("[data-yorozu-island-backdrop]")
        expect(css).toContain("[data-yorozu-island-trigger]")
        let rootRule = css.match(/\[data-yorozu-island\]\s*\{[^}]*\}/)
        expect(rootRule?.[0]).toContain("position: fixed")
        expect(rootRule?.[0]).toContain("var(--yorozu-island-z)")
        let shellRule = css.match(/\[data-yorozu-island-shell\]\s*\{[^}]*\}/)
        expect(shellRule?.[0]).toContain("position: absolute")
        expect(shellRule?.[0]).not.toMatch(/position:\s*fixed/)
        expect(shellRule?.[0]).toContain("top: 0")
        expect(shellRule?.[0]).toContain("left: 0")
        expect(shellRule?.[0]).toContain("var(--yorozu-island-rest-size)")
        let panelRule = css.match(/\[data-yorozu-island-panel\]\s*\{[^}]*\}/)
        expect(panelRule?.[0]).toContain("position: absolute")
        expect(panelRule?.[0]).toContain("left: 0")
        expect(panelRule?.[0]).not.toMatch(/width:\s*100%/)
        expect(css).toContain("var(--yorozu-island-z)")
        expect(css).toContain("var(--yorozu-island-backdrop-z)")
        let backdropRule = css.match(/\[data-yorozu-island-backdrop\]\s*\{[^}]*\}/)
        expect(backdropRule?.[0]).toContain("opacity: 0")
        expect(backdropRule?.[0]).toContain("position: fixed")
        expect(backdropRule?.[0]).toContain("inset: 0")
    })

    it("README treats the backdrop as a sibling overlay", () => {
        let readme = readFileSync(join(pkgRoot, "README.md"), "utf8")
        expect(readme).toMatch(/sibling overlay/i)
    })

    it("README tells the host to assign top and left on the island root", () => {
        let readme = readFileSync(join(pkgRoot, "README.md"), "utf8")
        expect(readme).toMatch(/Assign `top` and `left` on the island root/)
    })

    it("package.json exports tokens.css and default.css", () => {
        let pkg = JSON.parse(readFileSync(join(pkgRoot, "package.json"), "utf8")) as {
            exports: Record<string, string>
        }
        expect(pkg.exports["."]).toBe("./src/index.ts")
        expect(pkg.exports["./tokens.css"]).toBe("./src/tokens.css")
        expect(pkg.exports["./default.css"]).toBe("./src/default.css")
    })
})
