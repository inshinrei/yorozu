import { createAnchoredExpand } from "@yorozu/animations"
import { getAnimationLevel } from "../level"

const TARGET_PX: number = 280
const REST_PX: number = 40

export function mountAnchoredExpand(root: HTMLElement): () => void {
    let tester = document.createElement("div")
    tester.className = "pg-tester"

    let toolbar = document.createElement("div")
    toolbar.className = "pg-toolbar"

    let openBtn = document.createElement("button")
    openBtn.type = "button"
    openBtn.className = "pg-btn pg-btn-primary"
    openBtn.textContent = "Open"

    let closeBtn = document.createElement("button")
    closeBtn.type = "button"
    closeBtn.className = "pg-btn"
    closeBtn.textContent = "Close"

    let interruptBtn = document.createElement("button")
    interruptBtn.type = "button"
    interruptBtn.className = "pg-btn"
    interruptBtn.textContent = "Interrupt"

    let hint = document.createElement("p")
    hint.className = "pg-hint"
    hint.textContent =
        "Shell grows from a 40px tile. Interrupt calls the opposite mid-flight. Intensity uses the playground level switch."

    let stage = document.createElement("div")
    stage.className = "pg-expand-stage"

    let backdrop = document.createElement("div")
    backdrop.className = "pg-expand-backdrop"

    let cluster = document.createElement("div")
    cluster.className = "pg-expand-cluster"

    let shell = document.createElement("div")
    shell.className = "pg-expand-shell"

    let icon = document.createElement("span")
    icon.className = "pg-expand-icon"
    icon.textContent = "⌘"

    let field = document.createElement("span")
    field.className = "pg-expand-field"
    field.textContent = "Search"

    shell.append(icon, field)

    let panel = document.createElement("div")
    panel.className = "pg-expand-panel"
    let rows: HTMLElement[] = []
    for (let label of ["Recent", "Files", "Commands", "Settings"]) {
        let row = document.createElement("div")
        row.className = "pg-expand-row"
        row.textContent = label
        panel.append(row)
        rows.push(row)
    }

    cluster.append(shell, panel)
    stage.append(backdrop, cluster)
    toolbar.append(openBtn, closeBtn, interruptBtn)
    tester.append(toolbar, hint, stage)
    root.append(tester)

    let expand = createAnchoredExpand({
        shell,
        panel,
        backdrop,
        content: () => [field],
        panelContent: () => rows,
        getTargetWidth: () => TARGET_PX,
        restPx: REST_PX,
        level: getAnimationLevel,
    })

    openBtn.addEventListener("click", () => {
        void expand.open()
    })
    closeBtn.addEventListener("click", () => {
        void expand.close()
    })
    interruptBtn.addEventListener("click", () => {
        if (expand.phase === "opening" || expand.phase === "open") {
            void expand.close()
            return
        }
        void expand.open()
    })

    return () => {
        expand.destroy()
    }
}
