# @yorozu/build

Workspace build, publish, and JSR helpers. Bin `yorozu-build` points at the CLI.

Import the root entry unless a section names another export path. Signatures are the published TypeScript surface. A `=` default on a parameter is the default. Defaults applied in the function body are under Defaults.

## Exports

## `.`

```text
interface BuildHookContext {
    outDir: string
    packageDir: string
    packageName: string
    /**
     * package.json of the package being built.
     * should not be modified unless the hook docs allow it
     */
    packageJson: PackageJson
    jsr: boolean
    typedoc: boolean
}

async function buildPackage(params: {
    /** path to the workspace root */
    workspaceRoot: string
    /**
     * list of workspace packages **including root**
     */
    workspace?: Array<WorkspacePackage>
    /** name of the package to build */
    packageName: string
    /** path to the `build.config.js` file */
    configPath?: string
    /** "fixed" version to use when building the package */
    fixedVersion?: string
}): Promise<void>

async function buildWorkspace(params: {
    workspaceRoot: string
    fixedVersion?: string
}): Promise<void>

async function bumpVersion(params: {
    workspace: Array<WorkspacePackage>
    all?: boolean
    type?: ReleaseType
    cwd?: string | URL
    since: string
    params?: VersioningOptions
    dryRun?: boolean
    withRoot?: boolean
}): Promise<BumpVersionResult>

interface BumpVersionPackage {
    package: WorkspacePackage
    prevVersion: string
}

interface BumpVersionResult {
    previousVersion: string
    nextVersion: string
    nextVersions: Record<string, string>
    changedPackages: Array<BumpVersionPackage>
    releaseType: ReleaseType
    hasBreakingChanges: boolean
    hasFeatures: boolean
}

interface ChangelogGeneratorParams {
    onCommitParseFailed?: (commit: CommitInfo) => void
    onCommitsFetched?: (commits: Array<CommitInfo>) => Promise<void>
    commitFilter?: (commit: CommitInfo, parsed: ConventionalCommit) => boolean
    commitFilterWithFiles?: (commit: CommitInfo, parsed: ConventionalCommit, files: Array<string>) => boolean
    commitFormatter?: (commit: CommitInfo, parsed: ConventionalCommit, files: Array<string>) => string
    packageCommitsFormatter?: (packageName: string, commits: Record<string, string>) => string
}

async function collectPackageJsons(
    workspaceRoot: string | URL,
    includeRoot = false,
): Promise<Array<WorkspacePackage>>

function collectVersions(packages: Array<WorkspacePackage>): Map<string, string>

interface CommitInfo {
    hash: string
    author: {
        name: string
        email: string
        date: Date
    }
    committer: {
        name: string
        email: string
        date: Date
    }
    message: string
    description: string
}

interface ConventionalCommit {
    type: string
    scope?: string
    breaking: boolean
    subject: string
}

async function createGithubRelease(params: {
    token: string
    repo: string
    tag: string
    name: string
    body: string
    draft?: boolean
    prerelease?: boolean
    artifacts?: Array<{
        name: string
        type: string
        body: Uint8Array<ArrayBuffer>
    }>
    apiUrl?: string
}): Promise<number>

function determineBumpType(params: { oldVersion: string; commits: Array<CommitInfo> }): ReleaseType

function determinePublishOrder(dependencies: Record<string, Array<string>>): Array<string>

async function directoryExists(path: string): Promise<boolean>

function error(err: Error): void

function exec(
    cmd: Array<string>,
    options?: SpawnOptions & {
        throwOnError?: boolean
        quiet?: boolean
    },
): Promise<ExecResult>

class ExecError extends Error {
    constructor(
            readonly cmd: Array<string>,
            readonly result: ExecResult,
        )
}

interface ExecResult {
    stdout: string
    stderr: string
    exitCode: number
}

interface ExternalDepsError {
    type: "external"
    package: string
    dependency: string
    version: string
    at: string
    otherPackage: string
    otherVersion: string
}

async function fileExists(path: string): Promise<boolean>

function filterPackageJsonsForPublish(
    packages: Array<WorkspacePackage>,
    registry: "jsr" | "npm",
): Array<WorkspacePackage>

async function findChangedFiles(params: {
    since: string
    until?: string
    cwd?: string | URL
}): Promise<Array<string>>

function findPackageByName(packages: Array<WorkspacePackage>, name: string): WorkspacePackage

async function findPackageJson(from: string | URL): Promise<string | null>

async function findProjectChangedFiles(params: {
    params?: VersioningOptions
    workspace?: Array<WorkspacePackage>
    root?: string | URL
    since: string
    until?: string
}): Promise<Array<ProjectChangedFile>>

async function findProjectChangedPackages(params: {
    params?: VersioningOptions
    workspace?: Array<WorkspacePackage>
    root?: string | URL
    since: string
    until?: string
}): Promise<Array<WorkspacePackage>>

function findRootPackage(packages: Array<WorkspacePackage>): WorkspacePackage

async function generateChangelog(params: {
    workspace: Array<WorkspacePackage>
    cwd?: string | URL
    since: string
    params?: VersioningOptions
}): Promise<string>

async function generateDepsGraph(params: {
    workspaceRoot: string | URL
    includeRoot?: boolean
    includeExternal?: boolean
}): Promise<string>

async function generateDocs(params: { workspaceRoot: string }): Promise<void>

async function getCommitsBetween(params: {
    since?: string
    files?: Array<string>
    until?: string
    cwd?: string | URL
}): Promise<Array<CommitInfo>>

async function getCurrentBranch(cwd?: string | URL): Promise<string>

async function getCurrentCommit(cwd?: string | URL): Promise<string>

async function getFirstCommit(cwd?: string | URL): Promise<string>

function getGithubActionsInput(name: string): string | undefined

async function getLatestTag(cwd?: string | URL): Promise<string | null>

async function getTsconfigFiles(cwd: string): Promise<Array<string>>

async function getTsconfigFor(cwd: string): Promise<unknown>

function getWorkspaceRoot(cwd = process.cwd()): string

async function gitTagExists(tag: string, cwd?: string | URL): Promise<boolean>

function info(message: string): void

interface InternalDepsError {
    type: "internal"
    package: string
    dependency: string
    subtype: "not_workspace_proto" | "not_workspace_dep"
}

function isRunningInGithubActions(): boolean

interface JsrConfig {
    outputDir?: string
    copyRootFiles?: Array<string>
    copyPackageFiles?: Array<string>
    sourceDir?: string
    exclude?: Array<string>
    includePackage?: (pkg: WorkspacePackage) => boolean
    dryRun?: boolean
    finalizeDenoJson?: (ctx: BuildHookContext, jsr: Record<string, unknown>) => void
    finalize?: (ctx: BuildHookContext) => MaybePromise<void>
    transformAst?: (ast: SourceFile) => boolean
    transformCode?: (path: string, code: string) => string
    enableDenoDirectives?: boolean
}

interface LintConfig {
    includeRoot?: boolean
    externalDependencies?: {
        enabled?: boolean
        skipPeerDependencies?: boolean
        shouldSkip?: (ctx: {
            package: WorkspacePackage
            dependency: string
            version: string
            field: "dependencies" | "devDependencies" | "peerDependencies" | "optionalDependencies"
        }) => boolean
    }
    preferProtected?: {
        enabled?: boolean
        exclude?: Array<string>
    }
}

async function loadBuildConfig<T>(packageRoot: string): Promise<T | undefined>

function normalizeFilePath(filePath: string | URL): string

const NPM_PACKAGE_NAME_REGEX = /^(@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/

async function npmCheckVersion(params: {
    registry?: string
    package: string
    version: string
}): Promise<boolean>

interface PackageJson {
    name?: string
    type?: "module" | "commonjs"
    version?: string
    private?: boolean
    description?: string
    packageManager?: string
    license?: string
    homepage?: string
    repository?: string | { type: string; url: string }
    keywords?: Array<string>
    catalogs?: Record<string, Record<string, string>>
    workspaces?: Array<string>
    scripts?: Record<string, string>
    dependencies?: Record<string, string>
    devDependencies?: Record<string, string>
    peerDependencies?: Record<string, string>
    optionalDependencies?: Record<string, string>
    bundledDependencies?: Array<string>
    engines?: Record<string, string>
    pnpm?: { overrides: Record<string, string> }
    yorozu?: {
        jsr?: "skip" | "only"
        npm?: "skip" | "only"
        keepScripts?: Array<string>
        distOnlyFields?: Record<string, unknown>
        ownVersioning?: boolean
        private?: boolean
        standalone?: boolean
    }

    [key: string]: any
}

const PackageJsonSchema: ZodObject<zod.core.$ZodLooseShape, zod.core.$strip>

function parseConventionalCommit(msg: string): ConventionalCommit | null

function parsePackageJson(packageJson: string, format: "json" | "yaml" = "json"): PackageJson

async function parsePackageJsonFile(packageJsonPath: string | URL): Promise<PackageJson>

async function parsePackageJsonFromDir(dir: string | URL): Promise<{ path: string; json: PackageJson }>

async function parseWorkspaceRootPackageJson(
    workspaceRoot: string | URL,
): Promise<{ path: string; json: PackageJson }>

interface PreferProtectedError {
    type: "prefer_protected"
    file: string
    line: number
    column: number
    kind: "private_keyword" | "private_identifier"
    name: string
}

function processPackageJson(params: ProcessPackageJsonParams): ProcessPackageJsonReturn

interface ProjectChangedFile {
    package: WorkspacePackage
    file: string
    root: string
}

async function publishPackages(params: {
    workspaceRoot?: string
    workspace?: Array<WorkspacePackage>
    packages: Array<string>
    unpublishExisting?: boolean
    registryUrl?: string
    token?: string
    distDir?: string
    dryRun?: boolean
    publishArgs?: Array<string>
    withTarballs?: boolean
    withBuild?: boolean
    skipVersionCheck?: boolean
    fixedVersion?: string
    noProvenance?: boolean
}): Promise<PublishPackagesResult>

function removeCommonjsExports(exports: Record<string, unknown>)

type RootConfig = RootConfigObject | (() => RootConfigObject)

interface RootConfigObject {
    viteConfig?: string
    jsr?: JsrConfig
    versioning?: VersioningOptions
    typedoc?: AnyToNever<
        Omit<Partial<TypeDocOptions>, "entryPoints" | "entryPointStrategy" | "extends"> & {
            includePackages?: Array<string>
            excludePackages?: Array<string>
        }
    >
    lint?: LintConfig
}

async function runContinuousRelease(params: {
    workspaceRoot?: string
    workspace?: Array<WorkspacePackage>
    distDir?: string
    extraArgs?: Array<string>
    onlyChanged?: boolean
    onlyChangedSince?: string
}): Promise<void>

function sortWorkspaceByPublishOrder(packages: Array<WorkspacePackage>): Array<WorkspacePackage>

function stripTrailingSlash(filePath: string): string

async function tryCopy(src: string, dest: string, options?: CopyOptions): Promise<void>

async function validatePreferProtected(params: {
    workspaceRoot: string | URL
    config?: LintConfig
}): Promise<Array<PreferProtectedError>>

async function validateWorkspaceDeps(params: {
    workspaceRoot: string | URL
    packages?: Array<WorkspacePackage>
    config?: LintConfig
}): Promise<Array<WorkspaceDepsError>>

interface VersioningOptions {
    taggingSchema?: "semver" | "date"
    include?: Array<string> | null
    exclude?: Array<string> | null
    bumpWithDependants?: boolean | "only-minor"
    shouldInclude?: (file: ProjectChangedFile) => MaybePromise<boolean>
    changelog?: ChangelogGeneratorParams
    beforeReleaseCommit?: (workspace: Array<WorkspacePackage>) => MaybePromise<void>
}

function warn(message: string): void

type WorkspaceDepsError = ExternalDepsError | InternalDepsError

interface WorkspacePackage {
    path: string
    packageJsonPath: string
    root: boolean
    json: PackageJson
}

function writeGithubActionsOutput(name: string, value: string): void

```

