import type { ToastSession } from "./session"

export type TrackOpts<T> = {
    apply: () => T
    send?: () => Promise<unknown>
    success?: string | ((v: T) => string)
    undo?: () => void
    what?: string
    onFail?: "keep" | "rollback"
    error?: string | ((e: unknown) => string)
}

export function track<T>(session: ToastSession, opts: TrackOpts<T>): Promise<T> {
    let result = opts.apply()
    let success = typeof opts.success === "function" ? opts.success(result) : opts.success
    let toastId = success ? session.show(success) : ""
    if (opts.send) {
        void opts.send().catch((err) => {
            if (opts.onFail === "rollback") opts.undo?.()
            let message =
                typeof opts.error === "function" ? opts.error(err) : (opts.error ?? opts.what ?? "Couldn't sync")
            if (toastId) session.update(toastId, { content: message })
            else session.show(message)
        })
    }
    return Promise.resolve(result)
}
