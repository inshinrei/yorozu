export type FailedEntry<P = unknown> = {
    id: string
    kind: string
    what: string
    patch: P
    targets: Record<string, string[]>
    attempts: number
    state: "failed" | "retrying"
    at: number
    error?: unknown
}

export type OptimisticChange =
    | "failed"
    | "retrying"
    | "synced"
    | "failed-again"
    | "discarded"
    | "discard-blocked"
    | "rolled-back"

export type OptimisticRunOpts = {
    onFail?: "keep" | "rollback"
}

export type OptimisticStore<P = unknown> = {
    run<T>(
        kind: string,
        apply: () => T,
        send: () => Promise<unknown>,
        opts?: OptimisticRunOpts,
    ): {
        result: T
        sent: Promise<FailedEntry<P> | null>
        cancel(): void
    }
    readonly failed: readonly FailedEntry<P>[]
    retry(e: FailedEntry<P>): Promise<boolean>
    retryAll(): Promise<boolean[]>
    discard(e: FailedEntry<P>): boolean
    isUnsynced(type: string, id: string): boolean
    onChange(fn: (what: OptimisticChange, e: FailedEntry<P>) => void): () => void
}

let fallbackSeq = 0

function defaultId(): string {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
        return crypto.randomUUID()
    }
    fallbackSeq += 1
    return `optimistic-${fallbackSeq}`
}

export function createOptimisticStore<M, P = unknown>(opts: {
    snapshot: () => M
    diff: (before: M, after: M) => P
    applyPatch: (p: P) => void
    describe?: (kind: string, p: P) => string
    generateId?: () => string
    now?: () => number
    targets?: (p: P) => Record<string, string[]>
}): OptimisticStore<P> {
    let generateId = opts.generateId ?? defaultId
    let now = opts.now ?? Date.now
    let entries: FailedEntry<P>[] = []
    let sends = new Map<string, () => Promise<unknown>>()
    let listeners = new Set<(what: OptimisticChange, e: FailedEntry<P>) => void>()

    function emit(what: OptimisticChange, e: FailedEntry<P>): void {
        for (let fn of [...listeners]) fn(what, e)
    }

    function remove(e: FailedEntry<P>): void {
        let i = entries.indexOf(e)
        if (i < 0) return
        entries.splice(i, 1)
        sends.delete(e.id)
    }

    function makeEntry(kind: string, patch: P, error: unknown): FailedEntry<P> {
        return {
            id: generateId(),
            kind,
            what: opts.describe?.(kind, patch) || kind,
            patch,
            targets: opts.targets?.(patch) ?? {},
            attempts: 1,
            state: "failed",
            at: now(),
            error,
        }
    }

    function run<T>(
        kind: string,
        apply: () => T,
        send: () => Promise<unknown>,
        runOpts?: OptimisticRunOpts,
    ): { result: T; sent: Promise<FailedEntry<P> | null>; cancel(): void } {
        let before = opts.snapshot()
        let result = apply()
        let patch = opts.diff(before, opts.snapshot())
        let cancelled = false
        let sent = Promise.resolve()
            .then(send)
            .then(
                () => null,
                (error: unknown) => {
                    if (cancelled) return null
                    if (runOpts?.onFail === "rollback") {
                        opts.applyPatch(patch)
                        let entry = makeEntry(kind, patch, error)
                        emit("rolled-back", entry)
                        return entry
                    }
                    let entry = makeEntry(kind, patch, error)
                    entries.push(entry)
                    sends.set(entry.id, send)
                    emit("failed", entry)
                    return entry
                },
            )
        return {
            result,
            sent,
            cancel() {
                cancelled = true
            },
        }
    }

    async function retry(e: FailedEntry<P>): Promise<boolean> {
        if (!entries.includes(e) || e.state === "retrying") return false
        let send = sends.get(e.id)
        if (!send) return false
        e.state = "retrying"
        emit("retrying", e)
        try {
            await Promise.resolve().then(send)
            if (!entries.includes(e)) return false
            remove(e)
            emit("synced", e)
            return true
        } catch (error) {
            if (!entries.includes(e)) return false
            e.state = "failed"
            e.attempts += 1
            e.error = error
            emit("failed-again", e)
            return false
        }
    }

    function retryAll(): Promise<boolean[]> {
        return Promise.all(entries.slice().map((e) => retry(e)))
    }

    function discard(e: FailedEntry<P>): boolean {
        if (!entries.includes(e)) return false
        if (e.state === "retrying") {
            emit("discard-blocked", e)
            return false
        }
        opts.applyPatch(e.patch)
        remove(e)
        emit("discarded", e)
        return true
    }

    function isUnsynced(type: string, id: string): boolean {
        return entries.some((e) => e.targets[type]?.includes(id))
    }

    function onChange(fn: (what: OptimisticChange, e: FailedEntry<P>) => void): () => void {
        listeners.add(fn)
        return () => {
            listeners.delete(fn)
        }
    }

    return {
        run,
        get failed() {
            return entries.slice()
        },
        retry,
        retryAll,
        discard,
        isUnsynced,
        onChange,
    }
}
