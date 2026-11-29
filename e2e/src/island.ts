import "@yorozu/island/default.css"
import { createIsland } from "@yorozu/island"

let root = document.querySelector("[data-yorozu-island]")
let trigger = document.querySelector("[data-yorozu-island-trigger]")
let shell = document.querySelector("[data-yorozu-island-shell]")
let panel = document.querySelector("[data-yorozu-island-panel]")
let backdrop = document.querySelector("[data-yorozu-island-backdrop]")
let input = document.querySelector("[data-yorozu-island] input")

if (
    !(root instanceof HTMLElement) ||
    !(trigger instanceof HTMLElement) ||
    !(shell instanceof HTMLElement) ||
    !(panel instanceof HTMLElement) ||
    !(backdrop instanceof HTMLElement) ||
    !(input instanceof HTMLInputElement)
) {
    throw new Error("missing island markup")
}

createIsland({
    root,
    trigger,
    shell,
    input,
    panel,
    backdrop,
    level: () => "low",
})
