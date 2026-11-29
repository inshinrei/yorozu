const FOCUSABLE_SELECTOR: string =
    'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

function focusables(root: HTMLElement): HTMLElement[] {
    let nodes = root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
    let items: HTMLElement[] = []
    for (let el of nodes) {
        if (el.hidden) continue
        if (el.tabIndex < 0) continue
        if (el.closest("[inert]")) continue
        if (!(el.checkVisibility?.({ visibilityProperty: true }) ?? el.getClientRects().length > 0)) continue
        items.push(el)
    }
    return items
}

export function firstFocusable(root: HTMLElement): HTMLElement | null {
    return focusables(root)[0] ?? null
}

export function trapTab(root: HTMLElement, event: KeyboardEvent): void {
    if (event.defaultPrevented) return
    if (event.key !== "Tab") return

    let items = focusables(root)
    if (items.length === 0) return

    let active = document.activeElement
    let activeIndex = active instanceof HTMLElement ? items.indexOf(active) : -1
    let nextIndex: number
    if (activeIndex < 0) {
        nextIndex = event.shiftKey ? items.length - 1 : 0
    } else if (event.shiftKey) {
        nextIndex = (activeIndex - 1 + items.length) % items.length
    } else {
        nextIndex = (activeIndex + 1) % items.length
    }

    let next = items[nextIndex]
    if (next == null) return
    event.preventDefault()
    next.focus()
}
