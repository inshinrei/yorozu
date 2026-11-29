export type IslandPhase = "closed" | "opening" | "open" | "closing"
export type IslandEvent = "open" | "close" | "settled" | "destroy"

export const ISLAND_OPEN_MS: number = 360
export const ISLAND_CLOSE_MS: number = 270
export const ISLAND_REDUCED_MS: number = 150
export const ISLAND_HISTORY_STATE: { yorozuIsland: 1 } = { yorozuIsland: 1 }

const NEXT: { readonly [P in IslandPhase]: { readonly [E in IslandEvent]: IslandPhase } } = {
    closed: {
        open: "opening",
        close: "closed",
        settled: "closed",
        destroy: "closed",
    },
    opening: {
        open: "opening",
        close: "closing",
        settled: "open",
        destroy: "closed",
    },
    open: {
        open: "open",
        close: "closing",
        settled: "open",
        destroy: "closed",
    },
    closing: {
        open: "opening",
        close: "closing",
        settled: "closed",
        destroy: "closed",
    },
}

export function nextIslandPhase(phase: IslandPhase, event: IslandEvent): IslandPhase {
    return NEXT[phase][event]
}
