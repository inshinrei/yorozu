import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

let dir = dirname(fileURLToPath(import.meta.url))

describe("waveform css", () => {
    it("sets the bar and gap tokens", () => {
        let css = readFileSync(join(dir, "tokens.css"), "utf8")
        expect(css).toContain("--yorozu-waveform-bar: 3px")
        expect(css).toContain("--yorozu-waveform-gap: 2px")
    })

    it("paints live bars, keeps the outgoing variant visible under forced colors, and lets touch scroll", () => {
        let css = readFileSync(join(dir, "default.css"), "utf8")
        expect(css).toMatch(/\.yorozu-waveform--live i \{\s*background: var\(--yorozu-waveform-played\)/)
        let forced = css.slice(css.indexOf("@media (forced-colors: active)"))
        expect(forced).toContain(".yorozu-waveform[data-variant] .yorozu-waveform__played i")
        expect(forced).toContain(".yorozu-waveform[data-variant] .yorozu-waveform__rest i")
        expect(forced).toContain(".yorozu-waveform--live i")
        expect(css).toContain("touch-action: pan-y")
    })

    it("clips the played layer and styles the outgoing variant", () => {
        let css = readFileSync(join(dir, "default.css"), "utf8")
        expect(css).toContain("clip-path: inset(0 calc((1 - var(--yorozu-waveform-p")
        expect(css).toContain('data-variant="out"')
    })
})
