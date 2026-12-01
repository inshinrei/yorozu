import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

let here = dirname(fileURLToPath(import.meta.url))
let pkgRoot = join(here, "..")

let tokenNames = [
    "--yorozu-media-z",
    "--yorozu-media-scrim",
    "--yorozu-media-pad-top",
    "--yorozu-media-pad-bottom",
    "--yorozu-media-pad-x",
    "--yorozu-media-slide-gap",
    "--yorozu-media-open-ms",
    "--yorozu-media-close-ms",
    "--yorozu-media-chrome-ms",
    "--yorozu-media-chrome-close-ms",
    "--yorozu-media-switch-ms",
    "--yorozu-media-ghost-ms",
    "--yorozu-media-ghost-close-ms",
    "--yorozu-media-ghost-ease",
    "--yorozu-media-ghost-close-ease",
    "--yorozu-media-chrome-ease",
    "--yorozu-media-chrome-hide-ease",
    "--yorozu-media-radius",
    "--yorozu-media-filmstrip-ms",
    "--yorozu-media-filmstrip-tap-ms",
    "--yorozu-media-filmstrip-ease",
    "--yorozu-media-filmstrip-thumb-h",
    "--yorozu-media-filmstrip-thumb-w",
    "--yorozu-media-filmstrip-current-w",
    "--yorozu-media-filmstrip-gap",
    "--yorozu-media-filmstrip-current-gap",
    "--yorozu-media-filmstrip-bg",
    "--yorozu-media-filmstrip-radius",
    "--yorozu-media-filmstrip-max-width",
    "--yorozu-media-filmstrip-stage-gap",
    "--yorozu-media-filmstrip-clip-fade",
    "--yorozu-media-thumb-focus",
    "--yorozu-media-thumb-focus-outline",
]

