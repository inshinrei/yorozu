import { describe, expect, it } from "vitest"
import * as confirmTooltip from "./index"

describe("package barrel", () => {
    it("does not export the anchor test reset", () => {
        expect("__resetConfirmAnchorForTests" in confirmTooltip).toBe(false)
    })
})
