import type { FailedEntry, OptimisticStore } from "./optimistic"
import {
    TOAST_DURATION_MS,
    type ToastAction,
    type ToastAnchor,
    type ToastBody,
    type ToastContent,
    type ToastSession,
} from "./session"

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

function settleRetrySuccess<T, P>(session: ToastSession<ToastContent>, toastId: string, opts: TrackOpts<T, P>): void {
    if (!toastAlive(session, toastId)) return
    if (!opts.success) {
        session.dismiss(toastId)
        return
    }
    session.update(toastId, { content: withUndo(opts.success, opts.undo) }, { duration: TOAST_DURATION_MS })
}

function failToast<T, P>(
    session: ToastSession<ToastContent>,
    toastId: string,
    opts: TrackOpts<T, P>,
    entry: FailedEntry<P> | null,
    err: unknown,
): string {
    let what = entry?.what ?? opts.what ?? opts.kind
    let text = errorText(opts, err, what)
    let current = { id: toastId }
    let actions: ToastAction[] | undefined
    if (opts.store && opts.onFail !== "rollback" && entry) {
        let store = opts.store
        actions = [
            {
                label: "Retry",
                dismiss: false,
                run: () =>
                    store.retry(entry).then((ok) => {
                        if (ok) {
                            settleRetrySuccess(session, current.id, opts)
                            return
                        }
                        current.id = failToast(session, current.id, opts, entry, entry.error)
                    }),
            },
        ]
    }
    let content: ToastBody = { state: "error", text, actions }
    let duration = opts.errorDuration ?? DEFAULT_ERROR_DURATION
    if (toastAlive(session, current.id)) {
        session.update(current.id, { content, duration })
        return current.id
    }
    current.id = session.show(content, { duration, anchor: opts.anchor })
    return current.id
}

export function track<T, P = unknown>(session: ToastSession<ToastContent>, opts: TrackOpts<T, P>): T {
    let store = opts.store
    let send = opts.send
    let result: T
    let sent: Promise<FailedEntry<P> | null> | undefined
    let cancelSend: (() => void) | undefined
    let undone = false

    if (store && send) {
        let ran = store.run(opts.kind, opts.apply, send, { onFail: opts.onFail })
        result = ran.result
        sent = ran.sent
        cancelSend = ran.cancel
    } else {
        result = opts.apply()
        if (send) {
            sent = Promise.resolve()
                .then(send)
                .then(() => null)
        }
    }

    let undo: (() => void) | undefined
    if (opts.undo) {
        let runUndo = opts.undo
        undo = (): void => {
            undone = true
            cancelSend?.()
            runUndo()
        }
    }
    let toastId = opts.success ? session.show(withUndo(opts.success, undo), { anchor: opts.anchor }) : ""

    if (sent) {
        void sent.then(
            (entry) => {
                if (undone || !entry) return
                failToast(session, toastId, opts, entry, entry.error)
            },
            (err: unknown) => {
                if (undone) return
                if (opts.onFail === "rollback") opts.rollback?.()
                failToast(session, toastId, opts, null, err)
            },
        )
    }
    return result
}
