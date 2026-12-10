// @vitest-environment jsdom
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { attachToastRoot } from "./attach"
import { createToastSession, type ToastContent, type ToastSession } from "./session"

let here = dirname(fileURLToPath(import.meta.url))

describe("attachToastRoot closeButton", () => {
    let session: ToastSession<ToastContent>
    let root: HTMLElement
    let stop: (() => void) | undefined
    let seq = 0

    beforeEach(() => {
        seq = 0
        vi.useFakeTimers()
        session = createToastSession({ generateId: () => `id-${++seq}` })
        root = document.createElement("div")
        document.body.append(root)
    })

    afterEach(() => {
        stop?.()
        stop = undefined
        session.destroy()
        root.remove()
        vi.useRealTimers()
    })

    it("paints the close button by default", () => {
        stop = attachToastRoot(session, root, { level: () => "low" })
        session.show("Hello")
        let item = root.querySelector("[data-yorozu-toast]") as HTMLElement
        expect(item.querySelector("[data-yorozu-toast-close]")).toBeTruthy()
        expect(item.hasAttribute("data-no-close")).toBe(false)
    })

    it("closeButton: false paints none and marks data-no-close", () => {
        stop = attachToastRoot(session, root, { level: () => "low", closeButton: false })
        session.show("Hello")
        let item = root.querySelector("[data-yorozu-toast]") as HTMLElement
        expect(item.querySelector("[data-yorozu-toast-close]")).toBeNull()
        expect(item.hasAttribute("data-no-close")).toBe(true)
        expect(item.querySelector("[data-yorozu-toast-content]")!.textContent).toBe("Hello")
    })

    it("closeButton: false keeps the toast dismissible through the session and the timer", () => {
        stop = attachToastRoot(session, root, { level: () => "low", closeButton: false })
        session.show("Hello")
        session.dismiss("id-1")
        vi.advanceTimersByTime(1000)
        expect(root.querySelector("[data-yorozu-toast]")).toBeNull()
    })

    it("a function decides per toast", () => {
        stop = attachToastRoot(session, root, {
            level: () => "low",
            closeButton: (record) =>
                typeof record.content === "object" && (record.content as { state?: string }).state === "error",
        })
        session.show("Plain")
        session.show({ state: "error", text: "Failed" })
        let items = root.querySelectorAll("[data-yorozu-toast]")
        expect(items[0]!.querySelector("[data-yorozu-toast-close]")).toBeNull()
        expect(items[1]!.querySelector("[data-yorozu-toast-close]")).toBeTruthy()
    })

    it("permanent toast without a close button stays permanent", () => {
        stop = attachToastRoot(session, root, { level: () => "low", closeButton: false })
        session.show("stay", { permanent: true })
        let item = root.querySelector("[data-yorozu-toast]") as HTMLElement
        expect(item.hasAttribute("data-permanent")).toBe(true)
        vi.advanceTimersByTime(20_000)
        expect(root.querySelector("[data-yorozu-toast]")).toBeTruthy()
    })
})

describe("toast action skin tokens (r217)", () => {
    let css = readFileSync(join(here, "default.css"), "utf8")
    let tokens = readFileSync(join(here, "tokens.css"), "utf8")

    it("tokens.css declares the filled-action tokens with the old look as defaults", () => {
        for (let name of [
            "--yorozu-toast-action-bg: transparent",
            "--yorozu-toast-action-color: currentColor",
            "--yorozu-toast-action-radius: 0",
            "--yorozu-toast-action-padding: 0",
            "--yorozu-toast-action-min-block: 0",
        ]) {
            expect(tokens).toContain(name)
        }
        expect(tokens).not.toContain("--yorozu-toast-action-hover-bg")
    })

    it("default.css reads them, keeps the fill-only hover, and sets no border or outline", () => {
        let action = css.match(/(?:^|\n)\[data-yorozu-toast-action\]\s*\{[^}]*\}/)?.[0] ?? ""
        expect(action).toContain("background: var(--yorozu-toast-action-live-bg, var(--yorozu-toast-action-bg))")
        expect(action).toContain("border-radius: var(--yorozu-toast-action-radius)")
        expect(action).toContain("padding: var(--yorozu-toast-action-padding)")
        expect(action).toContain("font-size: var(--yorozu-toast-action-size, inherit)")
        expect(action).toContain("font-weight: var(--yorozu-toast-action-weight, inherit)")
        expect(action).toContain("border: none")
        expect(action).not.toContain("outline")
        expect(css).toContain("[data-yorozu-toast-action]:hover")
        expect(css).toContain("--yorozu-toast-action-live-bg: var(--yorozu-toast-action-hover-bg)")
    })

    it("the close gutter stays on the base rule; data-no-close restores the symmetric padding", () => {
        let base = css.match(/(?:^|\n)\[data-yorozu-toast\]\s*\{[^}]*\}/)?.[0] ?? ""
        expect(base).toContain("padding-inline-end: var(--yorozu-toast-close-gutter)")
        expect(css).toContain("[data-yorozu-toast]:where([data-no-close])")
        expect(css).not.toContain("[data-yorozu-toast][data-no-close]")
        expect(css).not.toContain(":not([data-no-close])")
    })
})
