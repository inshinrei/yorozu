export const MENU_FOCUSABLE_SELECTOR: string =
    '[role="menuitem"]:not(.disabled):not([aria-disabled="true"]), [role="menuitemcheckbox"]:not(.disabled):not([aria-disabled="true"]), [role="menuitemradio"]:not(.disabled):not([aria-disabled="true"])'

export const MENU_ITEM_SELECTOR: string = '[role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"]'

export type HandleMenuKeyOpts = {
    wrap?: boolean
    focusDisabled?: boolean
    typeahead?: boolean
    onOpenSubmenu?: (item: HTMLElement) => void
    onCloseSubmenu?: () => void
    onActivate?: (item: HTMLElement, checked: boolean) => void
}

const MENU_TYPEAHEAD_MS: number = 500

type TypeaheadState = {
    buffer: string
    at: number
}

let typeaheadByRoot = new WeakMap<HTMLElement, TypeaheadState>()

function typeaheadQuery(root: HTMLElement, char: string, now: number): string {
    let prev = typeaheadByRoot.get(root)
    let buffer = prev != null && now - prev.at < MENU_TYPEAHEAD_MS ? prev.buffer : ""
    buffer += char.toLowerCase()
    let repeated = buffer.length > 1 && buffer.split("").every((letter) => letter === buffer[0])
    if (repeated) buffer = buffer[0] ?? ""
    typeaheadByRoot.set(root, { buffer, at: now })
    return buffer
}

function focusableItems(root: HTMLElement, focusDisabled?: boolean): HTMLElement[] {
    return Array.from(root.querySelectorAll<HTMLElement>(focusDisabled ? MENU_ITEM_SELECTOR : MENU_FOCUSABLE_SELECTOR))
}

export function isMenuItemDisabled(item: HTMLElement): boolean {
    return item.classList.contains("disabled") || item.getAttribute("aria-disabled") === "true"
}

function focusMenuItem(item: HTMLElement): void {
    item.focus({ preventScroll: true })
    item.scrollIntoView({ block: "nearest" })
}

function activeIndex(items: HTMLElement[]): number {
    let active = document.activeElement
    if (!(active instanceof HTMLElement)) return -1
    return items.indexOf(active)
}

function stepIndex(items: HTMLElement[], direction: 1 | -1, wrap: boolean): number {
    let from = activeIndex(items)
    if (from < 0) return direction === 1 ? 0 : items.length - 1
    if (wrap) return (from + direction + items.length) % items.length
    return Math.min(Math.max(from + direction, 0), items.length - 1)
}

export function moveMenuFocus(root: HTMLElement, direction: 1 | -1, opts?: { focusDisabled?: boolean }): void {
    let items = focusableItems(root, opts?.focusDisabled)
    if (items.length === 0) return
    focusMenuItem(items[stepIndex(items, direction, false)]!)
}

function radioGroupOf(item: HTMLElement): HTMLElement | null {
    return item.closest("[role='group'], [role='menu'], [role='menubar']")
}

function checkRadio(item: HTMLElement): void {
    let group = radioGroupOf(item)
    if (group) {
        let radios = group.querySelectorAll<HTMLElement>("[role='menuitemradio']")
        for (let radio of radios) {
            if (radio === item) continue
            if (radioGroupOf(radio) !== group) continue
            radio.setAttribute("aria-checked", "false")
        }
    }
    item.setAttribute("aria-checked", "true")
}

export function activateMenuItem(
    item: HTMLElement,
    onActivate?: (item: HTMLElement, checked: boolean) => void,
): "close" | "stay" {
    let role = item.getAttribute("role")
    if (role === "menuitemcheckbox") {
        let checked = item.getAttribute("aria-checked") !== "true"
        item.setAttribute("aria-checked", checked ? "true" : "false")
        onActivate?.(item, checked)
        return "stay"
    }
    if (role === "menuitemradio") {
        checkRadio(item)
        onActivate?.(item, true)
        return "stay"
    }
    return "close"
}

export function handleMenuKey(e: KeyboardEvent, root: HTMLElement, opts?: HandleMenuKeyOpts): boolean {
    let items = focusableItems(root, opts?.focusDisabled)
    let wrap = opts?.wrap !== false
    let typeahead = opts?.typeahead !== false
    let k = e.key

    if (k === "ArrowDown" || k === "ArrowUp") {
        if (items.length === 0) return false
        e.preventDefault()
        focusMenuItem(items[stepIndex(items, k === "ArrowDown" ? 1 : -1, wrap)]!)
        return true
    }

    if (k === "Home" || k === "End") {
        if (items.length === 0) return false
        e.preventDefault()
        focusMenuItem(items[k === "Home" ? 0 : items.length - 1]!)
        return true
    }

    if (k === "ArrowRight") {
        e.preventDefault()
        let current = items[activeIndex(items)]
        if (current?.hasAttribute("aria-haspopup")) opts?.onOpenSubmenu?.(current)
        return true
    }

    if (k === "Enter" || k === " ") {
        let current = items[activeIndex(items)]
        if (current != null && isMenuItemDisabled(current)) {
            e.preventDefault()
            return true
        }
        if (current?.hasAttribute("aria-haspopup")) {
            e.preventDefault()
            opts?.onOpenSubmenu?.(current)
            return true
        }
        if (current != null && activateMenuItem(current, opts?.onActivate) === "stay") {
            e.preventDefault()
            return true
        }
        return false
    }

    if (k === "ArrowLeft") {
        e.preventDefault()
        opts?.onCloseSubmenu?.()
        return true
    }

    if (k === "Escape") {
        if (opts?.onCloseSubmenu == null) return false
        e.preventDefault()
        opts.onCloseSubmenu()
        return true
    }

    if (typeahead && k.length === 1 && /\S/.test(k) && !e.ctrlKey && !e.metaKey && !e.altKey && !e.isComposing) {
        if (items.length === 0) return false
        let query = typeaheadQuery(root, k, Date.now())
        let from = activeIndex(items)
        let start = query.length === 1 ? from + 1 : from
        if (start < 0) start = 0
        for (let s = 0; s < items.length; s++) {
            let i = (start + s) % items.length
            let text = (items[i]!.textContent ?? "").trim().toLowerCase()
            if (text.startsWith(query)) {
                e.preventDefault()
                focusMenuItem(items[i]!)
                return true
            }
        }
        return false
    }

    return false
}
