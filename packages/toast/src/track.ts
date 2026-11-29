import type { FailedEntry, OptimisticStore } from "./optimistic"
import type { ToastAction, ToastAnchor, ToastBody, ToastContent, ToastSession } from "./session"

export type TrackOpts<T, P = unknown> = {
    kind: string
    apply: () => T
    send?: () => Promise<unknown>
    store?: OptimisticStore<P>
    success?: ToastContent
    undo?: () => void
    rollback?: () => void
    what?: string
    onFail?: "keep" | "rollback"
    error?: string | ((err: unknown, what: string) => string)
    errorDuration?: number
    anchor?: ToastAnchor
}

const DEFAULT_ERROR_DURATION: number = 6000

function isToastBody(content: ToastContent): content is ToastBody {
    if (typeof content !== "object" || content == null) return false
    if (!("text" in content)) return false
    return typeof content.text === "string"
}

function withUndo(content: ToastContent, undo?: () => void): ToastContent {
    if (!undo) return typeof content === "string" ? { state: "success", text: content } : content
    let action: ToastAction = { label: "Undo", run: undo }
    if (typeof content === "string") return { state: "success", text: content, actions: [action] }
    if (isToastBody(content)) {
        return { ...content, state: content.state ?? "success", actions: [...(content.actions ?? []), action] }
    }
    return content
}

function errorText<T, P>(opts: TrackOpts<T, P>, err: unknown, what: string): string {
    if (typeof opts.error === "function") return opts.error(err, what)
    if (typeof opts.error === "string") return opts.error
    return `Couldn't sync — ${what}`
}

function toastAlive<T>(session: ToastSession<T>, id: string): boolean {
    if (!id) return false
    let record = session.toasts().find((item) => item.id === id)
    return record != null && !record.exiting
}

function failToast<T, P>(
    session: ToastSession<ToastContent>,
    toastId: string,
    opts: TrackOpts<T, P>,
    entry: FailedEntry<P> | null,
    err: unknown,
): void {
    let what = entry?.what ?? opts.what ?? opts.kind
    let text = errorText(opts, err ?? entry, what)
    let actions: ToastAction[] | undefined
    if (opts.store && opts.onFail !== "rollback" && entry) {
        let store = opts.store
        actions = [{ label: "Retry", run: () => store.retry(entry), dismiss: false }]
    }
    let content: ToastBody = { state: "error", text, actions }
    let duration = opts.errorDuration ?? DEFAULT_ERROR_DURATION
    if (toastAlive(session, toastId)) {
        session.update(toastId, { content, duration })
        return
    }
    session.show(content, { duration, anchor: opts.anchor })
}

export function track<T, P = unknown>(session: ToastSession<ToastContent>, opts: TrackOpts<T, P>): T {
    let store = opts.store
    let send = opts.send
    let result: T
    let sent: Promise<FailedEntry<P> | null> | undefined

    if (store && send) {
        let ran = store.run(opts.kind, opts.apply, send, { onFail: opts.onFail })
        result = ran.result
        sent = ran.sent
    } else {
        result = opts.apply()
        if (send) {
            sent = Promise.resolve()
                .then(send)
                .then(() => null)
        }
    }

    let toastId = opts.success ? session.show(withUndo(opts.success, opts.undo), { anchor: opts.anchor }) : ""

    if (sent) {
        void sent.then(
            (entry) => {
                if (!entry) return
                if (opts.onFail === "rollback") opts.rollback?.()
                failToast(session, toastId, opts, entry, entry)
            },
            (err: unknown) => {
                if (opts.onFail === "rollback") opts.rollback?.()
                failToast(session, toastId, opts, null, err)
            },
        )
    }
    return result
}
