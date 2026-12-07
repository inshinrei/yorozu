import "@yorozu/ui/default.css"
import { createScrollArea, type ScrollArea } from "@yorozu/ui"

declare global {
    interface Window {
        __sa: ScrollArea
        __mk: (el: HTMLElement) => ScrollArea
    }
}

let scroller = document.querySelector<HTMLElement>("#scroller")!
window.__sa = createScrollArea({ scroller, mode: "overlay" })
window.__mk = (el: HTMLElement): ScrollArea => createScrollArea({ scroller: el, mode: "overlay", theme: "dark" })
