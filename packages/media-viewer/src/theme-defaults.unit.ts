import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

let here = dirname(fileURLToPath(import.meta.url))
let tokens = readFileSync(join(here, "tokens.css"), "utf8")
let css = readFileSync(join(here, "default.css"), "utf8")

describe("media viewer theme defaults", () => {
    it("near-opaque scrim, 72 px stage pads, radius 6, slimmer transparent filmstrip, stronger thumb focus wash", () => {
        for (let s of [
            "--yorozu-media-scrim: rgba(8, 8, 9, 0.965)",
            "--yorozu-media-pad-top: 4.5rem",
            "--yorozu-media-pad-x: 4.5rem",
            "--yorozu-media-radius: 0.375rem",
            "--yorozu-media-filmstrip-thumb-h: 3.5rem",
            "--yorozu-media-filmstrip-bg: transparent",
            "--yorozu-media-thumb-focus: rgba(255, 255, 255, 0.42)",
        ])
            expect(tokens).toContain(s)
    })
    it("full motion: idle hide fades over --yorozu-media-chrome-hide-ms (320 ms); show stays chrome-ms", () => {
        expect(tokens).toContain("--yorozu-media-chrome-hide-ms: 320ms")
        expect(tokens).toContain("--yorozu-media-chrome-ms: 150ms")
        let hidden =
            css.match(
                /\[data-yorozu-media-viewer\]\[data-chrome="hidden"\] \[data-yorozu-media-filmstrip-clip\] \{[^}]*\}/,
            )?.[0] ?? ""
        expect(hidden).toContain("transition-duration: var(--yorozu-media-chrome-hide-ms)")
    })
    it("reduced motion: chrome changes stay instant (transition: none) under prefers-reduced-motion", () => {
        let reduce =
            [...css.matchAll(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\n\}/g)]
                .map((m) => m[0])
                .find((b) => b.includes("[data-yorozu-media-header]")) ?? ""
        expect(reduce).toContain("transition: none")
    })
    it("data-reduced drops chrome transitions when the host reduced callback is on", () => {
        expect(css).toContain("[data-yorozu-media-viewer][data-reduced] {\n    transition: none;\n}")
    })
})
