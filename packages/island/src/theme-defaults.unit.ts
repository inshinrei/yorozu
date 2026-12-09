import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

const read = (pkg: string): string =>
    readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "..", pkg, "src", "tokens.css"), "utf8")

describe("island, toast, and confirm theme defaults", () => {
    for (let [pkg, sel] of [
        ["island", "[data-yorozu-island]"],
        ["toast", "[data-yorozu-toast]"],
        ["confirm-tooltip", "[data-yorozu-confirm]"],
    ] as const) {
        let css = read(pkg)
        it(`${pkg}: dark from prefers-color-scheme and data-theme overrides both ways`, () => {
            expect(css).toContain("@media (prefers-color-scheme: dark)")
            expect(css).toContain(`:where([data-theme="dark"]) ${sel}`)
            expect(css).toContain(`${sel}[data-theme="light"]`)
        })
        it(`${pkg}: no border and no inset highlight`, () => {
            expect(css).not.toMatch(/border:\s*1px/)
            expect(css).not.toContain("inset 0 1px 0")
        })
    }
    it("island radius 22 and scrim .40 light / .6 dark", () => {
        let css = read("island")
        expect(css).toContain("--yorozu-island-radius: 22px")
        expect(css).toContain("--yorozu-island-backdrop: rgba(0, 0, 0, 0.4)")
        expect(css).toContain("--yorozu-island-backdrop: rgba(0, 0, 0, 0.6)")
    })
    it("toast action has no underline", () => {
        expect(read("toast")).toContain("--yorozu-toast-action-decoration: none")
    })
})
