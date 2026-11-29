export const MENU_FOCUSABLE_SELECTOR: string =
    '[role="menuitem"]:not(.disabled):not([aria-disabled="true"]), [role="menuitemcheckbox"]:not(.disabled):not([aria-disabled="true"]), [role="menuitemradio"]:not(.disabled):not([aria-disabled="true"])'

export type HandleMenuKeyOpts = {
    wrap?: boolean
    typeahead?: boolean
    onOpenSubmenu?: (item: HTMLElement) => void
    onCloseSubmenu?: () => void
}

function focusableItems(root: HTMLElement): HTMLElement[] {
    return Array.from(root.querySelectorAll<HTMLElement>(MENU_FOCUSABLE_SELECTOR))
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

export function moveMenuFocus(root: HTMLElement, direction: 1 | -1): void {
    let items = focusableItems(root)
    if (items.length === 0) return
    focusMenuItem(items[stepIndex(items, direction, false)]!)
}

export function activateMenuItem(item: HTMLElement): "close" | "stay" {
    let role = item.getAttribute("role")
    if (role === "menuitemcheckbox" || role === "menuitemradio") {
        let checked = item.getAttribute("aria-checked") === "true"
        item.setAttribute("aria-checked", checked ? "false" : "true")
        return "stay"
    }
    return "close"
}

export function handleMenuKey(e: KeyboardEvent, root: HTMLElement, opts?: HandleMenuKeyOpts): boolean {
    let items = focusableItems(root)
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
        if (current?.hasAttribute("aria-haspopup")) {
            e.preventDefault()
            opts?.onOpenSubmenu?.(current)
            return true
        }
        if (current != null && activateMenuItem(current) === "stay") {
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
        let needle = k.toLowerCase()
        let start = activeIndex(items) + 1
        for (let s = 0; s < items.length; s++) {
            let i = (start + s) % items.length
            let text = (items[i]!.textContent ?? "").trim().toLowerCase()
            if (text.startsWith(needle)) {
                e.preventDefault()
                focusMenuItem(items[i]!)
                return true
            }
        }
        return false
    }

    return false
}
