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

describe("scroll area default.css", () => {
    it("ships overlay tokens on the rail", () => {
        for (let name of [
            "--yorozu-scroll-thumb",
            "--yorozu-scroll-thumb-hover",
            "--yorozu-scroll-rail",
            "--yorozu-scroll-inset",
            "--yorozu-scroll-thumb-min",
            "--yorozu-scroll-idle",
            "--yorozu-scroll-fade-in",
            "--yorozu-scroll-fade-out",
            "--yorozu-scroll-grow",
            "--yorozu-scroll-thumb-bg",
            "--yorozu-scroll-thumb-hover-bg",
            "--yorozu-scroll-thumb-active-bg",
            "--yorozu-scroll-track-bg",
        ]) {
            expect(tokens).toContain(`${name}:`)
        }
        expect(tokens).toContain("--yorozu-scroll-thumb: 4px")
        expect(tokens).toContain("--yorozu-scroll-thumb-hover: 8px")
        expect(tokens).toContain("--yorozu-scroll-rail: 12px")
        expect(tokens).toContain("--yorozu-scroll-inset: 2px")
        expect(tokens).toContain("--yorozu-scroll-thumb-min: 32px")
        expect(tokens).toContain("--yorozu-scroll-idle: 900ms")
        expect(tokens).toContain("[data-yorozu-scroll-rail]")
        expect(tokens).toMatch(/prefers-color-scheme: dark[\s\S]*--yorozu-scroll-thumb-bg/)
        expect(tokens).toContain(':where([data-theme="dark"]) [data-yorozu-scroll-rail]')
        expect(tokens).toContain('[data-yorozu-scroll-rail][data-theme="dark"]')
        expect(tokens).toContain(':where([data-theme="light"]) [data-yorozu-scroll-rail]')
        expect(tokens).toContain('[data-yorozu-scroll-rail][data-theme="light"]')
    })

    it("hides the native scrollbar only in overlay mode", () => {
        expect(css).toContain('[data-yorozu-scroll-area][data-yorozu-scroll-mode="overlay"]')
        expect(css).toMatch(
            /\[data-yorozu-scroll-area\]\[data-yorozu-scroll-mode="overlay"\][\s\S]*scrollbar-width:\s*none/,
        )
        expect(css).not.toMatch(/\*\s*\{[^}]*scrollbar-width/)
        expect(css).not.toContain(".sa-rail")
        expect(css).not.toContain(".sa-thumb")
    })

    it("uses data attributes for show, hot, dragging, and off", () => {
        expect(css).toContain("[data-yorozu-scroll-rail][data-show]")
        expect(css).toContain("[data-yorozu-scroll-rail][data-hot]")
        expect(css).toContain("[data-yorozu-scroll-rail][data-dragging]")
        expect(css).toContain("[data-yorozu-scroll-rail][data-off]")
        expect(css).toContain("[data-yorozu-scroll-thumb]")
    })

    it("kills transitions under reduced motion", () => {
        expect(css).toMatch(/prefers-reduced-motion: reduce[\s\S]*\[data-yorozu-scroll-rail\][\s\S]*transition:\s*none/)
    })

    it("outlines the thumb and hot rail only under forced-colors", () => {
        let start = css.indexOf("[data-yorozu-scroll-rail] {")
        let block = css.slice(start)
        let forced = block.indexOf("@media (forced-colors: active)")
        expect(block.slice(0, forced)).not.toMatch(/outline:(?!\s*none)/)
        expect(block.slice(0, forced)).not.toMatch(/\bborder:/)
        expect(block.slice(forced)).toMatch(/\[data-yorozu-scroll-thumb\][\s\S]*background: CanvasText/)
        expect(block.slice(forced)).toMatch(/\[data-yorozu-scroll-thumb\][\s\S]*outline: 2px solid CanvasText/)
        expect(block.slice(forced)).toMatch(
            /\[data-yorozu-scroll-rail\]\[data-hot\][\s\S]*outline: 2px solid CanvasText/,
        )
        expect(block.slice(forced)).toMatch(
            /\[data-yorozu-scroll-rail\]\[data-hot\] \[data-yorozu-scroll-thumb\][\s\S]*background: CanvasText/,
        )
        expect(block.slice(forced)).toMatch(
            /\[data-yorozu-scroll-rail\]\[data-dragging\] \[data-yorozu-scroll-thumb\][\s\S]*background: CanvasText/,
        )
    })

    it("keeps a shown rail out of the hit test except the thumb, and yields the thumb while data-pass is set", () => {
        expect(css).toMatch(/\[data-yorozu-scroll-rail\]\s*\{[^}]*pointer-events:\s*none/)
        expect(css).not.toMatch(/\[data-yorozu-scroll-rail\]\[data-show\]\s*\{[^}]*pointer-events:\s*auto/)
        expect(css).toMatch(
            /\[data-yorozu-scroll-rail\]\[data-show\] \[data-yorozu-scroll-thumb\]\s*\{[^}]*pointer-events:\s*auto/,
        )
        expect(css).toMatch(/\[data-yorozu-scroll-rail\]\[data-pass\][^{]*\{[^}]*pointer-events:\s*none/)
        expect(css).toMatch(
            /\[data-yorozu-scroll-rail\]\[data-pass\] \[data-yorozu-scroll-thumb\][^{]*\{[^}]*pointer-events:\s*none/,
        )
    })
})
