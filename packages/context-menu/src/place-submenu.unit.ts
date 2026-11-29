import { describe, expect, it } from "vitest"
import { MENU_VIEW_MARGIN_PX } from "./place-fixed"
import { MENU_SUBMENU_OFFSET_PX, placeSubmenu } from "./place-submenu"

function box(left: number, top: number, width: number, height: number): DOMRect {
    return {
        x: left,
        y: top,
        left,
        top,
        width,
        height,
        right: left + width,
        bottom: top + height,
        toJSON: () => ({}),
    } as DOMRect
}

describe("placeSubmenu", () => {
    it("opens to the right with a 2px overlap and origin on the parent edge", () => {
        let item = box(100, 80, 180, 32)
        let parent = box(100, 40, 180, 200)
        let out = placeSubmenu({
            item,
            parent,
            width: 160,
            height: 120,
            viewportWidth: 2000,
            viewportHeight: 2000,
        })
        expect(MENU_SUBMENU_OFFSET_PX).toBe(-6)
        expect(out.left).toBe(parent.right + MENU_SUBMENU_OFFSET_PX + 4)
        expect(out.top).toBe(item.top + MENU_SUBMENU_OFFSET_PX)
        expect(out.side).toBe("right")
        expect(out.origin).toBe("left top")
    })

    it("flips to the left when the right placement overflows the viewport margin", () => {
        let parent = box(800, 40, 180, 200)
        let item = box(800, 80, 180, 32)
        let out = placeSubmenu({
            item,
            parent,
            width: 160,
            height: 120,
            viewportWidth: 1000,
            viewportHeight: 2000,
        })
        expect(out.side).toBe("left")
        expect(out.left).toBe(parent.left - 160 - MENU_SUBMENU_OFFSET_PX - 4)
        expect(out.origin).toBe("right top")
    })

    it("clamps top into the viewport margin", () => {
        let item = box(100, 4, 180, 32)
        let parent = box(100, 4, 180, 200)
        let out = placeSubmenu({
            item,
            parent,
            width: 160,
            height: 120,
            viewportWidth: 2000,
            viewportHeight: 200,
        })
        expect(out.top).toBe(MENU_VIEW_MARGIN_PX)
        expect(out.left).toBe(parent.right + MENU_SUBMENU_OFFSET_PX + 4)
        expect(out.side).toBe("right")
    })

    it("clamps a flipped left that still sits past the margin", () => {
        let parent = box(20, 40, 40, 80)
        let item = box(20, 48, 40, 24)
        let out = placeSubmenu({
            item,
            parent,
            width: 200,
            height: 80,
            viewportWidth: 80,
            viewportHeight: 400,
        })
        expect(out.side).toBe("left")
        expect(out.left).toBe(MENU_VIEW_MARGIN_PX)
    })

    it("uses custom margin and offset", () => {
        let item = box(100, 80, 180, 32)
        let parent = box(100, 40, 180, 200)
        let out = placeSubmenu({
            item,
            parent,
            width: 160,
            height: 120,
            viewportWidth: 2000,
            viewportHeight: 2000,
            margin: 8,
            offset: 0,
        })
        expect(out.left).toBe(parent.right + 4)
        expect(out.top).toBe(item.top)
        expect(out.side).toBe("right")
    })
})
