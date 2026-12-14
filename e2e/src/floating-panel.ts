import "@yorozu/floating-panel/default.css"
import { createFloatingPanel } from "@yorozu/floating-panel"

declare global {
    interface Window {
        __panel: {
            moveTo: (x: number, y: number) => void
            box: () => { x: number; y: number; w: number; h: number }
            close: () => void
        }
    }
}

let el = document.querySelector("[data-yorozu-floating-panel]")
let handle = document.querySelector("[data-yorozu-floating-panel-handle]")
let openButton = document.querySelector("[data-open]")
let closeButton = document.querySelector("[data-close]")
let returnButton = document.querySelector("[data-return]")

if (
    !(el instanceof HTMLElement) ||
    !(handle instanceof HTMLElement) ||
    !(openButton instanceof HTMLButtonElement) ||
    !(closeButton instanceof HTMLButtonElement) ||
    !(returnButton instanceof HTMLButtonElement)
) {
    throw new Error("missing floating panel markup")
}

let panel = createFloatingPanel({
    el,
    handle,
    label: "Notes",
    initial: { size: { w: 400, h: 420 } },
    returnFocus: () => returnButton,
    level: () => "low",
})

window.__panel = {
    moveTo(x, y) {
        panel.moveTo(x, y)
    },
    box() {
        return panel.box()
    },
    close() {
        panel.close()
    },
}

openButton.addEventListener("click", () => {
    panel.open()
})

closeButton.addEventListener("click", () => {
    panel.close()
})
