// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest"
import {
    MENU_FOCUSABLE_SELECTOR,
    MENU_ITEM_SELECTOR,
    activateMenuItem,
    handleMenuKey,
    isMenuItemDisabled,
    moveMenuFocus,
} from "./keyboard"

describe("moveMenuFocus", () => {
    let root: HTMLElement
    let first: HTMLElement
    let disabled: HTMLElement
    let last: HTMLElement
    let scrollIntoView: Mock<HTMLElement["scrollIntoView"]>

    beforeEach(() => {
        scrollIntoView = vi.fn<HTMLElement["scrollIntoView"]>()
        HTMLElement.prototype.scrollIntoView = scrollIntoView

        root = document.createElement("div")
        first = document.createElement("div")
        first.setAttribute("role", "menuitem")
        first.tabIndex = 0
        disabled = document.createElement("div")
        disabled.setAttribute("role", "menuitem")
        disabled.className = "disabled"
        disabled.tabIndex = 0
        last = document.createElement("div")
        last.setAttribute("role", "menuitem")
        last.tabIndex = 0
        root.append(first, disabled, last)
        document.body.append(root)
    })

    afterEach(() => {
        root.remove()
        vi.restoreAllMocks()
    })

    it("exposes the focusable selector verbatim", () => {
        expect(MENU_FOCUSABLE_SELECTOR).toBe(
            '[role="menuitem"]:not(.disabled):not([aria-disabled="true"]), [role="menuitemcheckbox"]:not(.disabled):not([aria-disabled="true"]), [role="menuitemradio"]:not(.disabled):not([aria-disabled="true"])',
        )
    })

    it("moves +1 to the first enabled item, then the last; -1 returns to the first", () => {
        moveMenuFocus(root, 1)
        expect(document.activeElement).toBe(first)
        expect(scrollIntoView).toHaveBeenCalledWith({ block: "nearest" })

        moveMenuFocus(root, 1)
        expect(document.activeElement).toBe(last)

        moveMenuFocus(root, -1)
        expect(document.activeElement).toBe(first)
    })

    it("skips aria-disabled middle items like .disabled", () => {
        let ariaDisabled = document.createElement("div")
        ariaDisabled.setAttribute("role", "menuitem")
        ariaDisabled.setAttribute("aria-disabled", "true")
        ariaDisabled.tabIndex = 0
        root.replaceChildren(first, ariaDisabled, last)

        moveMenuFocus(root, 1)
        expect(document.activeElement).toBe(first)
        moveMenuFocus(root, 1)
        expect(document.activeElement).toBe(last)
        moveMenuFocus(root, -1)
        expect(document.activeElement).toBe(first)
    })

    it("clamps at the ends instead of wrapping", () => {
        moveMenuFocus(root, 1)
        moveMenuFocus(root, 1)
        expect(document.activeElement).toBe(last)
        moveMenuFocus(root, 1)
        expect(document.activeElement).toBe(last)
    })

    it("includes menuitemradio in the focusable set", () => {
        let radio = document.createElement("div")
        radio.setAttribute("role", "menuitemradio")
        radio.tabIndex = 0
        root.replaceChildren(first, radio)
        moveMenuFocus(root, 1)
        expect(document.activeElement).toBe(first)
        moveMenuFocus(root, 1)
        expect(document.activeElement).toBe(radio)
    })
})

function item(role: string, label: string, extra?: { hasPopup?: boolean }): HTMLElement {
    let el = document.createElement("div")
    el.setAttribute("role", role)
    el.tabIndex = 0
    el.textContent = label
    if (extra?.hasPopup) el.setAttribute("aria-haspopup", "menu")
    return el
}

function key(keyName: string, extra?: KeyboardEventInit): KeyboardEvent {
    return new KeyboardEvent("keydown", { key: keyName, bubbles: true, cancelable: true, ...extra })
}

