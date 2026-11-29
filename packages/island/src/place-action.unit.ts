import { describe, expect, it } from "vitest"
import {
    ACTION_ISLAND_BOTTOM_DOCK_PX,
    ACTION_ISLAND_CURSOR_INSET_PX,
    ACTION_ISLAND_CURSOR_OFFSET_PX,
    ACTION_ISLAND_MARGIN_PX,
    ACTION_ISLAND_MAX_HEIGHT_PX,
    ACTION_ISLAND_MIN_HEIGHT_PX,
    placeActionIsland,
    type PlaceActionIslandInput,
    type PlaceActionIslandResult,
} from "./place-action"

let defaults: PlaceActionIslandInput = {
    point: { x: 400, y: 100 },
    width: 360,
    height: 440,
    viewportWidth: 1280,
    viewportHeight: 800,
}

function place(input: Partial<PlaceActionIslandInput> = {}): PlaceActionIslandResult {
    return placeActionIsland({ ...defaults, ...input, point: input.point ?? defaults.point })
}

describe("placeActionIsland tokens", () => {
    it("exports the placement defaults", () => {
        expect(ACTION_ISLAND_CURSOR_OFFSET_PX).toBe(8)
        expect(ACTION_ISLAND_CURSOR_INSET_PX).toBe(20)
        expect(ACTION_ISLAND_MARGIN_PX).toBe(12)
        expect(ACTION_ISLAND_BOTTOM_DOCK_PX).toBe(16)
        expect(ACTION_ISLAND_MIN_HEIGHT_PX).toBe(280)
        expect(ACTION_ISLAND_MAX_HEIGHT_PX).toBe(600)
    })
})

describe("placeActionIsland", () => {
    it.each([
        {
            name: "fits below",
            input: {},
            result: { left: 380, top: 108, bottom: null, width: 360, mode: "below", height: 440 },
        },
        {
            name: "docks when it would overflow",
            input: { point: { x: 400, y: 600 } },
            result: { left: 380, top: null, bottom: 16, width: 360, mode: "docked", height: 440 },
        },
        {
            name: "prevMode docked sticks on a below-fitting point",
            input: { prevMode: "docked" as const },
            result: { left: 380, top: null, bottom: 16, width: 360, mode: "docked", height: 440 },
        },
        {
            name: "width shrinks on a narrow viewport",
            input: { viewportWidth: 300 },
            result: { left: 12, top: 108, bottom: null, width: 276, mode: "below", height: 440 },
        },
        {
            name: "left clamps at the left edge",
            input: { point: { x: 5, y: 100 } },
            result: { left: 12, top: 108, bottom: null, width: 360, mode: "below", height: 440 },
        },
        {
            name: "left clamps at the right edge",
            input: { point: { x: 1270, y: 100 } },
            result: { left: 908, top: 108, bottom: null, width: 360, mode: "below", height: 440 },
        },
        {
            name: "height floors at min(minHeight, vh - 2m)",
            input: { viewportHeight: 200 },
            result: { left: 380, top: null, bottom: 16, width: 360, mode: "docked", height: 176 },
        },
        {
            name: "height caps at maxHeight",
            input: { height: 800 },
            result: { left: 380, top: 108, bottom: null, width: 360, mode: "below", height: 600 },
        },
        {
            name: "height caps at available when docked",
            input: { viewportHeight: 400 },
            result: { left: 380, top: null, bottom: 16, width: 360, mode: "docked", height: 372 },
        },
        {
            name: "short confirm is not padded when minHeight is below the default",
            input: { height: 80, minHeight: 80 },
            result: { left: 380, top: 108, bottom: null, width: 360, mode: "below", height: 80 },
        },
        {
            name: "default minHeight pads a short design height",
            input: { height: 80 },
            result: { left: 380, top: 108, bottom: null, width: 360, mode: "below", height: 280 },
        },
        {
            name: "short design height near the bottom docks after minHeight pad",
            input: { height: 160, point: { x: 400, y: 600 } },
            result: { left: 380, top: null, bottom: 16, width: 360, mode: "docked", height: 280 },
        },
    ] satisfies { name: string; input: Partial<PlaceActionIslandInput>; result: PlaceActionIslandResult }[])(
        "$name",
        ({ input, result }) => {
            expect(place(input)).toEqual(result)
        },
    )

    it("does not stay below when prevMode is below and the box overflows", () => {
        expect(place({ point: { x: 400, y: 600 }, prevMode: "below" }).mode).toBe("docked")
    })

    it("never places the below island above the point", () => {
        let out = place()
        expect(out.mode).toBe("below")
        expect(out.top).toBe(100 + ACTION_ISLAND_CURSOR_OFFSET_PX)
        expect(out.top).toBeGreaterThan(100)
    })
})
