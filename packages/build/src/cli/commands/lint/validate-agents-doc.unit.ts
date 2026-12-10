import { describe, expect, it } from "vitest"
import { findAgentsDocIssues } from "./validate-agents-doc"

describe("findAgentsDocIssues", () => {
    it("flags signature dumps and usage examples", () => {
        let errors = findAgentsDocIssues(
            "packages/log/AGENTS.md",
            ["# @yorozu/log", "", "## Exports", "", "## Examples", ""].join("\n"),
        )
        expect(errors.map((item) => item.message).join("\n")).toContain("## Exports")
        expect(errors.map((item) => item.message).join("\n")).toContain("## Examples")
    })

    it("rejects a package agent doc even when the note is short", () => {
        let errors = findAgentsDocIssues(
            "packages/log/AGENTS.md",
            "# @yorozu/log\n\nLeveled logger. No I/O until a handler is configured.\n",
        )
        expect(errors.map((item) => item.message).join("\n")).toContain("instruction ablation")
    })

    it("allows the root note without export dumps", () => {
        expect(findAgentsDocIssues("AGENTS.md", "# Agent instructions\n\nRead the TypeScript.\n")).toEqual([])
    })

    it("rejects skill prose and the e2e gap list", () => {
        expect(findAgentsDocIssues(".cursor/skills/verify-outbox/SKILL.md", "prose").length).toBe(1)
        expect(findAgentsDocIssues("docs/e2e-gaps.md", "prose").length).toBe(1)
    })
})