describe("handleMenuKey", () => {
    let root: HTMLElement
    let alpha: HTMLElement
    let bravo: HTMLElement
    let more: HTMLElement
    let scrollIntoView: Mock<HTMLElement["scrollIntoView"]>

    beforeEach(() => {
        scrollIntoView = vi.fn<HTMLElement["scrollIntoView"]>()
        HTMLElement.prototype.scrollIntoView = scrollIntoView
        root = document.createElement("div")
        alpha = item("menuitem", "Alpha")
        bravo = item("menuitem", "Bravo")
        more = item("menuitem", "More", { hasPopup: true })
        root.append(alpha, bravo, more)
        document.body.append(root)
    })

    afterEach(() => {
        root.remove()
        vi.useRealTimers()
        vi.restoreAllMocks()
    })

    it("wraps ArrowDown and ArrowUp by default", () => {
        let down = key("ArrowDown")
        expect(handleMenuKey(down, root)).toBe(true)
        expect(down.defaultPrevented).toBe(true)
        expect(document.activeElement).toBe(alpha)

        expect(handleMenuKey(key("ArrowDown"), root)).toBe(true)
        expect(document.activeElement).toBe(bravo)
        expect(handleMenuKey(key("ArrowDown"), root)).toBe(true)
        expect(document.activeElement).toBe(more)
        expect(handleMenuKey(key("ArrowDown"), root)).toBe(true)
        expect(document.activeElement).toBe(alpha)

        expect(handleMenuKey(key("ArrowUp"), root)).toBe(true)
        expect(document.activeElement).toBe(more)
    })

    it("clamps ArrowDown when wrap is false", () => {
        handleMenuKey(key("ArrowDown"), root, { wrap: false })
        handleMenuKey(key("ArrowDown"), root, { wrap: false })
        handleMenuKey(key("ArrowDown"), root, { wrap: false })
        expect(document.activeElement).toBe(more)
        handleMenuKey(key("ArrowDown"), root, { wrap: false })
        expect(document.activeElement).toBe(more)
    })

    it("jumps Home and End to the first and last focusable items", () => {
        handleMenuKey(key("ArrowDown"), root)
        handleMenuKey(key("ArrowDown"), root)
        expect(document.activeElement).toBe(bravo)
        expect(handleMenuKey(key("End"), root)).toBe(true)
        expect(document.activeElement).toBe(more)
        expect(handleMenuKey(key("Home"), root)).toBe(true)
        expect(document.activeElement).toBe(alpha)
    })

    it("opens a submenu on Right, Enter, and Space for aria-haspopup", () => {
        let opened: HTMLElement[] = []
        more.focus()
        expect(handleMenuKey(key("ArrowRight"), root, { onOpenSubmenu: (el) => opened.push(el) })).toBe(true)
        expect(opened).toEqual([more])
        expect(handleMenuKey(key("Enter"), root, { onOpenSubmenu: (el) => opened.push(el) })).toBe(true)
        expect(handleMenuKey(key(" "), root, { onOpenSubmenu: (el) => opened.push(el) })).toBe(true)
        expect(opened).toEqual([more, more, more])
    })

    it("returns false for Enter and Space on a normal item", () => {
        alpha.focus()
        let enter = key("Enter")
        let space = key(" ")
        expect(handleMenuKey(enter, root, { onOpenSubmenu: () => {} })).toBe(false)
        expect(enter.defaultPrevented).toBe(false)
        expect(handleMenuKey(space, root, { onOpenSubmenu: () => {} })).toBe(false)
        expect(space.defaultPrevented).toBe(false)
    })

    it("toggles checkbox and radio rows and keeps them handled", () => {
        let check = item("menuitemcheckbox", "Pinned")
        let radio = item("menuitemradio", "Unread")
        root.replaceChildren(check, radio)
        check.focus()
        let enter = key("Enter")
        expect(handleMenuKey(enter, root)).toBe(true)
        expect(enter.defaultPrevented).toBe(true)
        expect(check.getAttribute("aria-checked")).toBe("true")
        expect(handleMenuKey(key("Enter"), root)).toBe(true)
        expect(check.getAttribute("aria-checked")).toBe("false")

        radio.focus()
        let space = key(" ")
        expect(handleMenuKey(space, root)).toBe(true)
        expect(space.defaultPrevented).toBe(true)
        expect(radio.getAttribute("aria-checked")).toBe("true")
    })

    it("closes a nested menu on Left and Escape when onCloseSubmenu is provided", () => {
        let closed = 0
        more.focus()
        let left = key("ArrowLeft")
        expect(handleMenuKey(left, root, { onCloseSubmenu: () => closed++ })).toBe(true)
        expect(left.defaultPrevented).toBe(true)
        let esc = key("Escape")
        expect(handleMenuKey(esc, root, { onCloseSubmenu: () => closed++ })).toBe(true)
        expect(esc.defaultPrevented).toBe(true)
        expect(closed).toBe(2)
    })

    it("returns false for Escape when onCloseSubmenu is omitted", () => {
        let esc = key("Escape")
        expect(handleMenuKey(esc, root)).toBe(false)
        expect(esc.defaultPrevented).toBe(false)
    })

    it("typeahead focuses the next item whose text starts with the character, wrapping", () => {
        vi.useFakeTimers()
        vi.setSystemTime(0)
        alpha.focus()
        expect(handleMenuKey(key("b"), root)).toBe(true)
        expect(document.activeElement).toBe(bravo)
        vi.setSystemTime(500)
        expect(handleMenuKey(key("A"), root)).toBe(true)
        expect(document.activeElement).toBe(alpha)
        vi.setSystemTime(1000)
        expect(handleMenuKey(key("m"), root)).toBe(true)
        expect(document.activeElement).toBe(more)
        vi.setSystemTime(1001)
        expect(handleMenuKey(key("m"), root)).toBe(true)
        expect(document.activeElement).toBe(more)
    })

    it("ignores typeahead when typeahead is false", () => {
        alpha.focus()
        let e = key("b")
        expect(handleMenuKey(e, root, { typeahead: false })).toBe(false)
        expect(document.activeElement).toBe(alpha)
    })

    it("tells onActivate the checked state for a keyboard check row", () => {
        let check = item("menuitemcheckbox", "Muted")
        let radio = item("menuitemradio", "Unread")
        let other = item("menuitemradio", "All")
        other.setAttribute("aria-checked", "true")
        root.setAttribute("role", "menu")
        root.replaceChildren(check, radio, other)
        check.focus()
        let seen: { el: HTMLElement; checked: boolean }[] = []
        let onActivate = (el: HTMLElement, checked: boolean): void => {
            seen.push({ el, checked })
        }
        expect(handleMenuKey(key("Enter"), root, { onActivate })).toBe(true)
        expect(seen).toEqual([{ el: check, checked: true }])
        radio.focus()
        expect(handleMenuKey(key(" "), root, { onActivate })).toBe(true)
        expect(seen).toEqual([
            { el: check, checked: true },
            { el: radio, checked: true },
        ])
        expect(radio.getAttribute("aria-checked")).toBe("true")
        expect(other.getAttribute("aria-checked")).toBe("false")
    })

    it("typeahead buffer matches several letters typed within 500ms", () => {
        vi.useFakeTimers()
        vi.setSystemTime(0)
        let beta = item("menuitem", "Beta")
        let bravo = item("menuitem", "Bravo")
        root.replaceChildren(alpha, beta, bravo)
        alpha.focus()
        expect(handleMenuKey(key("b"), root)).toBe(true)
        expect(document.activeElement).toBe(beta)
        vi.setSystemTime(499)
        expect(handleMenuKey(key("r"), root)).toBe(true)
        expect(document.activeElement).toBe(bravo)
    })

    it("typeahead buffer expires after 500ms", () => {
        vi.useFakeTimers()
        vi.setSystemTime(0)
        let beta = item("menuitem", "Beta")
        let bravo = item("menuitem", "Bravo")
        root.replaceChildren(alpha, beta, bravo)
        alpha.focus()
        handleMenuKey(key("b"), root)
        expect(document.activeElement).toBe(beta)
        vi.setSystemTime(500)
        expect(handleMenuKey(key("r"), root)).toBe(false)
        expect(document.activeElement).toBe(beta)
    })
})

