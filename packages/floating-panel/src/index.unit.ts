import { describe, expect, it } from "vitest"
import {
    clampBox,
    createFloatingPanel,
    edgesAt,
    initialBox,
    moveBox,
    narrowBox,
    parsePanelBox,
    resizeBox,
    snapBox,
} from "./index"

describe("floating panel barrel", () => {
    it("exports the session and the place helpers", () => {
        expect(typeof createFloatingPanel).toBe("function")
        expect(typeof edgesAt).toBe("function")
        expect(typeof initialBox).toBe("function")
        expect(typeof clampBox).toBe("function")
        expect(typeof snapBox).toBe("function")
        expect(typeof moveBox).toBe("function")
        expect(typeof resizeBox).toBe("function")
        expect(typeof narrowBox).toBe("function")
        expect(typeof parsePanelBox).toBe("function")
    })
})