describe("default media viewer styles", () => {
    it("tokens.css defines each --yorozu-media-* variable", () => {
        let css = readFileSync(join(here, "tokens.css"), "utf8")
        for (let name of tokenNames) {
            expect(css).toContain(name)
        }
        expect(css).toContain("--yorozu-media-z: 1400")
        expect(css).toContain("--yorozu-media-scrim: rgba(25, 25, 26, 0.5)")
        expect(css).toContain("--yorozu-media-pad-top: 3.25rem")
        expect(css).toContain("--yorozu-media-pad-bottom: 3.25rem")
        expect(css).toContain("--yorozu-media-pad-x: 0.75rem")
        expect(css).toContain("--yorozu-media-slide-gap: 80px")
        expect(css).toContain("--yorozu-media-open-ms: 150ms")
        expect(css).toContain("--yorozu-media-close-ms: 100ms")
        expect(css).toContain("--yorozu-media-chrome-ms: 150ms")
        expect(css).toContain("--yorozu-media-chrome-close-ms: 100ms")
        expect(css).toContain("--yorozu-media-switch-ms: 320ms")
        expect(css).toContain("--yorozu-media-ghost-ms: 250ms")
        expect(css).toContain("--yorozu-media-ghost-close-ms: 250ms")
        expect(css).toContain("--yorozu-media-ghost-ease: cubic-bezier(0.38, 0.70, 0.125, 1)")
        expect(css).toContain("--yorozu-media-ghost-close-ease: cubic-bezier(0.38, 0.70, 0.125, 1)")
        expect(css).toContain("--yorozu-media-chrome-ease: linear")
        expect(css).toContain("--yorozu-media-chrome-hide-ease: ease-in-out")
        expect(css).toContain("--yorozu-media-radius: 0.75rem")
        expect(css).toContain("--yorozu-media-filmstrip-ms: 0.2s")
        expect(css).toContain("--yorozu-media-filmstrip-tap-ms: 0.4s")
        expect(css).toContain("--yorozu-media-filmstrip-ease: cubic-bezier(0.38, 0.70, 0.125, 1)")
        expect(css).toContain("--yorozu-media-filmstrip-thumb-h: 4rem")
        expect(css).toContain("--yorozu-media-filmstrip-thumb-w: 2.75rem")
        expect(css).toContain("--yorozu-media-filmstrip-current-w: 10rem")
        expect(css).toContain("--yorozu-media-filmstrip-gap: 2px")
        expect(css).toContain("--yorozu-media-filmstrip-current-gap: 8px")
        expect(css).toContain("--yorozu-media-filmstrip-bg: rgba(0, 0, 0, 0.5)")
        expect(css).toContain("--yorozu-media-filmstrip-radius: 0.25rem")
        expect(css).toContain("--yorozu-media-filmstrip-max-width: 36%")
        expect(css).toContain("--yorozu-media-filmstrip-clip-fade: 2rem")
        expect(css).toContain("--yorozu-media-thumb-focus: rgba(255, 255, 255, 0.35)")
        expect(css).toContain("--yorozu-media-thumb-focus-outline: none")
        expect(css).toContain("[data-yorozu-media-viewer]")
    })

    it("default.css imports tokens and paints overlay, stage, neighbors, and ghost hide", () => {
        let css = readFileSync(join(here, "default.css"), "utf8")
        expect(css).toContain('@import "./tokens.css"')
        expect(css).toContain("[data-yorozu-media-viewer]")
        expect(css).toContain("[data-yorozu-media-viewport]")
        expect(css).toContain('[data-side="older"]')
        expect(css).not.toContain("[data-side=older]")
        expect(css).toContain("yorozu-media-ghost-animating")
        expect(css).toContain("visibility: hidden")
        expect(css).toContain("overscroll-behavior: none")
        expect(css).toContain("touch-action: none")
        expect(css).toContain("[data-yorozu-media-header]")
        expect(css).toContain("[data-yorozu-media-footer]")
        expect(css).toContain("[data-yorozu-media-chrome]")
        expect(css).toContain("[data-swipe-dismiss]")
        expect(css).toContain("[data-yorozu-media-backdrop]")
        expect(css).not.toContain("data-gallery-stage-media")
        expect(css).toContain('[data-switch="newer"]')
        expect(css).toContain('[data-switch="older"]')
        expect(css).toContain('[data-switch="jump"]')
        expect(css).toContain("@keyframes yorozu-media-switch-newer")
        expect(css).toContain("@keyframes yorozu-media-switch-older")
        expect(css).toContain("@keyframes yorozu-media-switch-jump")
        expect(css).toContain("--yorozu-media-switch-ms")
        expect(css).toContain("[data-yorozu-media-filmstrip]")
        expect(css).toContain("[data-yorozu-media-thumb]")
        expect(css).toContain("[data-current]")
        expect(css).toContain("opacity: 1")
        expect(css).toContain("--yorozu-media-filmstrip-ms")
        expect(css).toContain("touch-action: pan-x")
        expect(css).toContain("bottom: var(--yorozu-media-filmstrip-thumb-h)")
    })

    it("filmstrip overrides inherited touch-action none so overflow-x pan works", () => {
        let css = readFileSync(join(here, "default.css"), "utf8")
        let filmstripBlock =
            css.match(/(?:^|\n)\[data-yorozu-media-filmstrip\]\s*\{[^}]*touch-action:\s*pan-x[^}]*\}/)?.[0] ?? ""
        expect(filmstripBlock).toContain("touch-action: pan-x")
        expect(filmstripBlock).toContain("overscroll-behavior: none")
        expect(filmstripBlock).toContain("overflow-x: auto")
        expect(filmstripBlock).not.toContain("clip-path")
        let overlayBlock = css.match(/(?:^|\n)\[data-yorozu-media-viewer\]\s*\{[^}]*\}/)?.[0] ?? ""
        expect(overlayBlock).toContain("touch-action: none")
    })

    it("filmstrip clip-path lives on a non-scrolling clip host", () => {
        let css = readFileSync(join(here, "default.css"), "utf8")
        expect(css).toContain("[data-yorozu-media-filmstrip-clip]")
        let clipBlock = css.match(/(?:^|\n)\[data-yorozu-media-filmstrip-clip\]\s*\{[^}]*clip-path:[^}]*\}/)?.[0] ?? ""
        expect(clipBlock).toContain("clip-path: inset(100% 0 0 0)")
        expect(clipBlock).toContain("overflow: hidden")
        expect(clipBlock).not.toContain("overflow-x: auto")
        expect(clipBlock).toContain("width: min(100%, var(--yorozu-media-filmstrip-max-width))")
        expect(clipBlock).toContain("margin-inline: auto")
        expect(css).toContain(
            '[data-yorozu-media-viewer][data-phase="open"]:not([data-swipe-dismiss]) [data-yorozu-media-filmstrip-clip]',
        )
    })

    it("virtualized filmstrip track does not flex-shrink so the sizer can scroll", () => {
        let css = readFileSync(join(here, "default.css"), "utf8")
        let virtualListBlock =
            css.match(
                /(?:^|\n)\[data-yorozu-media-filmstrip\]\[data-virtualized\]\s*\[role="list"\]\s*\{[^}]*\}/,
            )?.[0] ?? ""
        expect(virtualListBlock.length).toBeGreaterThan(0)
        expect(virtualListBlock).toContain("flex-shrink: 0")
    })

    it("filmstrip list is max-content with auto margin and no min-width center flex", () => {
        let css = readFileSync(join(here, "default.css"), "utf8")
        let listBlock = css.match(/(?:^|\n)\[data-yorozu-media-filmstrip\]\s*\[role="list"\]\s*\{[^}]*\}/)?.[0] ?? ""
        expect(listBlock.length).toBeGreaterThan(0)
        expect(listBlock).toContain("width: max-content")
        expect(listBlock).toContain("margin-inline: auto")
        expect(listBlock).not.toContain("min-width: 100%")
        expect(listBlock).not.toContain("justify-content: center")
    })

    it("chrome and filmstrip reveal with clip-path inset, not opacity-only", () => {
        let css = readFileSync(join(here, "default.css"), "utf8")
        expect(css).toContain("clip-path: inset(0 0 100% 0)")
        expect(css).toContain("clip-path: inset(100% 0 0 0)")
        expect(css).toContain("clip-path: inset(100% 0 100% 0)")
        expect(css).toContain("clip-path: inset(0 0 0 0)")
        expect(css).toContain("--yorozu-media-chrome-ease")
        expect(css).toContain("--yorozu-media-chrome-hide-ease")
        expect(css).toContain("[data-yorozu-media-backdrop]")
        expect(css).not.toContain("[data-yorozu-media-viewer][data-scrim]")
        let ghostChrome = css.match(/html\.yorozu-media-ghost-animating \[data-yorozu-media-header\][\s\S]*?\{[^}]*\}/)
        expect(ghostChrome).toBeNull()
    })

    it("backdrop clip-path uses linear 150/100, not the ghost cubic", () => {
        let css = readFileSync(join(here, "default.css"), "utf8")
        expect(css).toContain(
            'html.yorozu-media-ghost-animating [data-yorozu-media-viewer][data-phase="opening"] [data-yorozu-media-backdrop]',
        )
        expect(css).toContain(
            '[data-yorozu-media-viewer][data-phase="open"]:not([data-swipe-dismiss]) [data-yorozu-media-backdrop]',
        )
        expect(css).toContain("--yorozu-media-open-ms")
        expect(css).toContain("--yorozu-media-close-ms")
        let chromeGroup =
            css.match(
                /\[data-yorozu-media-viewer\]\[data-phase="open"\]:not\(\[data-swipe-dismiss\]\) \[data-yorozu-media-header\][\s\S]*?\{[^}]*\}/,
            )?.[0] ?? ""
        expect(chromeGroup).toContain("[data-yorozu-media-filmstrip-clip]")
        expect(chromeGroup).not.toContain("[data-yorozu-media-backdrop]")
        let backdropBlock = css.match(/(?:^|\n)\[data-yorozu-media-backdrop\]\s*\{[^}]*\}/)?.[0] ?? ""
        expect(backdropBlock).toContain("clip-path: inset(100% 0 100% 0)")
        expect(backdropBlock).toContain("--yorozu-media-close-ms")
        expect(backdropBlock).toContain("linear")
        expect(backdropBlock).not.toContain("--yorozu-media-ghost-close-ease")
        expect(backdropBlock).not.toContain("--yorozu-media-chrome-ms")
    })

    it("chrome reveals during opening, not only after ghost land", () => {
        let css = readFileSync(join(here, "default.css"), "utf8")
        let openingHeader =
            '[data-yorozu-media-viewer][data-phase="opening"]:not([data-swipe-dismiss]) [data-yorozu-media-header]'
        expect(css).toContain(openingHeader)
        let openingBlock =
            css.match(
                /(?:^|\n)\[data-yorozu-media-viewer\]\[data-phase="opening"\]:not\(\[data-swipe-dismiss\]\) \[data-yorozu-media-header\][\s\S]*?\{[^}]*\}/,
            )?.[0] ?? ""
        expect(openingBlock).toContain("[data-yorozu-media-footer]")
        expect(openingBlock).toContain("[data-yorozu-media-chrome]")
        expect(openingBlock).toContain("[data-yorozu-media-filmstrip-clip]")
        expect(openingBlock).toContain("clip-path: inset(0 0 0 0)")
        expect(openingBlock).toContain("--yorozu-media-chrome-ease")
    })

    it("handoff class reveals the viewport under the flying clone", () => {
        let css = readFileSync(join(here, "default.css"), "utf8")
        let animatingIdx = css.indexOf("html.yorozu-media-ghost-animating [data-yorozu-media-viewport]")
        let handoffIdx = css.indexOf("html.yorozu-media-ghost-handoff [data-yorozu-media-viewport]")
        expect(animatingIdx).toBeGreaterThanOrEqual(0)
        expect(handoffIdx).toBeGreaterThan(animatingIdx)
        let handoffBlock =
            css.match(/(?:^|\n)html\.yorozu-media-ghost-handoff \[data-yorozu-media-viewport\]\s*\{[^}]*\}/)?.[0] ?? ""
        expect(handoffBlock).toContain("visibility: visible")
    })

    it("closing chrome uses chrome-close duration", () => {
        let css = readFileSync(join(here, "default.css"), "utf8")
        let closingBlock =
            css.match(
                /(?:^|\n)\[data-yorozu-media-viewer\]\[data-phase="closing"\] \[data-yorozu-media-header\][\s\S]*?\{[^}]*\}/,
            )?.[0] ?? ""
        expect(closingBlock).toContain('[data-yorozu-media-viewer][data-phase="closing"] [data-yorozu-media-header]')
        expect(closingBlock).toContain("--yorozu-media-chrome-close-ms")
        expect(closingBlock).toContain("--yorozu-media-chrome-hide-ease")
    })

    it("closing phase does not set pointer-events none so leftover gestures stay on the overlay", () => {
        let css = readFileSync(join(here, "default.css"), "utf8")
        expect(css).not.toMatch(/\[data-yorozu-media-viewer\]\[data-phase="closing"\]\s*\{[^}]*pointer-events:\s*none/)
    })

    it("hidden chrome fades opacity on the four hosts", () => {
        let css = readFileSync(join(here, "default.css"), "utf8")
        expect(css).toContain('[data-chrome="hidden"]')
        expect(css).toContain("opacity: 0")
        let hostTransition =
            css.match(
                /\[data-yorozu-media-header\],\s*\[data-yorozu-media-footer\],\s*\[data-yorozu-media-chrome\],\s*\[data-yorozu-media-filmstrip-clip\]\s*\{[^}]*\}/,
            )?.[0] ?? ""
        expect(hostTransition).toContain("opacity")
        expect(hostTransition).toContain("--yorozu-media-chrome-ms")
        expect(css).toContain('[data-yorozu-media-viewer][data-chrome="hidden"] [data-yorozu-media-filmstrip]')
    })

    it("footer sits above the filmstrip when the strip is present and stays at bottom when not", () => {
        let css = readFileSync(join(here, "default.css"), "utf8")
        let footerBlock = css.match(/(?:^|\n)\[data-yorozu-media-footer\]\s*\{[^}]*\}/)?.[0] ?? ""
        expect(footerBlock).toContain("bottom: 0")
        expect(css).toContain(
            "[data-yorozu-media-viewer]:has([data-yorozu-media-filmstrip]) [data-yorozu-media-footer]",
        )
        expect(css).toContain("bottom: var(--yorozu-media-filmstrip-thumb-h)")
    })

    it("tokens include filmstrip stage gap and shared thumb height", () => {
        let css = readFileSync(join(here, "tokens.css"), "utf8")
        expect(css).toContain("--yorozu-media-filmstrip-stage-gap: 0.75rem")
        expect(css).toContain("--yorozu-media-filmstrip-thumb-h: 4rem")
        expect(css).not.toContain("--yorozu-media-filmstrip-current-h")
    })

    it("filmstrip presence adds pane bottom padding above the strip", () => {
        let css = readFileSync(join(here, "default.css"), "utf8")
        expect(css).toContain("[data-yorozu-media-viewer]:has([data-yorozu-media-filmstrip]) [data-yorozu-media-pane]")
        expect(css).toContain(
            "var(--yorozu-media-filmstrip-thumb-h) + var(--yorozu-media-filmstrip-stage-gap) +\n            var(--yorozu-media-footer-h, 0px)",
        )
    })

    it("current filmstrip thumb is the same height; bar and chrome clear thumb-h", () => {
        let css = readFileSync(join(here, "default.css"), "utf8")
        let filmstripBlock =
            css.match(
                /(?:^|\n)\[data-yorozu-media-filmstrip-clip\]\s*\{[^}]*height:\s*var\(--yorozu-media-filmstrip-thumb-h\)[^}]*\}/,
            )?.[0] ?? ""
        expect(filmstripBlock).toContain("height: var(--yorozu-media-filmstrip-thumb-h)")
        let thumbBlock = css.match(/(?:^|\n)\[data-yorozu-media-thumb\]\s*\{[^}]*\}/)?.[0] ?? ""
        expect(thumbBlock).toContain("height: var(--yorozu-media-filmstrip-thumb-h)")
        expect(thumbBlock).toContain("opacity: 1")
        expect(thumbBlock).toContain("position: relative")
        expect(thumbBlock).toContain("outline: none")
        expect(thumbBlock).toContain("--yorozu-media-filmstrip-ease")
        expect(thumbBlock).not.toContain("height var(--yorozu-media-filmstrip-ms)")
        expect(css).toContain(
            "[data-yorozu-media-filmstrip]:not([data-virtualized]) [data-yorozu-media-thumb][data-current]",
        )
        expect(css).toContain('[data-yorozu-media-filmstrip][data-overflow="true"]:not([data-virtualized])')
        expect(css).toContain("margin-inline-start: 0")
        expect(css).toContain("--yorozu-media-filmstrip-current-gap")
        expect(css).not.toContain("height: var(--yorozu-media-filmstrip-current-h)")
        expect(css).toContain("bottom: var(--yorozu-media-filmstrip-thumb-h)")
        expect(css).toContain(
            "var(--yorozu-media-filmstrip-thumb-h) + var(--yorozu-media-filmstrip-stage-gap) +\n            var(--yorozu-media-footer-h, 0px)",
        )
        expect(css).not.toContain("--yorozu-media-filmstrip-current-h")
    })

    it("edge thumbs fade only when the strip does not overflow", () => {
        let css = readFileSync(join(here, "default.css"), "utf8")
        expect(css).toContain('[data-overflow="false"]')
        expect(css).toContain('[data-edge="start"]')
        expect(css).toContain('[data-edge="end"]')
        expect(css).toContain("linear-gradient(to right, transparent, #000 50%)")
        expect(css).toContain("linear-gradient(to left, transparent, #000 50%)")
    })

    it("overflowing clip fades at both edges without :has() or selected-end attrs", () => {
        let css = readFileSync(join(here, "default.css"), "utf8")
        expect(css).toContain('[data-yorozu-media-filmstrip-clip][data-overflow="true"]')
        expect(css).toContain("--yorozu-media-filmstrip-clip-fade")
        expect(css).toContain("-webkit-mask-image")
        expect(css).not.toContain("data-fade-start")
        expect(css).not.toContain("data-fade-end")
        let clipOverflow =
            css.match(/(?:^|\n)\[data-yorozu-media-filmstrip-clip\]\[data-overflow="true"\]\s*\{[^}]*\}/)?.[0] ?? ""
        expect(clipOverflow).toContain("mask-image")
        expect(clipOverflow).toContain("--yorozu-media-filmstrip-clip-fade")
        expect(clipOverflow).not.toContain(":has(")
    })

    it("fitting overflow-false keeps thumb data-edge fades and does not mask the clip", () => {
        let css = readFileSync(join(here, "default.css"), "utf8")
        expect(css).toContain('[data-overflow="false"]')
        expect(css).toContain('[data-edge="start"]')
        expect(css).toContain('[data-edge="end"]')
        expect(css).toContain("linear-gradient(to right, transparent, #000 50%)")
        expect(css).toContain("linear-gradient(to left, transparent, #000 50%)")
        let clipFalse =
            css.match(/(?:^|\n)\[data-yorozu-media-filmstrip-clip\]\[data-overflow="false"\]\s*\{[^}]*\}/)?.[0] ?? ""
        expect(clipFalse).toBe("")
    })

    it("tap motion uses filmstrip-tap-ms", () => {
        let css = readFileSync(join(here, "default.css"), "utf8")
        expect(css).toContain('[data-filmstrip-motion="tap"]')
        expect(css).toContain("--yorozu-media-filmstrip-tap-ms")
    })

    it("swipe motion zeros thumb transitions and in-flow current margin-inline", () => {
        let css = readFileSync(join(here, "default.css"), "utf8")
        expect(css).toContain('[data-filmstrip-motion="swipe"]')
        let swipeThumbs =
            css.match(/(?:^|\n)\[data-filmstrip-motion="swipe"\]\s*\[data-yorozu-media-thumb\]\s*\{[^}]*\}/)?.[0] ?? ""
        expect(swipeThumbs).toContain("transition: none")
        let swipeCurrent =
            css.match(
                /(?:^|\n)\[data-filmstrip-motion="swipe"\]:not\(\[data-virtualized\]\)\s*\[data-yorozu-media-thumb\]\[data-current\]\s*\{[^}]*\}/,
            )?.[0] ?? ""
        expect(swipeCurrent).toContain("margin-inline: 0")
    })

    it("40rem full-bleed forces clip 100% and zero pad-x", () => {
        let css = readFileSync(join(here, "default.css"), "utf8")
        expect(css).toContain("@media (max-width: 40rem)")
        expect(css).toContain("width: 100%")
        expect(css).toContain("max-width: 100%")
        expect(css).toContain("--yorozu-media-pad-x: 0")
        expect(css).toContain("--yorozu-media-slide-gap: 40px")
    })

    it("reduced-motion chrome snaps without killing thumb transitions", () => {
        let css = readFileSync(join(here, "default.css"), "utf8")
        let chromeReduce =
            [...css.matchAll(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\n\}/g)]
                .map((match) => match[0])
                .find((block) => block.includes("[data-yorozu-media-header]")) ?? ""
        expect(chromeReduce).toContain("@media (prefers-reduced-motion: reduce)")
        expect(chromeReduce).toContain("[data-yorozu-media-header]")
        expect(chromeReduce).toContain("[data-yorozu-media-backdrop]")
        expect(chromeReduce).not.toContain("[data-yorozu-media-thumb]")
        expect(css).toContain("[data-yorozu-media-strip][data-switch]")
        expect(css).toContain("animation: none")
    })

    it("does not pad the viewport the absolute strip overlays; pads a descendant the strip lays out", () => {
        let css = readFileSync(join(here, "default.css"), "utf8")
        let viewportBlock = css.match(/(?:^|\n)\[data-yorozu-media-viewport\]\s*\{[^}]*\}/)?.[0] ?? ""
        expect(viewportBlock).toContain("overflow: hidden")
        expect(viewportBlock).not.toContain("padding")
        let stripBlock = css.match(/(?:^|\n)\[data-yorozu-media-strip\]\s*\{[^}]*\}/)?.[0] ?? ""
        expect(stripBlock).toContain("inset: 0")
        let paneBlock = css.match(/(?:^|\n)\[data-yorozu-media-pane\]\s*\{[^}]*\}/)?.[0] ?? ""
        expect(paneBlock).toContain("--yorozu-media-pad-top")
        expect(paneBlock).toContain("--yorozu-media-pad-x")
        expect(paneBlock).toContain("--yorozu-media-pad-bottom")
    })

    it("clip-child cover beats active-stage contain", () => {
        let css = readFileSync(join(here, "default.css"), "utf8")
        let attrCount = (selectorList: string): number => {
            let first = selectorList.split(",")[0] ?? ""
            return (first.match(/\[[^\]]+\]/g) ?? []).length
        }
        let coverRule = [...css.matchAll(/([^{}]+)\{[^}]*object-fit:\s*cover[^}]*\}/g)]
            .map((match) => match[1]!.trim())
            .find((selector) => selector.includes("[data-yorozu-media-clip]"))
        expect(coverRule).toBeTruthy()
        let containRule = [...css.matchAll(/([^{}]+)\{[^}]*object-fit:\s*contain[^}]*\}/g)]
            .map((match) => match[1]!.trim())
            .find((selector) => selector.includes('[data-side="active"]'))
        expect(containRule).toBeTruthy()
        expect(attrCount(coverRule!)).toBeGreaterThan(attrCount(containRule!))
    })

    it("live pager hook zeros pad-x and clip radius without opaque fill", () => {
        let css = readFileSync(join(here, "default.css"), "utf8")
        let clipBlock = css.match(/(?:^|\n)\[data-yorozu-media-clip\]\s*\{[^}]*\}/)?.[0] ?? ""
        expect(clipBlock).toContain("overflow: hidden")
        expect(css).toContain("[data-yorozu-media-viewport][data-pager-field] [data-yorozu-media-pane]")
        expect(css).toContain("padding-left: 0")
        expect(css).toContain("padding-right: 0")
        expect(css).toContain("[data-yorozu-media-viewport][data-pager-field] [data-yorozu-media-clip]")
        expect(css).toContain("border-radius: 0")
        expect(css).not.toContain("var(--yorozu-media-pager-field)")
        expect(css).not.toContain("--yorozu-media-pager-field")
        expect(css).not.toMatch(/(?:^|\n)\[data-yorozu-media-viewport\]\[data-pager-field\]\s*\{/)
    })

    it("thumb keyboard focus is a wash with no ring, and forced colors keep an outline", () => {
        let css = readFileSync(join(here, "default.css"), "utf8")
        let focus = css.match(/\[data-yorozu-media-thumb\]:focus-visible\s*\{[^}]*\}/)?.[0] ?? ""
        expect(focus).toContain("outline: var(--yorozu-media-thumb-focus-outline)")
        let wash = css.match(/\[data-yorozu-media-thumb\]:focus-visible::after\s*\{[^}]*\}/)?.[0] ?? ""
        expect(wash).toContain("background: var(--yorozu-media-thumb-focus)")
        expect(wash).not.toContain("transition")
        expect(wash).not.toContain("animation")
        let forced =
            [...css.matchAll(/@media \(forced-colors: active\) \{[\s\S]*?\n\}/g)]
                .map((match) => match[0])
                .find((block) => block.includes("[data-yorozu-media-thumb]:focus-visible")) ?? ""
        expect(forced).toContain("outline: 2px solid CanvasText")
        expect(forced).not.toContain("outline: none")
        let reduced =
            [...css.matchAll(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\n\}/g)]
                .map((match) => match[0])
                .find((block) => block.includes("[data-yorozu-media-header]")) ?? ""
        expect(reduced).not.toContain("[data-yorozu-media-thumb]")
    })

    it("package.json exports tokens.css and default.css", () => {
        let pkg = JSON.parse(readFileSync(join(pkgRoot, "package.json"), "utf8")) as {
            exports: Record<string, string>
        }
        expect(pkg.exports["./tokens.css"]).toBe("./src/tokens.css")
        expect(pkg.exports["./default.css"]).toBe("./src/default.css")
    })
})
