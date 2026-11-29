// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { trapTab } from "./focus"

function tabEvent(shiftKey = false): KeyboardEvent {
    return new KeyboardEvent("keydown", {
        key: "Tab",
        bubbles: true,
        cancelable: true,
        shiftKey,
    })
}

describe("trapTab", () => {
    let root: HTMLElement
    let first: HTMLButtonElement
    let middle: HTMLButtonElement
    let last: HTMLButtonElement

    beforeEach(() => {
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
        root.remove()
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
})
