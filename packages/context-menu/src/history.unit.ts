// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest"
import { MENU_HISTORY_STATE, bindHistoryLayer, isMenuHistoryState, resetHistoryStack } from "./history"

describe("bindHistoryLayer", () => {
    afterEach(() => {
        resetHistoryStack()
        vi.restoreAllMocks()
        Reflect.deleteProperty(history, "state")
    })

    it("pushes { yorozuMenu: 1 } on bind", () => {
        let pushState = vi.spyOn(history, "pushState")
        let go = vi.spyOn(history, "go").mockImplementation(() => {})
        let layer = bindHistoryLayer({ onBack: () => {} })
        expect(pushState).toHaveBeenCalledWith(MENU_HISTORY_STATE, "")
        expect(MENU_HISTORY_STATE).toEqual({ yorozuMenu: 1 })
        // Pretend we are still on the menu marker so release takes the go(-1) path.
        Object.defineProperty(history, "state", {
            configurable: true,
            get: () => MENU_HISTORY_STATE,
        })
        layer.release()
        expect(go).toHaveBeenCalledWith(-1)
        Reflect.deleteProperty(history, "state")
    })

    it("popstate calls onBack once", () => {
        vi.spyOn(history, "pushState").mockImplementation(() => {})
        let onBack = vi.fn()
        bindHistoryLayer({ onBack })
        window.dispatchEvent(new PopStateEvent("popstate", { state: null }))
        expect(onBack).toHaveBeenCalledTimes(1)
        window.dispatchEvent(new PopStateEvent("popstate", { state: null }))
        expect(onBack).toHaveBeenCalledTimes(1)
    })

    it("release goes -1 once and ignores that popstate", () => {
        vi.spyOn(history, "pushState").mockImplementation(() => {})
        let onBack = vi.fn()
        let go = vi.spyOn(history, "go").mockImplementation(() => {})
        Object.defineProperty(history, "state", {
            configurable: true,
            get: () => MENU_HISTORY_STATE,
        })
        let layer = bindHistoryLayer({ onBack })
        layer.release()
        expect(go).toHaveBeenCalledWith(-1)
        expect(go).toHaveBeenCalledTimes(1)
        window.dispatchEvent(new PopStateEvent("popstate", { state: MENU_HISTORY_STATE }))
        expect(onBack).not.toHaveBeenCalled()
        Reflect.deleteProperty(history, "state")
    })

    it("pushes a custom host marker when state is passed", () => {
        let pushState = vi.spyOn(history, "pushState")
        vi.spyOn(history, "go").mockImplementation(() => {})
        Object.defineProperty(history, "state", {
            configurable: true,
            get: () => ({ hostMenu: 1 }),
        })
        let layer = bindHistoryLayer({
            onBack: () => {},
            state: { hostMenu: 1 },
        })
        expect(pushState).toHaveBeenCalledWith({ hostMenu: 1 }, "")
        layer.release()
        Reflect.deleteProperty(history, "state")
    })

    it("a self back that drops the new entry pushes that marker again", () => {
        let state: unknown = { yorozuIsland: 1 }
        Object.defineProperty(history, "state", {
            configurable: true,
            get: () => state,
        })
        vi.spyOn(history, "go").mockImplementation(() => {
            state = null
        })
        vi.spyOn(history, "pushState").mockImplementation((next) => {
            state = next
        })
        let second = vi.fn()
        try {
            let opened = bindHistoryLayer({ onBack: () => {}, state: { yorozuIsland: 1 } })
            opened.release()
            bindHistoryLayer({ onBack: second, state: { yorozuIsland: 1 } })
            state = null
            window.dispatchEvent(new PopStateEvent("popstate"))
            expect(second).not.toHaveBeenCalled()
            expect(state).toEqual({ yorozuIsland: 1 })
        } finally {
            Reflect.deleteProperty(history, "state")
        }
    })

    it("a release popstate does not close a layer bound in the same turn", () => {
        vi.spyOn(history, "pushState").mockImplementation(() => {})
        let go = vi.spyOn(history, "go").mockImplementation(() => {})
        Object.defineProperty(history, "state", {
            configurable: true,
            get: () => ({ yorozuIsland: 1 }),
        })
        let first = vi.fn()
        let second = vi.fn()
        try {
            let opened = bindHistoryLayer({ onBack: first, state: { yorozuIsland: 1 } })
            opened.release()
            expect(go).toHaveBeenCalledWith(-1)
            bindHistoryLayer({ onBack: second, state: { yorozuIsland: 1 } })
            window.dispatchEvent(new PopStateEvent("popstate"))
            expect(first).not.toHaveBeenCalled()
            expect(second).not.toHaveBeenCalled()
            window.dispatchEvent(new PopStateEvent("popstate"))
            expect(second).toHaveBeenCalledTimes(1)
        } finally {
            Reflect.deleteProperty(history, "state")
        }
    })

    it("releasing a covered layer pops it together with the layer above", () => {
        let state: unknown = null
        Object.defineProperty(history, "state", {
            configurable: true,
            get: () => state,
        })
        let go = vi.spyOn(history, "go").mockImplementation(() => {})
        vi.spyOn(history, "pushState").mockImplementation((next) => {
            state = next
        })
        let menuBack = vi.fn()
        let islandBack = vi.fn()
        try {
            let menu = bindHistoryLayer({ onBack: menuBack })
            let island = bindHistoryLayer({ onBack: islandBack, state: { yorozuIsland: 1 } })
            menu.release()
            expect(go).not.toHaveBeenCalled()
            island.release()
            expect(go).toHaveBeenCalledTimes(1)
            expect(go).toHaveBeenCalledWith(-2)
            window.dispatchEvent(new PopStateEvent("popstate"))
            expect(menuBack).not.toHaveBeenCalled()
            expect(islandBack).not.toHaveBeenCalled()
        } finally {
            Reflect.deleteProperty(history, "state")
        }
    })

    it("back on the top layer also drops released layers under it", () => {
        let state: unknown = null
        Object.defineProperty(history, "state", {
            configurable: true,
            get: () => state,
        })
        let go = vi.spyOn(history, "go").mockImplementation(() => {})
        vi.spyOn(history, "pushState").mockImplementation((next) => {
            state = next
        })
        let menuBack = vi.fn()
        let islandBack = vi.fn()
        try {
            let menu = bindHistoryLayer({ onBack: menuBack })
            bindHistoryLayer({ onBack: islandBack, state: { yorozuIsland: 1 } })
            menu.release()
            expect(go).not.toHaveBeenCalled()
            state = MENU_HISTORY_STATE
            window.dispatchEvent(new PopStateEvent("popstate"))
            expect(islandBack).toHaveBeenCalledTimes(1)
            expect(menuBack).not.toHaveBeenCalled()
            expect(go).toHaveBeenCalledTimes(1)
            expect(go).toHaveBeenCalledWith(-1)
        } finally {
            Reflect.deleteProperty(history, "state")
        }
    })
})

describe("isMenuHistoryState", () => {
    it("matches the default and custom markers", () => {
        expect(isMenuHistoryState({ yorozuMenu: 1 })).toBe(true)
        expect(isMenuHistoryState({ hostMenu: 1 }, { hostMenu: 1 })).toBe(true)
        expect(isMenuHistoryState({ yorozuMenu: 1 }, { hostMenu: 1 })).toBe(false)
        expect(isMenuHistoryState(null)).toBe(false)
    })
})