describe("activateMenuItem", () => {
    it("toggles checkbox and radio and closes a plain item", () => {
        let check = item("menuitemcheckbox", "Muted")
        let radio = item("menuitemradio", "All")
        let plain = item("menuitem", "Archive")
        expect(activateMenuItem(check)).toBe("stay")
        expect(check.getAttribute("aria-checked")).toBe("true")
        expect(activateMenuItem(check)).toBe("stay")
        expect(check.getAttribute("aria-checked")).toBe("false")
        expect(activateMenuItem(radio)).toBe("stay")
        expect(radio.getAttribute("aria-checked")).toBe("true")
        expect(activateMenuItem(plain)).toBe("close")
        expect(plain.getAttribute("aria-checked")).toBeNull()
    })

    it("checks a radio and unchecks only its group", () => {
        let menu = document.createElement("div")
        menu.setAttribute("role", "menu")
        let groupA = document.createElement("div")
        groupA.setAttribute("role", "group")
        let all = item("menuitemradio", "All")
        all.setAttribute("aria-checked", "true")
        let unread = item("menuitemradio", "Unread")
        groupA.append(all, unread)
        let groupB = document.createElement("div")
        groupB.setAttribute("role", "group")
        let muted = item("menuitemradio", "Muted")
        muted.setAttribute("aria-checked", "true")
        groupB.append(muted)
        menu.append(groupA, groupB)
        document.body.append(menu)

        expect(activateMenuItem(all)).toBe("stay")
        expect(all.getAttribute("aria-checked")).toBe("true")
        expect(unread.getAttribute("aria-checked")).not.toBe("true")

        expect(activateMenuItem(unread)).toBe("stay")
        expect(unread.getAttribute("aria-checked")).toBe("true")
        expect(all.getAttribute("aria-checked")).toBe("false")
        expect(muted.getAttribute("aria-checked")).toBe("true")
        menu.remove()
    })
})

