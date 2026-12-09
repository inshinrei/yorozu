// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest"
import { playElementFlight } from "./play"

describe("playElementFlight clone id", () => {
    let animate = HTMLElement.prototype.animate

    afterEach(() => {
        HTMLElement.prototype.animate = animate
        document.body.replaceChildren()
    })

    it("drops the cloned id and keeps the source id", () => {
        HTMLElement.prototype.animate = () =>
            ({
                finished: new Promise<void>(() => undefined),
                cancel() {},
            }) as unknown as Animation
        let source = document.createElement("em")
        source.id = "flight-glyph"
        let child = document.createElement("span")
        child.id = "flight-child"
        child.textContent = "glyph"
        source.append(child)
        document.body.append(source)
        let host = document.createElement("div")
        document.body.append(host)
        let target = document.createElement("span")
        target.getBoundingClientRect = () =>
            ({
                top: 50,
                left: 100,
                width: 40,
                height: 40,
                right: 140,
                bottom: 90,
                x: 100,
                y: 50,
                toJSON() {
                    return {}
                },
            }) as DOMRect
        document.body.append(target)
        let playback = playElementFlight({
            host,
            from: { top: 0, left: 0, width: 100, height: 100 },
            to: target,
            content: source,
            level: () => "high",
            landPulse: false,
        })
        expect(source.id).toBe("flight-glyph")
        expect(child.id).toBe("flight-child")
        expect(document.querySelectorAll("#flight-glyph")).toHaveLength(1)
        expect(document.querySelectorAll("#flight-child")).toHaveLength(1)
        let clone = host.querySelector("[aria-hidden='true']")?.firstElementChild
        expect(clone?.getAttribute("id")).toBeNull()
        expect(clone?.querySelector("[id]")).toBeNull()
        playback.cancel()
    })

    it("drops ids on the children of a cloned document fragment", () => {
        HTMLElement.prototype.animate = () =>
            ({
                finished: new Promise<void>(() => undefined),
                cancel() {},
            }) as unknown as Animation
        let child = document.createElement("span")
        child.id = "flight-child"
        child.textContent = "glyph"
        let fragment = document.createDocumentFragment()
        fragment.append(child)
        let host = document.createElement("div")
        document.body.append(host)
        let target = document.createElement("span")
        target.getBoundingClientRect = () =>
            ({
                top: 50,
                left: 100,
                width: 40,
                height: 40,
                right: 140,
                bottom: 90,
                x: 100,
                y: 50,
                toJSON() {
                    return {}
                },
            }) as DOMRect
        document.body.append(target)
        let playback = playElementFlight({
            host,
            from: { top: 0, left: 0, width: 100, height: 100 },
            to: target,
            content: fragment,
            level: () => "high",
            landPulse: false,
        })
        expect(child.id).toBe("flight-child")
        expect(document.querySelectorAll("#flight-child")).toHaveLength(0)
        expect(host.querySelector("[aria-hidden='true'] [id]")).toBeNull()
        playback.cancel()
    })
})
