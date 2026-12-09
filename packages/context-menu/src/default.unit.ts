import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

let here = dirname(fileURLToPath(import.meta.url))
let pkgRoot = join(here, "..")

let tokenNames = [
    "--yorozu-menu-min-width",
    "--yorozu-menu-radius",
    "--yorozu-menu-pad-block",
    "--yorozu-menu-z",
    "--yorozu-menu-bg",
    "--yorozu-menu-shadow",
    "--yorozu-menu-color",
    "--yorozu-menu-font-size",
    "--yorozu-menu-font-weight",
    "--yorozu-menu-font-family",
    "--yorozu-menu-blur",
    "--yorozu-menu-item-margin",
    "--yorozu-menu-item-padding",
    "--yorozu-menu-item-padding-inline-end",
    "--yorozu-menu-item-radius",
    "--yorozu-menu-item-gap",
    "--yorozu-menu-item-min-block",
    "--yorozu-menu-item-hover",
    "--yorozu-menu-item-focus",
    "--yorozu-menu-item-focus-color",
    "--yorozu-menu-item-active-scale",
    "--yorozu-menu-icon-size",
    "--yorozu-menu-icon-color",
    "--yorozu-menu-icon-focus-color",
    "--yorozu-menu-destructive",
    "--yorozu-menu-destructive-hover",
    "--yorozu-menu-destructive-focus",
    "--yorozu-menu-destructive-focus-color",
    "--yorozu-menu-divider",
    "--yorozu-menu-disabled-opacity",
    "--yorozu-menu-item-disabled-focus",
    "--yorozu-menu-item-disabled-focus-color",
    "--yorozu-menu-divider-margin",
]