## `./vite`

```text
type CustomBuildConfig = CustomBuildConfigObject | (() => CustomBuildConfigObject)

interface CustomBuildConfigObject {
    /** jsr-specific configuration */
    jsr?: JsrConfig

    /** any additional vite plugins to be added before the yorozu-build plugin */
    pluginsPre?: Array<Plugin>
    /** any additional vite plugins to be added after the yorozu-build plugin */
    pluginsPost?: Array<Plugin>

    /** vite config to be merged into the base config */
    viteConfig?: UserConfig

    /**
     * a predicate to determine if the entrypoint should be copied to the target directory as-is, without being processed by vite
     *
     * - `name` is the name of the entrypoint (e.g. `./foo.json`)
     * - `target` is the target path (e.g. `./src/foo.json`)
     *
     * the default implementation skips any non-javascript entrypoints, which is particularly useful for json and wasm files
     *
     * @default (name, target) => !!target.match(/(?<!\.d)\.([mc]?[jt]sx?)$/i)
     */
    shouldCopyEntrypoint?: (name: string, target: string) => boolean

    /**
     * hook to run *before* anything is done to the package.json file
     * you **can** modify the .packageJson property of the context
     *
     * this hook is called before vite build has started,
     * and as such `.outDir` is not available yet
     */
    preparePackageJson?: (ctx: BuildHookContext) => void

    /**
     * hook to run *after* the package.json file is finalized,
     * right before it is written to disk
     * you **can** modify the .packageJson property of the context
     */
    finalizePackageJson?: (ctx: BuildHookContext) => MaybePromise<void>

    /**
     * hook to run *after* the build is done,
     * time to do any final modifications to the package contents
     */
    finalize?: (ctx: BuildHookContext) => MaybePromise<void>

    /** package-specific configuration for typedoc */
    typedoc?:
        | AnyToNever<Partial<TypeDocOptions>>
        | ((current: AnyToNever<Partial<TypeDocOptions>>) => AnyToNever<Partial<TypeDocOptions>>)
}

async function yorozuBuild(params: {
    root: URL | string

    /**
     * package root, will be passed to vite's `root` option
     *
     * @default `process.cwd()`
     */
    packageRoot?: string

    /**
     * files to copy from the workspace root directory to the build directory
     *
     * @default ['LICENSE']
     */
    copyRootFiles?: Array<string>

    /**
     * files to copy from the package root directory to the build directory
     *
     * @default ['README.md']
     */
    copyPackageFiles?: Array<string>

    /**
     * the modifiable part of the chunk file name
     * there will be a prefix of `chunks/[format]/` and a suffix of `.js`
     * @default `[hash]`
     */
    chunkFileName?: string

    /**
     * workspace dependencies that are bundled with the library,
     * and as such shouldn't present in the final package.json
     */
    bundledWorkspaceDeps?: MaybeArray<string | RegExp>

    rootFieldsToCopy?: Array<string>

    /** when true, will automatically add `sideEffects: false` to generated package.json-s */
    autoSideEffectsFalse?: boolean

    /**
     * hook to run *before* anything is done to the package.json file
     * you **can** modify the .packageJson property of the context
     *
     * this hook is called before vite build has started,
     * and as such `.outDir` is not available yet
     * (note: this hook is run *before* package-level hooks)
     */
    preparePackageJson?: (ctx: BuildHookContext) => void

    /**
     * hook to run *after* the package.json file is finalized,
     * right before it is written to disk
     * you **can** modify the .packageJson property of the context
     * (note: this hook is run *before* package-level hooks)
     */
    finalizePackageJson?: (ctx: BuildHookContext) => MaybePromise<void>

    /**
     * hook to run *after* the build is done,
     * time to do any final modifications to the package contents
     * (note: this hook is run *before* package-level hooks)
     */
    finalize?: (ctx: BuildHookContext) => MaybePromise<void>

    /**
     * when using with `vite-plugin-dts`, use this flag instead of
     * their `insertTypesEntry` option to insert the types entry,
     * as their implementation doesn't always yield the correct result
     *
     * @default false
     */
    insertTypesEntry?: boolean

    /**
     * when using with `vite-plugin-dts`, this value should match `entryRoot`
     * value passed to the `vite-plugin-dts` plugin
     */
    typesEntryRoot?: string
}): Promise<PluginOption[]>

```

