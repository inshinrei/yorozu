import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

let here = dirname(fileURLToPath(import.meta.url))
let tokens = readFileSync(join(here, "tokens.css"), "utf8")
let css = readFileSync(join(here, "default.css"), "utf8")

describe("[data-yorozu-confirm-scope] (r217)", () => {
    it("declares the tokens in the light default, the dark media query, and both data-theme overrides", () => {
        expect(tokens).toMatch(
            /\[data-yorozu-confirm-root\],\n\[data-yorozu-confirm\],\n\[data-yorozu-confirm-scope\] \{/,
        )
        expect(tokens).toMatch(
            /@media \(prefers-color-scheme: dark\) \{\n {4}\[data-yorozu-confirm-root\],\n {4}\[data-yorozu-confirm\],\n {4}\[data-yorozu-confirm-scope\] \{/,
        )
        for (let theme of ["dark", "light"]) {
            expect(tokens).toContain(`:where([data-theme="${theme}"]) [data-yorozu-confirm-scope]`)
            expect(tokens).toContain(`[data-yorozu-confirm-scope][data-theme="${theme}"]`)
        }
    })

    it("every selector list that declares tokens for the root also declares them for the scope", () => {
        let lists = tokens.split("{").map((chunk) => chunk.split("}").pop() ?? "")
        for (let sel of lists) {
            if (!sel.includes("[data-yorozu-confirm-root]")) continue
            expect(sel, sel.trim()).toContain("[data-yorozu-confirm-scope]")
        }
    })

    it("the content parts are styled by attribute alone, so a scope container needs no wrapper", () => {
        for (let part of ["title", "desc", "actions", "danger"]) {
            expect(css).toContain(`[data-yorozu-confirm-${part}]`)
        }
        expect(css).not.toMatch(/\[data-yorozu-confirm\] \[data-yorozu-confirm-(title|desc|actions|danger)\]/)
    })

    it("the scope adds no border, outline or position of its own", () => {
        expect(css).not.toContain("[data-yorozu-confirm-scope]")
    })
})

describe("actions gap token (r217 fix)", () => {
    it("is a single length so the margin-block-start rule is valid", () => {
        let m = tokens.match(/--yorozu-confirm-actions-margin:\s*([^;]+);/)!
        expect(m[1].trim()).toBe("0.75rem")
    })

    it("default.css reads it through margin-block-start", () => {
        expect(css).toMatch(
            /\[data-yorozu-confirm-actions\]\s*\{[^}]*margin-block-start: var\(--yorozu-confirm-actions-margin\);/,
        )
    })
})
