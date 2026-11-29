const OPTION_SELECTOR: string = '[role="option"]:not([aria-disabled="true"])'

let nextOptionId = 0

function ensureId(el: HTMLElement): string {
    if (el.id) return el.id
    nextOptionId += 1
    el.id = `yorozu-island-option-${nextOptionId}`
    return el.id
}

export function moveIslandActive(listbox: HTMLElement, input: HTMLInputElement, direction: 1 | -1): HTMLElement | null {
    let options = Array.from(listbox.querySelectorAll<HTMLElement>(OPTION_SELECTOR))
    if (options.length === 0) return null

    let currentId = input.getAttribute("aria-activedescendant")
    let activeIndex = currentId ? options.findIndex((el) => el.id === currentId) : -1
    let nextIndex: number
    if (activeIndex < 0) {
        nextIndex = direction === 1 ? 0 : options.length - 1
    } else {
        nextIndex = (activeIndex + direction + options.length) % options.length
    }

    let option = options[nextIndex]
    if (option == null) return null
    input.setAttribute("aria-activedescendant", ensureId(option))
    option.scrollIntoView({ block: "nearest" })
    return option
}