describe("focusDisabled", () => {
    it("arrows land on aria-disabled items, Enter and Space on them do nothing", () => {
        HTMLElement.prototype.scrollIntoView = vi.fn()
        let root = document.createElement("div")
        let photo = item("menuitem", "Photo or video")
        let poll = item("menuitem", "Poll")
        poll.setAttribute("aria-disabled", "true")
        let link = item("menuitem", "Call link")
        link.classList.add("disabled")
        root.append(photo, poll, link)
        document.body.append(root)
        let onActivate = vi.fn()
        photo.focus()
        expect(handleMenuKey(key("ArrowDown"), root, { focusDisabled: true })).toBe(true)
        expect(document.activeElement).toBe(poll)
        let enter = key("Enter")
        expect(handleMenuKey(enter, root, { focusDisabled: true, onActivate })).toBe(true)
        expect(enter.defaultPrevented).toBe(true)
        expect(handleMenuKey(key(" "), root, { focusDisabled: true, onActivate })).toBe(true)
        expect(onActivate).not.toHaveBeenCalled()
        handleMenuKey(key("End"), root, { focusDisabled: true })
        expect(document.activeElement).toBe(link)
        handleMenuKey(key("ArrowDown"), root)
        expect(document.activeElement).toBe(photo)
        moveMenuFocus(root, 1, { focusDisabled: true })
        expect(document.activeElement).toBe(poll)
        expect(isMenuItemDisabled(poll)).toBe(true)
        expect(isMenuItemDisabled(photo)).toBe(false)
        expect(MENU_ITEM_SELECTOR).toContain('[role="menuitem"]')
        root.remove()
    })
})
