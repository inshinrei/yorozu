import "@yorozu/island/default.css"
import { createMenuSession } from "@yorozu/context-menu"
import { createActionIsland, createIsland, type ActionIsland } from "@yorozu/island"

declare global {
    interface Window {
        __yorozuHistory: {
            createActionIsland: typeof createActionIsland
            createMenuSession: typeof createMenuSession
        }
        __yorozuHistoryCloses: string[]
        __yorozuHistoryClose: () => void
    }
}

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

let params = new URLSearchParams(location.search)

createIsland({
    root,
    trigger,
    shell,
    input,
    panel,
    backdrop,
    backdropPassive: params.has("passive"),
    modal: params.get("modal") === "0" ? false : undefined,
    level: () => "low",
})

let actionOpen = document.querySelector("[data-action-island-open]")
let actionUnder = document.querySelector("[data-action-island-under]")
let actionEl = document.querySelector("[data-action-island]")

if (
    !(actionOpen instanceof HTMLElement) ||
    !(actionUnder instanceof HTMLElement) ||
    !(actionEl instanceof HTMLElement)
) {
    throw new Error("missing action island markup")
}

actionUnder.addEventListener("click", () => {
    actionUnder.dataset.clicks = String(Number(actionUnder.dataset.clicks ?? "0") + 1)
})

let actionIsland: ActionIsland | undefined

window.__yorozuHistory = {
    createActionIsland,
    createMenuSession,
}

actionOpen.addEventListener("click", () => {
    actionIsland?.destroy()
    actionEl.style.display = "block"
    let box = actionOpen.getBoundingClientRect()
    actionIsland = createActionIsland({
        el: actionEl,
        point: { x: box.left, y: box.bottom },
        width: 280,
        height: () => 160,
        minHeight: 160,
        label: "Action",
        invoker: actionOpen,
        level: () => "low",
        onClose: () => {
            actionEl.style.display = "none"
        },
    })
})
