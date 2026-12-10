import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

let here = dirname(fileURLToPath(import.meta.url))
let packages = ["confirm-tooltip", "context-menu", "media-viewer", "toast", "ui"]

function reducedBlocks(css: string): string[] {
    return [...css.matchAll(/@media \(prefers-reduced-motion: reduce\) \{\n([\s\S]*?)\n\}\n/g)].map((m) => m[1]!)
}

function flat(text: string): string {
    return text.replace(/\s+/g, " ").replace(/\( /g, "(").replace(/ \)/g, ")").replace(/, ?\)/g, ")")
}

function declarations(block: string): string[] {
    return [...block.matchAll(/\{([^{}]*)\}/g)].flatMap((m) =>
        m[1]!
            .split(";")
            .map((d) => d.trim())
            .filter(Boolean),
    )
}

describe("data-reduced mirrors prefers-reduced-motion in every default.css (r217)", () => {
    for (let name of packages) {
        let css = readFileSync(join(here, "..", "..", name, "src", "default.css"), "utf8")
        let blocks = reducedBlocks(css)

        it(`${name}: has reduced-motion blocks and each declaration also appears under :where([data-reduced])`, () => {
            expect(blocks.length).toBeGreaterThan(0)
            let mirrored = flat(css)
            for (let block of blocks) {
                for (let decl of declarations(block)) {
                    let count = mirrored.split(flat(decl)).length - 1
                    expect(count, `${name}: "${decl}" needs a data-reduced twin`).toBeGreaterThanOrEqual(2)
                }
            }
        })

        it(`${name}: data-reduced selectors are zero-specificity wrappers and do not widen the OS media block`, () => {
            expect(css).toContain(":where([data-reduced])")
            let outside = css.replace(/@media \(prefers-reduced-motion: reduce\) \{\n[\s\S]*?\n\}\n/g, "")
            expect(outside).not.toMatch(/\[data-reduced\](?!\))\s*\{[^}]*animation:\s*(?!none)/)
        })
    }

    it("the attribute can sit on the component or on any ancestor (html, a theme root)", () => {
        let css = readFileSync(join(here, "..", "..", "context-menu", "src", "default.css"), "utf8")
        expect(css).toMatch(/:where\(\[data-reduced\]\) \[data-yorozu-menu\] \[role="menuitem"\]:active/)
        expect(css).toMatch(
            /\[role="menuitem"\]:active:not\(\.disabled\):not\(\[aria-disabled="true"\]\):where\(\[data-reduced\]\)/,
        )
    })
})
