import { readFileSync } from "node:fs"
import { readFile, writeFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import { join } from "node:path"
import picomatch from "picomatch"
import { glob } from "tinyglobby"
import ts from "typescript"
import { normalizeFilePath } from "../../../misc/path"
import type { LintConfig } from "./config"

export interface PreferLetError {
    type: "prefer_let"
    file: string
    line: number
    column: number
    text: string
}

interface Replacement {
    start: number
    end: number
    text: string
}

let IGNORE = ["**/node_modules/**", "**/dist/**", "**/__fixtures__/**", "**/playground/**"]

export function findPreferLetIssues(source: string, fileName = "file.ts"): Array<PreferLetError> {
    let file = ts.createSourceFile(fileName, source, ts.ScriptTarget.ESNext, true, ts.ScriptKind.TS)
    let errors: Array<PreferLetError> = []

    let visit = (node: ts.Node): void => {
        if (ts.isVariableDeclarationList(node) && isDisallowedConst(node)) {
            let keyword = constKeyword(node, file)
            if (keyword) {
                let { line, character } = file.getLineAndCharacterOfPosition(keyword.getStart(file))
                errors.push({
                    type: "prefer_let",
                    file: fileName,
                    line: line + 1,
                    column: character + 1,
                    text: node.declarations.map((item) => item.name.getText(file)).join(", "),
                })
            }
        }
        ts.forEachChild(node, visit)
    }

    visit(file)
    return errors
}

export function rewritePreferLet(source: string, fileName = "file.ts"): string {
    let file = ts.createSourceFile(fileName, source, ts.ScriptTarget.ESNext, true, ts.ScriptKind.TS)
    let replacements: Array<Replacement> = []

    let visit = (node: ts.Node): void => {
        if (ts.isVariableDeclarationList(node) && isDisallowedConst(node)) {
            let keyword = constKeyword(node, file)
            if (keyword) {
                replacements.push({
                    start: keyword.getStart(file),
                    end: keyword.getEnd(),
                    text: "let",
                })
            }
        }
        ts.forEachChild(node, visit)
    }

    visit(file)
    replacements.sort((left, right) => right.start - left.start)
    let result = source
    for (let item of replacements) {
        result = result.slice(0, item.start) + item.text + result.slice(item.end)
    }
    return result
}

export function preferLetRegressions(
    errors: Array<PreferLetError>,
    baseline: Record<string, number>,
): Array<PreferLetError> {
    let grouped = new Map<string, Array<PreferLetError>>()
    for (let error of errors) {
        let list = grouped.get(error.file) ?? []
        list.push(error)
        grouped.set(error.file, list)
    }
    let regressions: Array<PreferLetError> = []
    for (let [file, list] of grouped) {
        let allowed = baseline[file] ?? 0
        if (list.length > allowed) regressions.push(...list.slice(allowed))
    }
    return regressions
}

export function loadPreferLetBaseline(): Record<string, number> {
    let path = fileURLToPath(new URL("./prefer-let-baseline.json", import.meta.url))
    return JSON.parse(readFileSync(path, "utf8")) as Record<string, number>
}

export async function validatePreferLet(params: {
    workspaceRoot: string | URL
    config?: LintConfig
}): Promise<Array<PreferLetError>> {
    let workspaceRoot = normalizeFilePath(params.workspaceRoot)
    let files = await glob("**/*.{ts,tsx}", {
        cwd: workspaceRoot,
        ignore: IGNORE,
    })
    let exclude = params.config?.preferLet?.exclude ?? []
    let isExcluded = exclude.length > 0 ? picomatch(exclude) : null
    if (params.config?.preferLet?.enabled === false) return []

    let errors: Array<PreferLetError> = []
    for (let file of files) {
        if (isExcluded?.(file)) continue
        let source = await readFile(join(workspaceRoot, file), "utf8")
        errors.push(...findPreferLetIssues(source, file))
    }
    return errors
}

export async function rewritePreferLetInWorkspace(workspaceRoot: string): Promise<number> {
    let root = normalizeFilePath(workspaceRoot)
    let files = await glob("**/*.{ts,tsx}", {
        cwd: root,
        ignore: IGNORE,
    })
    let changed = 0
    for (let file of files) {
        let full = join(root, file)
        let source = await readFile(full, "utf8")
        let next = rewritePreferLet(source, file)
        if (next !== source) {
            await writeFile(full, next)
            changed += 1
        }
    }
    return changed
}

function isDisallowedConst(list: ts.VariableDeclarationList): boolean {
    if ((list.flags & ts.NodeFlags.Const) === 0) return false
    if (isDeclared(list)) return false
    if (isArrowBinding(list)) return false
    return !isModuleLevel(list)
}

function isArrowBinding(list: ts.VariableDeclarationList): boolean {
    return list.declarations.every((item) => item.initializer != null && ts.isArrowFunction(item.initializer))
}

function isModuleLevel(list: ts.VariableDeclarationList): boolean {
    let parent = list.parent
    if (!ts.isVariableStatement(parent)) return false
    let scope = parent.parent
    return ts.isSourceFile(scope) || ts.isModuleBlock(scope)
}

function isDeclared(list: ts.VariableDeclarationList): boolean {
    let parent = list.parent
    if (!ts.isVariableStatement(parent)) return false
    return ts.getModifiers(parent)?.some((item) => item.kind === ts.SyntaxKind.DeclareKeyword) === true
}

function constKeyword(list: ts.VariableDeclarationList, file: ts.SourceFile): ts.Node | undefined {
    for (let token of list.getChildren(file)) {
        if (token.kind === ts.SyntaxKind.ConstKeyword) return token
    }
    return undefined
}
