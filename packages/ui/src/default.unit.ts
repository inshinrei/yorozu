import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

let here = dirname(fileURLToPath(import.meta.url))
let tokens = readFileSync(join(here, "tokens.css"), "utf8")
let css = readFileSync(join(here, "default.css"), "utf8")

describe("avatar cropper default.css", () => {
    it("uses the slider fill and track tokens on the range input", () => {
        expect(tokens).toContain("--yorozu-avatar-crop-slider-fill")
        expect(tokens).toContain("--yorozu-avatar-crop-slider-track")
        expect(css).toContain("var(--yorozu-avatar-crop-slider-fill)")
        expect(css).toContain("var(--yorozu-avatar-crop-slider-track)")
        expect(css).toContain("[data-yorozu-avatar-crop-slider] input")
    })

    it("focus on the slider is a fill, with outline only under forced-colors", () => {
        expect(css).toContain("[data-yorozu-avatar-crop-slider]:has(input:focus-visible)")
        expect(css).not.toMatch(/input:focus-visible::-webkit-slider-thumb/)
        expect(css).not.toMatch(/input:focus-visible::-moz-range-thumb/)
        let inputBlock = css.slice(css.indexOf("[data-yorozu-avatar-crop-slider] input {"))
        expect(inputBlock).toContain("outline: none")
        expect(css).toMatch(/forced-colors: active[\s\S]*\[data-yorozu-avatar-crop-slider\] input:focus-visible/)
    })
})
