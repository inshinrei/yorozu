import { playElementFlight } from "@yorozu/animations"

let target = document.querySelector("#target")
if (!(target instanceof HTMLElement)) throw new Error("missing target")

type FlightInk = {
    dx: number
    dy: number
    ids: number
}

declare global {
    interface Window {
        __flightInk: () => FlightInk
    }
}

window.__flightInk = (): FlightInk => {
    let glyph = document.createElement("span")
    glyph.id = "flight-glyph"
    glyph.textContent = "😀"
    glyph.style.display = "inline-block"
    glyph.style.width = "60px"
    glyph.style.height = "60px"
    document.body.append(glyph)
    let fromHeight = 48 / 0.62
    let playback = playElementFlight({
        host: document.body,
        from: { top: 40, left: 40, width: fromHeight, height: fromHeight },
        to: target,
        content: glyph,
        durationMs: 5000,
        landPulse: false,
        hideTarget: false,
        level: () => "high",
    })
    let ghost = document.body.querySelector("span[aria-hidden='true']")
    if (!(ghost instanceof HTMLElement)) throw new Error("missing ghost")
    let child = ghost.firstElementChild
    if (!(child instanceof HTMLElement)) throw new Error("missing glyph")
    let box = ghost.getBoundingClientRect()
    let ink = child.getBoundingClientRect()
    let dx = ink.left + ink.width / 2 - (box.left + box.width / 2)
    let dy = ink.top + ink.height / 2 - (box.top + box.height / 2)
    let ids = document.querySelectorAll("#flight-glyph").length
    playback.cancel()
    return { dx, dy, ids }
}
