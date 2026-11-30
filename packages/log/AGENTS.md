# @yorozu/log

Leveled logger. No I/O until a handler is configured.

Import the root entry unless a section names another export path. Signatures are the published TypeScript surface. A `=` default on a parameter is the default. Defaults applied in the function body are under Defaults.

## Exports

## `.`

```text
function configure(config: LogConfig): void

function createTestLog(subsystem?: string, category?: string): TestLog

const disabled: Logger = bindLogger("", "", neverEnabled, noopEmit)

function getConfig(): LogConfig

function init(subsystem?: string, category?: string): Logger

const Level: {
    readonly trace: "trace"
    readonly debug: "debug"
    readonly info: "info"
    readonly notice: "notice"
    readonly warning: "warning"
    readonly error: "error"
    readonly fault: "fault"
    readonly critical: "critical"
} = {
    trace: "trace",
    debug: "debug",
    info: "info",
    notice: "notice",
    warning: "warning",
    error: "error",
    fault: "fault",
    critical: "critical",
}

type LogArgs = Record<string, unknown>

type LogConfig = {
    level?: LogLevel
    subsystems?: Record<string, LogLevelFilter>
    handlers?: LogHandler[]
}

type Logger = {
    readonly subsystem: string
    readonly category: string
    isEnabled: (level: LogLevel) => boolean
    trace: (msg: string, args?: LogArgs) => void
    debug: (msg: string, args?: LogArgs) => void
    info: (msg: string, args?: LogArgs) => void
    notice: (msg: string, args?: LogArgs) => void
    warning: (msg: string, args?: LogArgs) => void
    error: (msg: string, args?: LogArgs) => void
    fault: (msg: string, args?: LogArgs) => void
    critical: (msg: string, args?: LogArgs) => void
    log: {
        (msg: string, args?: LogArgs): void
        (level: LogLevel, msg: string, args?: LogArgs): void
        (call: { level: LogLevel }, msg: string, args?: LogArgs): void
    }
}

type LogHandler = (record: LogRecord) => void

type LogLevel = "trace" | "debug" | "info" | "notice" | "warning" | "error" | "fault" | "critical"

type LogLevelFilter = {
    level?: LogLevel
    categories?: Record<string, { level?: LogLevel }>
}

type LogRecord = {
    subsystem: string
    category: string
    level: LogLevel
    msg: string
    arguments: LogArgs
    timestamp: number
}

function reportError(log: Logger, err: unknown, extra?: LogArgs): void

type TestLog = Logger & {
    collect: () => LogRecord[]
    clear: () => void
}

```


## Defaults

- `configure` replaces the whole config. Omitted `level` means the effective minimum is `"trace"`. Omitted `handlers` means zero handlers, and `isEnabled` is false for every level.
- `init(subsystem?, category?)` caches one `Logger` per subsystem+category pair. Both default to `""`.
- `disabled` is a `Logger` whose `isEnabled` is always false and whose emit is a no-op.
- `log(msg)` uses level `"notice"`. `log(level, msg)` and `log({ level }, msg)` are the other overloads.
- A handler throw is swallowed. Re-entrant `emit` while a handler runs is dropped (`emitDepth`).
- `reportError`: `Error` instances go to `error` with `{ err }`. Anything else goes to `warning` with message `"never-happen"`.
- `createTestLog` records every level into `collect()`, including levels a real handler would filter. `clear()` empties that buffer.

No reduced-motion API.

## Rules

- Do call `configure` with at least one handler before expecting output. `init` without handlers is silent.
- Do pass structured fields as the second argument (`LogArgs`), not by interpolating them into `msg` only.
- Don't call `configure` to tweak one subsystem. It drops previous handlers and levels.

## Examples

```ts
import { configure, init, Level, reportError } from "@yorozu/log"

configure({
    level: Level.info,
    handlers: [(record) => {
        void record.msg
    }],
})
let log = init("app", "net")
log.info("up")
reportError(log, new Error("boom"))
```