## `./jsr`

```text
interface DenoJson {
    name: string
    version: string
    exports?: Record<string, string>
    imports?: Record<string, string>
    exclude?: Array<string>
    publish?: {
        exclude?: Array<string>
    }
}

async function downloadJsrPackage(
    specifier: ImportSpecifier,
    params?: {
        registry?: string
        force?: boolean
    },
): Promise<string>

function findClosestJsrJson(path: string): string | null

async function generateDenoWorkspace(params: {
    workspaceRoot: string | URL
    workspacePackages?: Array<WorkspacePackage>
    rootConfig?: JsrConfig
    withDryRun?: boolean
    fixedVersion?: string
}): Promise<string>

function getModuleCacheDirectory(): string

interface ImportSpecifier {
    registry: "npm" | "jsr"
    packageName: string
    version: string
}

async function jsrCheckVersion(params: {
    registry?: string
    package: string
    version?: string
}): Promise<boolean>

interface JsrConfig {
    outputDir?: string
    copyRootFiles?: Array<string>
    copyPackageFiles?: Array<string>
    sourceDir?: string
    exclude?: Array<string>
    includePackage?: (pkg: WorkspacePackage) => boolean
    dryRun?: boolean
    finalizeDenoJson?: (ctx: BuildHookContext, jsr: Record<string, unknown>) => void
    finalize?: (ctx: BuildHookContext) => MaybePromise<void>
    transformAst?: (ast: SourceFile) => boolean
    transformCode?: (path: string, code: string) => string
    enableDenoDirectives?: boolean
}

async function jsrCreatePackages(params: {
    workspaceRoot: string
    workspacePackages?: Array<WorkspacePackage>
    registry?: string
    token?: string
    githubRepo?: string
}): Promise<boolean>

async function jsrCreateScope(params: {
    name: string
    registry: string
    token: string
    quiet?: boolean
}): Promise<void>

async function jsrGetScopeInfo(params: { scope: string; registry: string }): Promise<unknown>

interface JsrJson {
    name: string
    version: string
    exports: string | Record<string, string>
    imports?: Record<string, ImportSpecifier>
    compilerOptions?: object
}

async function jsrMaybeCreatePackage(params: {
    name: string
    registry: string
    token: string
    quiet?: boolean
}): Promise<void>

async function jsrSetGithubRepo(params: {
    registry: string
    name: string
    token: string
    owner: string
    repo: string
}): Promise<void>

function packageJsonToDeno({
    packageJson,
    packageJsonOrig,
    workspaceVersions,
    exclude,
    buildDirName,
    baseDir,
}: {
    packageJson: PackageJson
    packageJsonOrig: PackageJson
    workspaceVersions: Map<string, string>
    buildDirName: string
    baseDir?: string
    exclude?: Array<string>
}): DenoJson

function parseImportSpecifier(importSpecifier: string): ImportSpecifier

function parseJsrJson(json: string): JsrJson

async function populateFromUpstream(params: {
    upstream?: string
    downstream: string
    packages: Array<string>
    token?: string
    createViaApi?: boolean
    deno?: string
    quiet?: boolean
    publishArgs?: Array<string> | ((pkg: string) => Array<string>)
}): Promise<void>

function splitImportRequest(request: string): [string, string]

```


