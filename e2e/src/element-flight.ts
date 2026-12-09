import { playElementFlight } from "@yorozu/animations"

let target = document.querySelector("#target")
if (!(target instanceof HTMLElement)) throw new Error("missing target")

type FlightInk = {
    dx: number
    dy: number
    rootIds: number
    childIds: number
}

declare global {
    interface Window {
        __flightInk: () => FlightInk
    }
}

function inkCenter(el: HTMLElement): { x: number; y: number } {
    let range = document.createRange()
    range.selectNodeContents(el)
    let box = range.getBoundingClientRect()
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 }
}

window.__flightInk = (): FlightInk => {
    let fromHeight = 48 / 0.62
    let from = { top: 40, left: 40, width: fromHeight, height: fromHeight }
    let landed = playElementFlight({
        host: document.body,
        from,
        to: target,
        content: "😀",
        durationMs: 0,
        landPulse: false,
        hideTarget: false,
        level: () => "high",
    })
    let ghost = document.body.querySelector("span[aria-hidden='true']")
    if (!(ghost instanceof HTMLElement)) throw new Error("missing ghost")
    let glyph = inkCenter(ghost)
    let dest = inkCenter(target)
    let dx = glyph.x - dest.x
    let dy = glyph.y - dest.y
    landed.cancel()

    let source = document.createElement("span")
    source.id = "flight-glyph"
    let child = document.createElement("span")
    child.id = "flight-child"
    child.textContent = "😀"
    source.append(child)
    document.body.append(source)
    let ids = playElementFlight({
        host: document.body,
        from,
        to: target,
        content: source,
        durationMs: 5000,
        landPulse: false,
        hideTarget: false,
        level: () => "high",
    })
    let rootIds = document.querySelectorAll("#flight-glyph").length
    let childIds = document.querySelectorAll("#flight-child").length
    ids.cancel()
    return { dx, dy, rootIds, childIds }
}
