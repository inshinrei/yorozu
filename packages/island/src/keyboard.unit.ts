// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { moveIslandActive } from "./keyboard"

function option(id?: string, disabled = false): HTMLElement {
    let el = document.createElement("div")
    el.setAttribute("role", "option")
    if (id) el.id = id
    if (disabled) el.setAttribute("aria-disabled", "true")
    return el
}

describe("moveIslandActive", () => {
    let listbox: HTMLElement
    let input: HTMLInputElement
    let first: HTMLElement
    let disabled: HTMLElement
    let last: HTMLElement

    beforeEach(() => {
        listbox = document.createElement("div")
        listbox.setAttribute("role", "listbox")
        first = option("opt-a")
        disabled = option("opt-b", true)
        last = option("opt-c")
        listbox.append(first, disabled, last)
        input = document.createElement("input")
        input.setAttribute("role", "combobox")
        document.body.append(listbox, input)
    })

    afterEach(() => {
        listbox.remove()
        input.remove()
    })

    it("moveIslandActive moves aria-activedescendant to the next option", () => {
        input.setAttribute("aria-activedescendant", "opt-a")
        let next = moveIslandActive(listbox, input, 1)
        expect(next).toBe(last)
        expect(input.getAttribute("aria-activedescendant")).toBe("opt-c")
    })

    it("moveIslandActive wraps from last to first", () => {
        input.setAttribute("aria-activedescendant", "opt-c")
        let next = moveIslandActive(listbox, input, 1)
        expect(next).toBe(first)
        expect(input.getAttribute("aria-activedescendant")).toBe("opt-a")
    })

    it("wraps from first to last", () => {
        input.setAttribute("aria-activedescendant", "opt-a")
        let next = moveIslandActive(listbox, input, -1)
        expect(next).toBe(last)
        expect(input.getAttribute("aria-activedescendant")).toBe("opt-c")
    })

    it("with no active option, +1 selects the first enabled", () => {
        let next = moveIslandActive(listbox, input, 1)
        expect(next).toBe(first)
        expect(input.getAttribute("aria-activedescendant")).toBe("opt-a")
    })

    it("assigns an id when the option has none", () => {
        let unnamed = option()
        listbox.replaceChildren(unnamed)
        let next = moveIslandActive(listbox, input, 1)
        expect(next).toBe(unnamed)
        expect(unnamed.id).not.toBe("")
        expect(input.getAttribute("aria-activedescendant")).toBe(unnamed.id)
    })

    it("returns null when there are no enabled options", () => {
        listbox.replaceChildren(option("opt-x", true))
        expect(moveIslandActive(listbox, input, 1)).toBeNull()
        expect(input.getAttribute("aria-activedescendant")).toBeNull()
    })
})