## Defaults

- `.` is the programmatic CLI surface (`buildPackage`, `publishPackages`, `generateDocs`, versioning, package.json tools).
- `./vite` exports `yorozuBuild` and the `CustomBuildConfig` types. `copyRootFiles` defaults to `["LICENSE"]`. `copyPackageFiles` defaults to `["README.md"]`. `chunkFileName` defaults to `"[hash]"`. `insertTypesEntry` defaults to false. Calling it from the workspace root in a production build throws. A non-build Vite command no-ops the plugin.
- `./jsr` exports `generateDenoWorkspace` and the JSR config types. `copyPackageFiles` there also defaults to `["README.md"]` when neither root nor package config sets it.
- This package's own `package.json` sets `yorozu.jsr` to `"skip"`. npm publish still includes it.

No reduced-motion API.

## Rules

- Do build a package with cwd set to that package (or pass `packageRoot`). The root Vite config calls `yorozuBuild`.
- Do publish from `dist/` after that build. `publishPackages` runs `npm publish` in `distDir` (default `"dist"`).
- Don't add runtime dependencies here to change what a library package exports. Packaging file lists belong in `copyPackageFiles` / `yorozuBuild`'s options.

## Examples

```ts
import { buildPackage } from "@yorozu/build"

await buildPackage({
    workspaceRoot: process.cwd(),
    packageName: "@yorozu/utils",
})
```

### vite plugin

```ts
import { yorozuBuild } from "@yorozu/build/vite"

let plugins = await yorozuBuild({
    root: process.cwd(),
    packageRoot: process.cwd(),
    copyPackageFiles: ["README.md", "AGENTS.md"],
})
void plugins
```

### jsr

```ts
import { generateDenoWorkspace } from "@yorozu/build/jsr"

await generateDenoWorkspace({
    workspaceRoot: process.cwd(),
    withDryRun: true,
})
```
