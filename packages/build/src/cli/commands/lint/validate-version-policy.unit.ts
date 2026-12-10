import { mkdtemp, mkdir, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { execFile } from "node:child_process"
import { promisify } from "node:util"
import { describe, expect, it } from "vitest"
import { collectCommitVersions, findLockstepErrors, findVersionPolicyErrors } from "./validate-version-policy"

let execFileAsync = promisify(execFile)

describe("findVersionPolicyErrors", () => {
    it("requires a patch bump for feat and refuses a minor bump", () => {
        expect(
            findVersionPolicyErrors([
                {
                    subject: "feat(utils): add clamp",
                    rootBefore: "1.1.69",
                    rootAfter: "1.1.70",
                    managedAfter: ["1.1.70", "1.1.70"],
                    standaloneChanged: false,
                },
            ]),
        ).toEqual([])

        expect(
            findVersionPolicyErrors([
                {
                    subject: "feat(utils): add clamp",
                    rootBefore: "1.1.69",
                    rootAfter: "1.2.0",
                    managedAfter: ["1.2.0"],
                    standaloneChanged: false,
                },
            ])[0]?.message,
        ).toContain("patch")
    })

    it("rejects a lockstep commit that also bumps a standalone package", () => {
        let errors = findVersionPolicyErrors([
            {
                subject: "fix(log): report the cause",
                rootBefore: "1.1.69",
                rootAfter: "1.1.70",
                managedAfter: ["1.1.70"],
                standaloneChanged: true,
            },
        ])
        expect(errors.map((item) => item.message).join("\n")).toContain("standalone")
    })

    it("rejects a version change on test, chore, and refactor", () => {
        for (let type of ["test", "chore", "refactor", "docs", "ci", "style"]) {
            let errors = findVersionPolicyErrors([
                {
                    subject: `${type}: touch notes`,
                    rootBefore: "1.1.69",
                    rootAfter: "1.1.70",
                    managedAfter: ["1.1.70"],
                    standaloneChanged: false,
                },
            ])
            expect(errors).toHaveLength(1)
        }
    })

    it("allows a chore that assigns the next minor or major lockstep version", () => {
        expect(
            findVersionPolicyErrors([
                {
                    subject: "chore: bump lockstep to 1.2.0",
                    rootBefore: "1.1.70",
                    rootAfter: "1.2.0",
                    managedAfter: ["1.2.0", "1.2.0"],
                    standaloneChanged: false,
                },
            ]),
        ).toEqual([])

        expect(
            findVersionPolicyErrors([
                {
                    subject: "chore: bump lockstep to 2.0.0",
                    rootBefore: "1.2.0",
                    rootAfter: "2.0.0",
                    managedAfter: ["2.0.0"],
                    standaloneChanged: false,
                },
            ]),
        ).toEqual([])
    })

    it("rejects a lockstep assignment that is not the next minor or major", () => {
        let cases = [
            {
                subject: "chore: bump lockstep to 1.3.0",
                rootBefore: "1.1.70",
                rootAfter: "1.3.0",
                managedAfter: ["1.3.0"],
                standaloneChanged: false,
            },
            {
                subject: "chore: bump lockstep to 1.2.0",
                rootBefore: "1.1.70",
                rootAfter: "1.2.0",
                managedAfter: ["1.2.0"],
                standaloneChanged: true,
            },
            {
                subject: "chore: bump lockstep to 1.2.0",
                rootBefore: "1.1.70",
                rootAfter: "1.3.0",
                managedAfter: ["1.3.0"],
                standaloneChanged: false,
            },
            {
                subject: "chore: bump lockstep to 1.1.71",
                rootBefore: "1.1.70",
                rootAfter: "1.1.71",
                managedAfter: ["1.1.71"],
                standaloneChanged: false,
            },
            {
                subject: "chore: bump lockstep to 1.2.0",
                rootBefore: "1.1.70",
                rootAfter: "1.2.0",
                managedAfter: ["1.1.70"],
                standaloneChanged: false,
            },
        ]
        for (let commit of cases) {
            let errors = findVersionPolicyErrors([commit])
            expect(errors.length).toBeGreaterThan(0)
            expect(errors.every((item) => item.type === "version_policy")).toBe(true)
        }
    })
})

describe("findLockstepErrors", () => {
    it("requires every managed package to match root and ignores standalone", () => {
        expect(
            findLockstepErrors([
                { name: "yorozu", version: "1.1.69", role: "root" },
                { name: "@yorozu/utils", version: "1.1.69", role: "managed" },
                { name: "@yorozu/fetch", version: "0.4.0", role: "standalone" },
            ]),
        ).toEqual([])
        expect(
            findLockstepErrors([
                { name: "yorozu", version: "1.1.69", role: "root" },
                { name: "@yorozu/utils", version: "1.1.68", role: "managed" },
            ]),
        ).toHaveLength(1)
    })
})

describe("collectCommitVersions", () => {
    it("reads a patch bump out of a temporary git history", async () => {
        let dir = await mkdtemp(join(tmpdir(), "yorozu-version-policy-"))
        let writeJson = async (rel: string, version: string): Promise<void> => {
            let full = join(dir, rel)
            await mkdir(join(full, ".."), { recursive: true })
            await writeFile(
                full,
                `${JSON.stringify({ name: rel, version, yorozu: rel.includes("_standalone") ? { standalone: true } : {} }, null, 4)}\n`,
            )
        }
        await execFileAsync("git", ["init"], { cwd: dir })
        await execFileAsync("git", ["config", "user.email", "policy@example.com"], { cwd: dir })
        await execFileAsync("git", ["config", "user.name", "policy"], { cwd: dir })
        await writeJson("package.json", "1.1.69")
        await writeJson("packages/utils/package.json", "1.1.69")
        await writeJson("packages/_standalone/fetch/package.json", "0.4.0")
        await execFileAsync("git", ["add", "."], { cwd: dir })
        await execFileAsync("git", ["commit", "-m", "chore: base"], { cwd: dir })
        await writeJson("package.json", "1.1.70")
        await writeJson("packages/utils/package.json", "1.1.70")
        await execFileAsync("git", ["add", "."], { cwd: dir })
        await execFileAsync("git", ["commit", "-m", "feat(utils): add clamp"], { cwd: dir })

        let base = (await execFileAsync("git", ["rev-parse", "HEAD~1"], { cwd: dir })).stdout.trim()
        let snapshots = await collectCommitVersions({
            cwd: dir,
            since: base,
            packages: [
                { rel: "package.json", role: "root" },
                { rel: "packages/utils/package.json", role: "managed" },
                { rel: "packages/_standalone/fetch/package.json", role: "standalone" },
            ],
        })
        expect(snapshots).toHaveLength(1)
        expect(findVersionPolicyErrors(snapshots)).toEqual([])
    })
})
