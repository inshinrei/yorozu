// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { firstFocusable, trapTab } from "./focus"

function tabEvent(shiftKey = false): KeyboardEvent {
    return new KeyboardEvent("keydown", {
        key: "Tab",
        bubbles: true,
        cancelable: true,
        shiftKey,
    })
}

function checkVisibility(this: HTMLElement, options?: CheckVisibilityOptions): boolean {
    let node: HTMLElement | null = this
    while (node) {
        if (node.hidden) return false
        if (node.style.display === "none") return false
        if (options?.visibilityProperty === true && node.style.visibility === "hidden") return false
        node = node.parentElement
    }
    return true
}

describe("trapTab", () => {
    let root: HTMLElement
    let first: HTMLButtonElement
    let middle: HTMLButtonElement
    let last: HTMLButtonElement
    let previousCheckVisibility: typeof HTMLElement.prototype.checkVisibility

    beforeEach(() => {
        previousCheckVisibility = HTMLElement.prototype.checkVisibility
        HTMLElement.prototype.checkVisibility = checkVisibility
        root = document.createElement("div")
        first = document.createElement("button")
        first.textContent = "a"
        middle = document.createElement("button")
        middle.textContent = "b"
        last = document.createElement("button")
        last.textContent = "c"
        root.append(first, middle, last)
        document.body.append(root)
    })

    afterEach(() => {
        if (previousCheckVisibility) {
            HTMLElement.prototype.checkVisibility = previousCheckVisibility
        } else {
            Reflect.deleteProperty(HTMLElement.prototype, "checkVisibility")
        }
        root.remove()
    })

    it("firstFocusable skips hidden descendants", () => {
        first.hidden = true
        expect(firstFocusable(root)).toBe(middle)
    })

    it("trapTab on the last focusable moves to the first", () => {
        last.focus()
        let event = tabEvent()
        trapTab(root, event)
        expect(event.defaultPrevented).toBe(true)
        expect(document.activeElement).toBe(first)
    })

    it("Shift+Tab on the first focusable moves to the last", () => {
        first.focus()
        let event = tabEvent(true)
        trapTab(root, event)
        expect(event.defaultPrevented).toBe(true)
        expect(document.activeElement).toBe(last)
    })

    it("Tab from the first focusable moves to the next", () => {
        first.focus()
        let event = tabEvent()
        trapTab(root, event)
        expect(event.defaultPrevented).toBe(true)
        expect(document.activeElement).toBe(middle)
    })

    it("ignores when event.defaultPrevented", () => {
        last.focus()
        let event = tabEvent()
        event.preventDefault()
        trapTab(root, event)
        expect(document.activeElement).toBe(last)
    })

    it("skips hidden descendants", () => {
        middle.hidden = true
        first.focus()
        let event = tabEvent()
        trapTab(root, event)
        expect(document.activeElement).toBe(last)
    })

    it("skips focusables in a display:none subtree", () => {
        let wrap = document.createElement("div")
        wrap.style.display = "none"
        wrap.append(middle)
        root.replaceChildren(first, wrap, last)
        first.focus()
        let event = tabEvent()
        trapTab(root, event)
        expect(document.activeElement).toBe(last)
    })

    it("skips focusables in a visibility:hidden subtree", () => {
        let wrap = document.createElement("div")
        wrap.style.visibility = "hidden"
        wrap.append(middle)
        root.replaceChildren(first, wrap, last)
        first.focus()
        let event = tabEvent()
        trapTab(root, event)
        expect(document.activeElement).toBe(last)
    })

    it("skips focusables in an inert subtree", () => {
        let wrap = document.createElement("div")
        wrap.setAttribute("inert", "")
        wrap.append(middle)
        root.replaceChildren(first, wrap, last)
        first.focus()
        let event = tabEvent()
        trapTab(root, event)
        expect(document.activeElement).toBe(last)
    })

    it("falls back to getClientRects when checkVisibility is missing", () => {
        Reflect.deleteProperty(HTMLElement.prototype, "checkVisibility")
        let shown = (): DOMRectList => [new DOMRect(0, 0, 10, 10)] as unknown as DOMRectList
        first.getClientRects = shown
        last.getClientRects = shown
        middle.getClientRects = (): DOMRectList => [] as unknown as DOMRectList
        first.focus()
        let event = tabEvent()
        trapTab(root, event)
        expect(document.activeElement).toBe(last)
    })
})
