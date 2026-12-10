import { execFile } from "node:child_process"
import { promisify } from "node:util"
import { inc, parse } from "semver"
import type { WorkspacePackage } from "../../../package-json/collect-package-jsons"
import { collectPackageJsons } from "../../../package-json/collect-package-jsons"
import { normalizeFilePath } from "../../../misc/path"
import { parseConventionalCommit } from "../../../git/utils"

let execFileAsync = promisify(execFile)

export let BUMP_TYPES: ReadonlySet<string> = new Set(["feat", "fix", "perf", "revert"])
export let NO_BUMP_TYPES: ReadonlySet<string> = new Set(["docs", "test", "chore", "ci", "style", "refactor"])

let LOCKSTEP_ASSIGN_RE = /^chore: bump lockstep to (\d+\.\d+\.\d+)$/

export interface CommitVersionSnapshot {
    subject: string
    rootBefore: string
    rootAfter: string
    managedAfter: Array<string>
    standaloneChanged: boolean
}

export interface VersionPolicyError {
    type: "version_policy"
    subject: string
    message: string
}

export interface LockstepError {
    type: "lockstep"
    message: string
}

export interface PackageVersion {
    name: string
    version: string
    role: "root" | "managed" | "standalone" | "own"
}

export function findLockstepErrors(packages: Array<PackageVersion>): Array<LockstepError> {
    let root = packages.find((item) => item.role === "root")
    if (root == null) {
        return [{ type: "lockstep", message: "workspace root package.json has no version" }]
    }
    let errors: Array<LockstepError> = []
    for (let item of packages) {
        if (item.role !== "managed") continue
        if (item.version !== root.version) {
            errors.push({
                type: "lockstep",
                message: `${item.name} is ${item.version}, root is ${root.version}`,
            })
        }
    }
    return errors
}

export function findVersionPolicyErrors(commits: Array<CommitVersionSnapshot>): Array<VersionPolicyError> {
    let errors: Array<VersionPolicyError> = []
    for (let commit of commits) {
        let parsed = parseConventionalCommit(commit.subject)
        if (parsed == null) continue
        if (BUMP_TYPES.has(parsed.type)) {
            if (!isPatchBump(commit.rootBefore, commit.rootAfter)) {
                errors.push({
                    type: "version_policy",
                    subject: commit.subject,
                    message: `${parsed.type} must bump the root patch by 1 (${commit.rootBefore} → ${commit.rootAfter})`,
                })
            }
            for (let version of commit.managedAfter) {
                if (version !== commit.rootAfter) {
                    errors.push({
                        type: "version_policy",
                        subject: commit.subject,
                        message: `managed package is ${version}, root is ${commit.rootAfter}`,
                    })
                }
            }
            if (commit.standaloneChanged) {
                errors.push({
                    type: "version_policy",
                    subject: commit.subject,
                    message: "standalone package versions must stay put on a lockstep bump",
                })
            }
            continue
        }
        if (NO_BUMP_TYPES.has(parsed.type)) {
            if (isExplicitLockstepAssignment(commit)) continue
            if (commit.rootBefore !== commit.rootAfter) {
                errors.push({
                    type: "version_policy",
                    subject: commit.subject,
                    message: `${parsed.type} must not change the root version (${commit.rootBefore} → ${commit.rootAfter})`,
                })
            }
            for (let version of commit.managedAfter) {
                if (version !== commit.rootAfter) {
                    errors.push({
                        type: "version_policy",
                        subject: commit.subject,
                        message: `${parsed.type} must not move a managed package to ${version}`,
                    })
                }
            }
        }
    }
    return errors
}

export function packageRole(pkg: WorkspacePackage): PackageVersion["role"] {
    if (pkg.root) return "root"
    if (pkg.json.yorozu?.ownVersioning) return "own"
    if (pkg.json.yorozu?.standalone) return "standalone"
    return "managed"
}

