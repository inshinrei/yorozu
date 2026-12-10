import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { glob } from "tinyglobby"
import { normalizeFilePath } from "../../../misc/path"

export interface AgentsDocError {
    type: "agents_doc"
    file: string
    message: string
}

let FORBIDDEN_HEADINGS = ["## Exports", "## Examples"]

function normalized(file: string): string {
    return file.replaceAll("\\", "/")
}

export function findAgentsDocIssues(file: string, text: string): Array<AgentsDocError> {
    let errors: Array<AgentsDocError> = []
    let path = normalized(file)
    if (path.startsWith("packages/") && path.endsWith("/AGENTS.md")) {
        errors.push({
            type: "agents_doc",
            file,
            message: "Package AGENTS.md lost the instruction ablation. Delete it.",
        })
    }
    if (path === "docs/e2e-gaps.md" || path.endsWith("/SKILL.md")) {
        errors.push({
            type: "agents_doc",
            file,
            message: "This agent prose lost the instruction ablation. Delete it.",
        })
    }
    for (let heading of FORBIDDEN_HEADINGS) {
        if (text.split("\n").some((line) => line.trim() === heading)) {
            errors.push({
                type: "agents_doc",
                file,
                message: `${heading} restates the TypeScript surface. Delete it. The .d.ts and unit tests are the contract.`,
            })
        }
    }
    return errors
}

export async function validateAgentsDocs(workspaceRoot: string | URL): Promise<Array<AgentsDocError>> {
    let root = normalizeFilePath(workspaceRoot)
    let files = await glob(["AGENTS.md", "packages/**/AGENTS.md", "docs/e2e-gaps.md", ".cursor/skills/**/SKILL.md"], {
        cwd: root,
        ignore: ["**/node_modules/**", "**/dist/**"],
    })
    let errors: Array<AgentsDocError> = []
    for (let file of files) {
        let text = await readFile(join(root, file), "utf8")
        errors.push(...findAgentsDocIssues(file, text))
    }
    return errors
}
