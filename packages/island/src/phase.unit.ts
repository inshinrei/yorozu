import { describe, expect, it } from "vitest"
import {
    ISLAND_CLOSE_MS,
    ISLAND_HISTORY_STATE,
    ISLAND_OPEN_MS,
    ISLAND_REDUCED_MS,
    nextIslandPhase,
    type IslandEvent,
    type IslandPhase,
} from "./phase"

let rows: [IslandPhase, IslandEvent, IslandPhase][] = [
    ["closed", "open", "opening"],
    ["closed", "close", "closed"],
    ["closed", "settled", "closed"],
    ["closed", "destroy", "closed"],
    ["opening", "open", "opening"],
    ["opening", "close", "closing"],
    ["opening", "settled", "open"],
    ["opening", "destroy", "closed"],
    ["open", "open", "open"],
    ["open", "close", "closing"],
    ["open", "settled", "open"],
    ["open", "destroy", "closed"],
    ["closing", "open", "opening"],
    ["closing", "close", "closing"],
    ["closing", "settled", "closed"],
    ["closing", "destroy", "closed"],
]

describe("nextIslandPhase", () => {
    it.each(rows)("%s + %s → %s", (phase, event, next) => {
        expect(nextIslandPhase(phase, event)).toBe(next)
    })
})

describe("island session tokens", () => {
    it("exports timing and history constants", () => {
        expect(ISLAND_OPEN_MS).toBe(360)
        expect(ISLAND_CLOSE_MS).toBe(270)
        expect(ISLAND_REDUCED_MS).toBe(150)
        expect(ISLAND_HISTORY_STATE).toEqual({ yorozuIsland: 1 })
    })
})