export async function validateLockstep(workspaceRoot: string | URL): Promise<Array<LockstepError>> {
    let packages = await collectPackageJsons(workspaceRoot, true)
    return findLockstepErrors(
        packages.map((pkg) => ({
            name: pkg.json.name ?? pkg.packageJsonPath,
            version: pkg.json.version ?? "",
            role: packageRole(pkg),
        })),
    )
}

export async function validateCommitVersionPolicy(params: {
    workspaceRoot: string | URL
    since: string
}): Promise<Array<VersionPolicyError>> {
    let root = normalizeFilePath(params.workspaceRoot)
    let packages = await collectPackageJsons(root, true)
    let snapshots = await collectCommitVersions({
        cwd: root,
        since: params.since,
        packages: packages.map((pkg) => ({
            rel: relativePackageJson(root, pkg.packageJsonPath),
            role: packageRole(pkg),
        })),
    })
    return findVersionPolicyErrors(snapshots)
}

export async function collectCommitVersions(params: {
    cwd: string
    since: string
    packages: Array<{ rel: string; role: PackageVersion["role"] }>
}): Promise<Array<CommitVersionSnapshot>> {
    let log = await git(params.cwd, ["log", "--reverse", "--format=%H%x1f%s", `${params.since}..HEAD`])
    let snapshots: Array<CommitVersionSnapshot> = []
    for (let line of log.split("\n")) {
        if (line.trim() === "") continue
        let [hash, subject] = line.split("\x1f")
        if (hash == null || subject == null) continue
        let rootBefore = await readVersionAt(params.cwd, `${hash}^`, "package.json")
        let rootAfter = await readVersionAt(params.cwd, hash, "package.json")
        let managedAfter: Array<string> = []
        let standaloneChanged = false
        for (let pkg of params.packages) {
            if (pkg.role === "root") continue
            let after = await readVersionAt(params.cwd, hash, pkg.rel)
            if (pkg.role === "managed" && after != null) managedAfter.push(after)
            if (pkg.role === "standalone") {
                let before = await readVersionAt(params.cwd, `${hash}^`, pkg.rel)
                if (before != null && after != null && before !== after) standaloneChanged = true
            }
        }
        if (rootBefore == null || rootAfter == null) continue
        snapshots.push({
            subject,
            rootBefore,
            rootAfter,
            managedAfter,
            standaloneChanged,
        })
    }
    return snapshots
}

function isExplicitLockstepAssignment(commit: CommitVersionSnapshot): boolean {
    let match = LOCKSTEP_ASSIGN_RE.exec(commit.subject)
    if (match == null) return false
    if (match[1] !== commit.rootAfter) return false
    if (commit.standaloneChanged) return false
    for (let version of commit.managedAfter) {
        if (version !== commit.rootAfter) return false
    }
    return commit.rootAfter === inc(commit.rootBefore, "minor") || commit.rootAfter === inc(commit.rootBefore, "major")
}

function isPatchBump(before: string, after: string): boolean {
    let prev = parse(before)
    let next = parse(after)
    if (prev == null || next == null) return false
    return (
        next.major === prev.major &&
        next.minor === prev.minor &&
        next.patch === prev.patch + 1 &&
        next.prerelease.length === 0 &&
        next.build.length === 0
    )
}

function relativePackageJson(root: string, packageJsonPath: string): string {
    let prefix = root.endsWith("/") ? root : `${root}/`
    return packageJsonPath.startsWith(prefix) ? packageJsonPath.slice(prefix.length) : packageJsonPath
}

async function readVersionAt(cwd: string, rev: string, rel: string): Promise<string | null> {
    let text: string
    try {
        text = await git(cwd, ["show", `${rev}:${rel}`])
    } catch {
        return null
    }
    let json = JSON.parse(text) as { version?: string }
    return json.version ?? null
}

async function git(cwd: string, args: Array<string>): Promise<string> {
    let result = await execFileAsync("git", args, {
        cwd,
        encoding: "utf8",
        maxBuffer: 16 * 1024 * 1024,
    })
    return result.stdout
}
