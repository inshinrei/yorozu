import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

let here = dirname(fileURLToPath(import.meta.url))

describe("menu resting opacity token (r217)", () => {
    let css = readFileSync(join(here, "default.css"), "utf8")
    let tokens = readFileSync(join(here, "tokens.css"), "utf8")

    it("defaults to 0 so the session open animation keeps its first frame", () => {
        expect(tokens).toContain("--yorozu-menu-rest-opacity: 0;")
    })

    it("default.css reads the token instead of a literal 0", () => {
        let block = css.match(/(?:^|\n)\[data-yorozu-menu\]\s*\{[^}]*\}/)?.[0] ?? ""
        expect(block).toContain("opacity: var(--yorozu-menu-rest-opacity, 0)")
        expect(block).not.toMatch(/opacity:\s*0\s*;/)
    })

    it("the token is declared once, light and dark inherit it (no theme block redefines it)", () => {
        expect(tokens.match(/--yorozu-menu-rest-opacity/g)?.length).toBe(1)
    })
})
