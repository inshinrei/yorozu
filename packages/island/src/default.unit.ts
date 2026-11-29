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
    "--yorozu-island-radius": "20px",
    "--yorozu-island-panel-radius": "18px",
    "--yorozu-island-z": "1100",
    "--yorozu-island-backdrop-z": "1099",
    "--yorozu-island-backdrop": "#0000004d",
    "--yorozu-island-bg": "#ffffffcc",
    "--yorozu-island-shadow": "0 0.5rem 2rem #0000002e",
}

describe("default island styles", () => {
    it("tokens.css defines each --yorozu-island-* variable with the spec default", () => {
        let css = readFileSync(join(here, "tokens.css"), "utf8")
        expect(css).toContain("[data-yorozu-island]")
        for (let [name, value] of Object.entries(tokenDefaults)) {
            expect(css).toContain(`${name}: ${value}`)
        }
    })

    it("default.css imports tokens, positions the shell, sets rest size, and uses z-index tokens", () => {
        let css = readFileSync(join(here, "default.css"), "utf8")
        expect(css).toContain('@import "./tokens.css"')
        expect(css).toContain("[data-yorozu-island-shell]")
        expect(css).toContain("[data-yorozu-island-panel]")
        expect(css).toContain("[data-yorozu-island-backdrop]")
        expect(css).toContain("[data-yorozu-island-trigger]")
        let shellRule = css.match(/\[data-yorozu-island-shell\]\s*\{[^}]*\}/)
        expect(shellRule?.[0]).toContain("position: fixed")
        expect(shellRule?.[0]).toContain("var(--yorozu-island-rest-size)")
        expect(css).toContain("var(--yorozu-island-z)")
        expect(css).toContain("var(--yorozu-island-backdrop-z)")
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
