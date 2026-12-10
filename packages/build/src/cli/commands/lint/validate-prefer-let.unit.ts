import { describe, expect, it } from "vitest"
import {
    findPreferLetIssues,
    loadPreferLetBaseline,
    preferLetRegressions,
    rewritePreferLet,
    validatePreferLet,
} from "./validate-prefer-let"

describe("findPreferLetIssues", () => {
    it("flags a block-scoped const that is not an arrow", () => {
        let errors = findPreferLetIssues(
            ["export function run(): number {", "    const value = 1", "    return value", "}", ""].join("\n"),
        )
        expect(errors).toEqual([
            {
                type: "prefer_let",
                file: "file.ts",
                line: 2,
                column: 5,
                text: "value",
            },
        ])
    })

    it("allows module-level const, exported const, and arrow functions", () => {
        let source = [
            "export const ANSWER = 42",
            "const identity = (value: number): number => value",
            "export function run(): number {",
            "    const double = (value: number): number => value * 2",
            "    return double(identity(ANSWER))",
            "}",
            "",
        ].join("\n")
        expect(findPreferLetIssues(source)).toEqual([])
    })

    it("flags for-of const", () => {
        let errors = findPreferLetIssues(
            [
                "export function run(items: Array<number>): number {",
                "    let total = 0",
                "    for (const item of items) total += item",
                "    return total",
                "}",
                "",
            ].join("\n"),
        )
        expect(errors.map((item) => item.text)).toEqual(["item"])
    })

    it("reports only bindings past the per-file baseline", () => {
        let errors = findPreferLetIssues(
            [
                "export function run(): number {",
                "    const left = 1",
                "    const right = 2",
                "    return left + right",
                "}",
                "",
            ].join("\n"),
        )
        expect(preferLetRegressions(errors, { "file.ts": 1 })).toHaveLength(1)
        expect(preferLetRegressions(errors, {})).toHaveLength(2)
    })

    it("does not grow block-scoped const past the committed baseline", async () => {
        let errors = await validatePreferLet({ workspaceRoot: process.cwd() })
        expect(preferLetRegressions(errors, loadPreferLetBaseline())).toEqual([])
    })

    it("rewrites only the disallowed keyword", () => {
        let source = [
            "const TOP = 1",
            "export function run(): number {",
            "    const value = TOP",
            "    return value",
            "}",
            "",
        ].join("\n")
        expect(rewritePreferLet(source)).toBe(
            [
                "const TOP = 1",
                "export function run(): number {",
                "    let value = TOP",
                "    return value",
                "}",
                "",
            ].join("\n"),
        )
    })
})
