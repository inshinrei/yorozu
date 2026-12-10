import { describe, expect, it } from "vitest"
import { chooseInstructionSet, decideKeep, median } from "./prune"

describe("median", () => {
    it("picks the middle of an odd count and the mean of an even count", () => {
        expect(median([1, 9, 3])).toBe(3)
        expect(median([1, 2, 3, 4])).toBe(2.5)
    })
})

describe("chooseInstructionSet", () => {
    it("keeps C when nobody is ahead by 2", () => {
        expect(chooseInstructionSet({ A: [8, 8, 8], B: [8, 8, 8], C: [8, 8, 8] })).toBe("C")
        expect(chooseInstructionSet({ A: [7, 7, 7], B: [4, 4, 4], C: [9, 9, 9] })).toBe("C")
    })

    it("adopts B when it beats C by 2 and A does not beat B by 2", () => {
        expect(chooseInstructionSet({ A: [9, 9, 9], B: [8, 8, 8], C: [5, 5, 5] })).toBe("B")
    })

    it("adopts A when it beats the current keep by 2", () => {
        expect(chooseInstructionSet({ A: [10, 10, 10], B: [8, 8, 8], C: [5, 5, 5] })).toBe("A")
        expect(chooseInstructionSet({ A: [9, 9, 9], B: [7, 7, 7], C: [7, 7, 7] })).toBe("A")
    })

    it("does not adopt a larger set from a single replicate", () => {
        expect(chooseInstructionSet({ A: [10], B: [10, 10], C: [5, 5, 5] })).toBe("B")
        expect(chooseInstructionSet({ A: [10], B: [10], C: [5] })).toBe("C")
    })
})

describe("decideKeep", () => {
    it("keeps the smaller set when the judge and the probes disagree", () => {
        let auto = { A: [10, 10, 10], B: [8, 8, 8], C: [5, 5, 5] }
        let judge = { A: [6, 6, 6], B: [6, 6, 6], C: [6, 6, 6] }
        expect(decideKeep(auto, judge)).toBe("C")
    })
})