describe("default compact menu styles", () => {
    it("tokens.css defines each --yorozu-menu-* variable", () => {
        let css = readFileSync(join(here, "tokens.css"), "utf8")
        for (let name of tokenNames) {
            expect(css).toContain(name)
        }
        expect(css).toContain("--yorozu-menu-divider-margin: 0.25rem 0.5rem")
        expect(css).toContain("--yorozu-menu-item-focus: #111111")
        expect(css).toContain("--yorozu-menu-item-focus-color: #ffffff")
        expect(css).toContain("--yorozu-menu-destructive-hover: var(--yorozu-menu-item-hover);")
        expect(css).toContain("--yorozu-menu-destructive-focus: var(--yorozu-menu-destructive);")
        expect(css).toContain("--yorozu-menu-destructive-focus-color: #ffffff;")
        expect(css).toContain("--yorozu-menu-icon-focus-color: #bbbbbb;")
        expect(css).toContain("--yorozu-menu-icon-focus-color: #444444;")
        let light = css.match(/\[data-theme="light"\][\s\S]*?\{([^}]*)\}/)
        expect(light?.[1]).toContain("--yorozu-menu-icon-focus-color: #bbbbbb;")
        expect(css).toContain("--yorozu-menu-item-disabled-focus-color: var(--yorozu-menu-color)")
    })

    it("default.css paints hover and focus-visible from separate tokens without a focus ring", () => {
        let css = readFileSync(join(here, "default.css"), "utf8")
        expect(css).toContain('@import "./tokens.css"')
        expect(css).not.toContain("outline: auto")
        expect(css).not.toContain("outline-offset")
        let rootRule = css.match(/\[data-yorozu-menu\]\s*\{[^}]*\}/)
        expect(rootRule?.[0]).toContain("outline: none")
        let rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
        let hoverRule = rules.find(
            (m) =>
                m[1].includes('[role="menuitem"]:hover') &&
                m[1].includes('[role="menuitemcheckbox"]:hover') &&
                m[2].includes("--yorozu-menu-item-hover"),
        )
        expect(hoverRule).toBeDefined()
        let focusRule = rules.find(
            (m) =>
                m[1].includes('[role="menuitem"]:focus-visible') &&
                m[1].includes('[role="menuitemcheckbox"]:focus-visible') &&
                m[2].includes("background: var(--yorozu-menu-item-focus);") &&
                m[2].includes("color: var(--yorozu-menu-item-focus-color);") &&
                m[2].includes("--yorozu-menu-icon-color: var(--yorozu-menu-icon-focus-color);") &&
                m[2].includes("outline: var(--yorozu-menu-item-focus-outline, none);"),
        )
        expect(focusRule).toBeDefined()
        expect(css).not.toMatch(/:focus(?!-visible)/)
    })

    it("forced colors draws a focus outline and reduced motion drops the press scale", () => {
        let css = readFileSync(join(here, "default.css"), "utf8")
        let forced = css.match(/@media \(forced-colors: active\)\s*\{[\s\S]*?\}\s*\}/)
        expect(forced?.[0]).toContain(":focus-visible")
        expect(forced?.[0]).toContain("outline: 2px solid CanvasText")
        let reduced = css.match(/@media \(prefers-reduced-motion: reduce\)\s*\{[\s\S]*?\}\s*\}/)
        expect(reduced?.[0]).toMatch(/:active:not\(\.disabled\):not\(\[aria-disabled="true"\]\)/)
        expect(reduced?.[0]).toContain("transform: scale(1)")
        let reducedBodies = [...(reduced?.[0] ?? "").matchAll(/\{([^{}]*)\}/g)].map((m) => m[1].trim())
        expect(reducedBodies).toEqual(["transform: scale(1);"])
        expect(reduced?.[0]).not.toContain("--yorozu-menu-item-disabled-focus")
        expect(reduced?.[0]).not.toContain("--yorozu-menu-item-disabled-focus-color")
        expect(forced?.[0]).not.toContain(":not(.disabled)")
        expect(forced?.[0]).not.toContain("aria-disabled")
        expect(reduced?.[0]).not.toContain("--yorozu-menu-destructive")
        expect(css).toContain('[role="menuitem"].destructive:focus-visible')
        expect(css).toContain('[role="menuitemcheckbox"].destructive:focus-visible')
    })

    it("package.json exports tokens.css and default.css", () => {
        let pkg = JSON.parse(readFileSync(join(pkgRoot, "package.json"), "utf8")) as {
            exports: Record<string, string>
        }
        expect(pkg.exports["./tokens.css"]).toBe("./src/tokens.css")
        expect(pkg.exports["./default.css"]).toBe("./src/default.css")
    })

    it("disabled items do not keep the focus wash", () => {
        let css = readFileSync(join(here, "default.css"), "utf8")
        expect(css).toMatch(/\[aria-disabled="true"\]:focus-visible/)
        expect(css).toMatch(/\.disabled:focus-visible/)
        expect(css).toContain("--yorozu-menu-divider-margin")
        expect(css).toMatch(/:active:not\(\.disabled\):not\(\[aria-disabled="true"\]\)/)
    })

    it("destructive hover and focus-visible read their own tokens before the disabled reset", () => {
        let css = readFileSync(join(here, "default.css"), "utf8")
        let rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
        let hoverIndex = rules.findIndex(
            (m) =>
                m[1].includes('[role="menuitem"].destructive:hover') &&
                m[1].includes('[role="menuitemcheckbox"].destructive:hover') &&
                m[2].includes("background: var(--yorozu-menu-destructive-hover);"),
        )
        let focusIndex = rules.findIndex(
            (m) =>
                m[1].includes('[role="menuitem"].destructive:focus-visible') &&
                m[1].includes('[role="menuitemcheckbox"].destructive:focus-visible') &&
                m[2].includes("background: var(--yorozu-menu-destructive-focus);") &&
                m[2].includes("color: var(--yorozu-menu-destructive-focus-color);") &&
                m[2].includes("--yorozu-menu-icon-color: var(--yorozu-menu-destructive-focus-color);"),
        )
        let disabledIndex = rules.findIndex(
            (m) =>
                m[1].includes('[role="menuitem"].disabled:hover') &&
                m[1].includes('[role="menuitem"][aria-disabled="true"]:hover') &&
                m[2].includes("background: transparent;"),
        )
        let disabledFocusIndex = rules.findIndex(
            (m) =>
                m[1].includes('[role="menuitem"].disabled:focus-visible') &&
                m[1].includes('[role="menuitem"][aria-disabled="true"]:focus-visible') &&
                m[2].includes("background: var(--yorozu-menu-item-disabled-focus);") &&
                m[2].includes("color: var(--yorozu-menu-item-disabled-focus-color);") &&
                m[2].includes("--yorozu-menu-icon-color: inherit;") &&
                m[2].includes("opacity: 1;"),
        )
        expect(hoverIndex).toBeGreaterThan(-1)
        expect(focusIndex).toBeGreaterThan(hoverIndex)
        expect(disabledIndex).toBeGreaterThan(focusIndex)
        expect(disabledFocusIndex).toBeGreaterThan(focusIndex)
    })
})
