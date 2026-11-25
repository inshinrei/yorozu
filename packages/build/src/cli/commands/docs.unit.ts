import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import * as td from "typedoc"
import { YorozuTypedocReader } from "./docs"

function mockTypedocOptions(): { options: td.Options; values: Map<string, unknown> } {
    let values = new Map<string, unknown>()
    let options = {
        setValue(key: string, val: unknown) {
            values.set(key, val)
        },
        getValue(key: string) {
            return values.get(key)
        },
        getRawValues() {
            return Object.fromEntries(values)
        },
    }
    return { options: options as unknown as td.Options, values }
}

describe("YorozuTypedocReader preparePackageJson", () => {
    let dirs: Array<string> = []

    afterEach(async () => {
        await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })))
        dirs = []
    })

    it("passes the replaced packageJson object to processPackageJson", async () => {
        let workspaceRoot = await mkdtemp(join(tmpdir(), "yorozu-docs-"))
        dirs.push(workspaceRoot)
        let packageRoot = join(workspaceRoot, "packages", "pkg")
        await mkdir(packageRoot, { recursive: true })
        await writeFile(
            join(workspaceRoot, "package.json"),
            JSON.stringify({ name: "root", type: "module", workspaces: ["packages/*"] }),
        )
        await writeFile(join(workspaceRoot, "build.config.js"), "export default {}\n")
        await writeFile(
            join(packageRoot, "package.json"),
            JSON.stringify({
                name: "@tmp/pkg",
                version: "1.0.0",
                type: "module",
                exports: { ".": "./src/original.ts" },
            }),
        )
        await writeFile(
            join(packageRoot, "build.config.js"),
            `export default {
    preparePackageJson(ctx) {
        ctx.packageJson = {
            ...ctx.packageJson,
            exports: { "./replaced": "./src/replaced.ts" },
        }
    },
}
`,
        )

        let reader = new YorozuTypedocReader(workspaceRoot)
        let { options, values } = mockTypedocOptions()
        let logger = new td.Logger()

        await reader.read(options, logger, workspaceRoot, () => {})
        values.delete("entryPoints")
        await reader.read(options, logger, packageRoot, () => {})

        expect(values.get("entryPoints")).toEqual(["./src/replaced.ts"])
    })
})
