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

describe("date picker default.css", () => {
    it("ships light defaults, a prefers-color-scheme dark block and [data-theme] overrides", () => {
        expect(tokens).toContain("--yorozu-date-picker-bg: #ffffff")
        expect(tokens).toMatch(/prefers-color-scheme: dark[\s\S]*--yorozu-date-picker-bg: #1b1b1b/)
        expect(tokens).toContain('[data-yorozu-date-picker][data-theme="dark"]')
        expect(tokens).toContain('[data-yorozu-date-picker][data-theme="light"]')
    })

    it("focus is a fill; outlines only under forced-colors; no borders", () => {
        let main = css.slice(css.indexOf("[data-yorozu-date-picker] {"))
        let forced = main.indexOf("@media (forced-colors: active)")
        expect(main).toMatch(
            /\[data-yorozu-date-picker-day\]:focus-visible[\s\S]*?background: var\(--yorozu-date-picker-focus-bg\)/,
        )
        expect(main.slice(0, forced)).not.toMatch(/outline:(?!\s*none)/)
        expect(main).not.toMatch(/\bborder:(?!\s*0)/)
        expect(main.slice(forced)).toContain("outline: 2px solid Highlight")
    })

    it("reduced motion drops the press scale and transitions", () => {
        expect(css).toMatch(
            /prefers-reduced-motion: reduce[\s\S]*\[data-yorozu-date-picker-day\][\s\S]*transition: none/,
        )
    })
})
