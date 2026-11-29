import { afterEach, describe, expect, it, vi } from "vitest"
import { createOptimisticStore } from "./optimistic"
import { createToastSession, TOAST_DURATION_MS, type ToastBody, type ToastContent, type ToastSession } from "./session"
import { track } from "./track"

function deferred<T = void>(): {
    promise: Promise<T>
    resolve: (value: T) => void
    reject: (reason: unknown) => void
} {
    let resolve: (value: T) => void = () => {}
    let reject: (reason: unknown) => void = () => {}
    let promise = new Promise<T>((res, rej) => {
        resolve = res
        reject = rej
    })
    return { promise, resolve, reject }
}

function textOf(content: ToastContent): string {
    if (typeof content === "string") return content
    if (typeof content === "object" && content != null && "text" in content) return content.text
    return ""
}

function contents(session: ToastSession): string[] {
    return session.toasts().map((t) => textOf(t.content))
}

function asBody(content: ToastContent): ToastBody {
    if (typeof content === "object" && content != null && "text" in content) return content
    throw new Error("expected ToastBody")
}

async function whenContent(session: ToastSession, text: string): Promise<void> {
    if (contents(session).includes(text)) return
    await new Promise<void>((resolve) => {
        let stop = session.subscribe(() => {
            if (contents(session).includes(text)) {
                stop()
                resolve()
            }
        })
    })
}

describe("track", () => {
    let session: ToastSession | undefined

    afterEach(() => {
        session?.destroy()
        session = undefined
    })

    it("runs apply before the success toast and resolves without waiting for send", async () => {
        let seq = 0
        session = createToastSession({ generateId: () => `t${++seq}` })
        let order: string[] = []
        session.subscribe(() => {
            order.push("toast")
        })
        let pending = deferred()
        let done = track(session, {
            kind: "item.save",
            apply: () => {
                order.push("apply")
                return 7
            },
            send: () => pending.promise,
            success: "Saved",
        })
        expect(done).toBe(7)
        expect(await Promise.resolve(done)).toBe(7)
        expect(order).toEqual(["apply", "toast"])
        expect(contents(session)).toEqual(["Saved"])
        expect(session.toasts()[0]!.id).toBe("t1")
        pending.resolve()
        await pending.promise
        expect(contents(session)).toEqual(["Saved"])
    })

    it("formats success from the apply result", async () => {
        session = createToastSession({ generateId: () => "t1" })
        expect(
            track(session, {
                kind: "item.rename",
                apply: () => "Room",
                success: "Renamed Room",
            }),
        ).toBe("Room")
        expect(contents(session)).toEqual(["Renamed Room"])
    })

    it("has no failure path when send is omitted", async () => {
        let value = 1
        session = createToastSession({ generateId: () => "t1" })
        track(session, {
            kind: "item.save",
            apply: () => {
                value = 2
                return value
            },
            success: "Saved",
            undo: () => {
                value = 1
            },
            onFail: "rollback",
        })
        expect(value).toBe(2)
        expect(contents(session)).toEqual(["Saved"])
    })

    it("keeps the change on send fail and updates the success toast to the error string", async () => {
        let value = 1
        session = createToastSession({ generateId: () => "t1" })
        let pending = deferred()
        let done = track(session, {
            kind: "item.save",
            apply: () => {
                value = 2
                return value
            },
            send: () => pending.promise,
            success: "Saved",
            error: "Couldn't sync",
            undo: () => {
                value = 1
            },
        })
        expect(done).toBe(2)
        expect(contents(session)).toEqual(["Saved"])
        expect(asBody(session.toasts()[0]!.content).actions?.[0]?.label).toBe("Undo")
        pending.reject(new Error("net"))
        await whenContent(session, "Couldn't sync")
        expect(value).toBe(2)
        expect(session.toasts()).toHaveLength(1)
        expect(session.toasts()[0]!.id).toBe("t1")
        expect(session.toasts()[0]!.duration).toBe(6000)
        expect(asBody(session.toasts()[0]!.content)).toMatchObject({ state: "error", text: "Couldn't sync" })
    })

    it("shows an error toast when success was omitted", async () => {
        let seq = 0
        session = createToastSession({ generateId: () => `t${++seq}` })
        let pending = deferred()
        track(session, {
            kind: "item.save",
            apply: () => 1,
            send: () => pending.promise,
            error: "Couldn't sync",
        })
        expect(contents(session)).toEqual([])
        pending.reject(new Error("net"))
        await whenContent(session, "Couldn't sync")
        expect(contents(session)).toEqual(["Couldn't sync"])
        expect(session.toasts()[0]!.id).toBe("t1")
    })

    it("uses Couldn't sync — what as the default error string", async () => {
        session = createToastSession({ generateId: () => "t1" })
        let pending = deferred()
        track(session, {
            kind: "item.rename",
            apply: () => 1,
            send: () => pending.promise,
            success: "Saved",
            what: "Rename Old",
        })
        pending.reject(new Error("net"))
        await whenContent(session, "Couldn't sync — Rename Old")
        expect(contents(session)).toEqual(["Couldn't sync — Rename Old"])
    })

    it("passes the rejection to an error function", async () => {
        session = createToastSession({ generateId: () => "t1" })
        let pending = deferred()
        track(session, {
            kind: "item.save",
            apply: () => 1,
            send: () => pending.promise,
            success: "Saved",
            error: (err) => (err instanceof Error ? err.message : "no"),
        })
        pending.reject(new Error("offline"))
        await whenContent(session, "offline")
        expect(contents(session)).toEqual(["offline"])
    })

    it("runs rollback on onFail rollback and does not run undo", async () => {
        let value = 1
        let undone = 0
        session = createToastSession({ generateId: () => "t1" })
        let pending = deferred()
        track(session, {
            kind: "item.save",
            apply: () => {
                value = 2
                return value
            },
            send: () => pending.promise,
            success: "Saved",
            error: "Couldn't sync",
            onFail: "rollback",
            undo: () => {
                undone += 1
            },
            rollback: () => {
                value = 1
            },
        })
        pending.reject(new Error("net"))
        await whenContent(session, "Couldn't sync")
        expect(value).toBe(1)
        expect(undone).toBe(0)
    })

    it("wires store.run and Retry, and discard restores the snapshot", async () => {
        let seq = 0
        session = createToastSession({ generateId: () => `t${++seq}` })
        let title = "Old"
        let store = createOptimisticStore<string, string>({
            snapshot: () => title,
            diff: (before) => before,
            applyPatch: (before) => {
                title = before
            },
            describe: () => "Rename Old",
            generateId: () => "e1",
        })
        let n = 0
        let result = track(session, {
            kind: "item.rename",
            store,
            apply: () => {
                title = "New"
                return title
            },
            send: () => {
                n += 1
                if (n === 1) return Promise.reject(new Error("net"))
                return Promise.resolve()
            },
            success: "Renamed",
        })
        expect(result).toBe("New")
        expect(title).toBe("New")
        expect(contents(session)).toEqual(["Renamed"])
        await whenContent(session, "Couldn't sync — Rename Old")
        expect(title).toBe("New")
        expect(store.failed).toHaveLength(1)
        expect(store.failed[0]!.what).toBe("Rename Old")
        let body = asBody(session.toasts()[0]!.content)
        expect(body.state).toBe("error")
        expect(body.actions?.[0]?.label).toBe("Retry")
        await body.actions![0]!.run()
        expect(store.failed).toEqual([])
        expect(title).toBe("New")
    })

    it("shows an error toast when send throws synchronously", async () => {
        session = createToastSession({ generateId: () => "t1" })
        track(session, {
            kind: "item.save",
            apply: () => 1,
            send: () => {
                throw new Error("sync")
            },
            success: "Saved",
            error: "Couldn't sync",
        })
        expect(contents(session)).toEqual(["Saved"])
        await whenContent(session, "Couldn't sync")
        expect(asBody(session.toasts()[0]!.content).state).toBe("error")
        expect(session.toasts()[0]!.id).toBe("t1")
    })

    it("shows a new error toast when the success toast was dismissed", async () => {
        let seq = 0
        session = createToastSession({ generateId: () => `t${++seq}`, exitMs: 0 })
        let pending = deferred()
        track(session, {
            kind: "item.save",
            apply: () => 1,
            send: () => pending.promise,
            success: "Saved",
            error: "Couldn't sync",
        })
        expect(contents(session)).toEqual(["Saved"])
        session.dismiss("t1")
        expect(session.toasts()).toHaveLength(0)
        pending.reject(new Error("net"))
        await whenContent(session, "Couldn't sync")
        expect(session.toasts()).toHaveLength(1)
        expect(session.toasts()[0]!.id).toBe("t2")
        expect(session.toasts()[0]!.duration).toBe(6000)
        expect(asBody(session.toasts()[0]!.content).state).toBe("error")
    })

    it("passes the send error to error() when a store run fails", async () => {
        session = createToastSession({ generateId: () => "t1" })
        let title = "Old"
        let store = createOptimisticStore<string, string>({
            snapshot: () => title,
            diff: (before) => before,
            applyPatch: (before) => {
                title = before
            },
            describe: () => "Rename Old",
            generateId: () => "e1",
        })
        let seen: unknown[] = []
        let err = new Error("No connection")
        let pending = deferred()
        track(session, {
            kind: "item.rename",
            store,
            apply: () => {
                title = "New"
                return title
            },
            send: () => pending.promise,
            success: "Renamed",
            error: (reason) => {
                seen.push(reason)
                return reason instanceof Error ? reason.message : "no"
            },
        })
        pending.reject(err)
        await new Promise((resolve) => setTimeout(resolve, 0))
        expect(seen).toEqual([err])
        expect(contents(session)).toEqual(["No connection"])
        expect(store.failed[0]!.error).toBe(err)
        expect(store.failed[0]).not.toBe(err)
    })

    it("undo while send is in flight does not fail or toast the undone change", async () => {
        session = createToastSession({ generateId: () => "t1" })
        let pinned = false
        let store = createOptimisticStore<boolean, { toggle: true }>({
            snapshot: () => pinned,
            diff: () => ({ toggle: true }),
            applyPatch: () => {
                pinned = !pinned
            },
            describe: () => "Pin",
            generateId: () => "e1",
        })
        let pending = deferred()
        track(session, {
            kind: "item.pin",
            store,
            apply: () => {
                pinned = true
                return pinned
            },
            send: () => pending.promise,
            success: "Pinned",
            undo: () => {
                pinned = false
            },
            error: "Couldn't sync",
        })
        await asBody(session.toasts()[0]!.content).actions![0]!.run()
        expect(pinned).toBe(false)
        pending.reject(new Error("net"))
        await new Promise((resolve) => setTimeout(resolve, 0))
        expect(pinned).toBe(false)
        expect(store.failed).toEqual([])
        expect(contents(session)).toEqual(["Pinned"])
    })

    it("undo while a store-less send is in flight skips the error toast", async () => {
        session = createToastSession({ generateId: () => "t1" })
        let pinned = true
        let pending = deferred()
        track(session, {
            kind: "item.pin",
            apply: () => {
                pinned = false
                return pinned
            },
            send: () => pending.promise,
            success: "Unpinned",
            undo: () => {
                pinned = true
            },
            error: "Couldn't sync",
        })
        await asBody(session.toasts()[0]!.content).actions![0]!.run()
        expect(pinned).toBe(true)
        pending.reject(new Error("net"))
        await new Promise((resolve) => setTimeout(resolve, 0))
        expect(pinned).toBe(true)
        expect(contents(session)).toEqual(["Unpinned"])
    })

    it("onFail rollback with a store does not register a failed entry", async () => {
        session = createToastSession({ generateId: () => "t1" })
        let title = "Old"
        let store = createOptimisticStore<string, string>({
            snapshot: () => title,
            diff: (before) => before,
            applyPatch: (before) => {
                title = before
            },
            describe: () => "Rename Old",
            generateId: () => "e1",
        })
        let rolled = 0
        track(session, {
            kind: "item.rename",
            store,
            apply: () => {
                title = "New"
                return title
            },
            send: () => Promise.reject(new Error("net")),
            success: "Renamed",
            onFail: "rollback",
            rollback: () => {
                rolled += 1
            },
        })
        await whenContent(session, "Couldn't sync — Rename Old")
        expect(title).toBe("Old")
        expect(store.failed).toEqual([])
        expect(rolled).toBe(0)
        expect(asBody(session.toasts()[0]!.content).actions).toBeUndefined()
    })

    it("retry success switches the toast to the success state", async () => {
        session = createToastSession({ generateId: () => "t1" })
        let title = "Old"
        let store = createOptimisticStore<string, string>({
            snapshot: () => title,
            diff: (before) => before,
            applyPatch: (before) => {
                title = before
            },
            describe: () => "Rename Old",
            generateId: () => "e1",
        })
        let n = 0
        track(session, {
            kind: "item.rename",
            store,
            apply: () => {
                title = "New"
            },
            send: () => {
                n += 1
                if (n === 1) return Promise.reject(new Error("net"))
                return Promise.resolve()
            },
            success: "Renamed",
        })
        await whenContent(session, "Couldn't sync — Rename Old")
        await asBody(session.toasts()[0]!.content).actions![0]!.run()
        expect(store.failed).toEqual([])
        expect(title).toBe("New")
        expect(session.toasts()).toHaveLength(1)
        expect(session.toasts()[0]!.exiting).toBe(false)
        expect(session.toasts()[0]!.duration).toBe(TOAST_DURATION_MS)
        expect(asBody(session.toasts()[0]!.content)).toMatchObject({ state: "success", text: "Renamed" })
        expect(asBody(session.toasts()[0]!.content).actions).toBeUndefined()
    })

    it("retry success dismisses the error toast when no success content was set", async () => {
        session = createToastSession({ generateId: () => "t1", exitMs: 0 })
        let title = "Old"
        let store = createOptimisticStore<string, string>({
            snapshot: () => title,
            diff: (before) => before,
            applyPatch: (before) => {
                title = before
            },
            describe: () => "Rename Old",
            generateId: () => "e1",
        })
        let n = 0
        track(session, {
            kind: "item.rename",
            store,
            apply: () => {
                title = "New"
            },
            send: () => {
                n += 1
                if (n === 1) return Promise.reject(new Error("net"))
                return Promise.resolve()
            },
        })
        await whenContent(session, "Couldn't sync — Rename Old")
        await asBody(session.toasts()[0]!.content).actions![0]!.run()
        expect(store.failed).toEqual([])
        expect(session.toasts()).toEqual([])
    })

    it("retry failure keeps the error toast and re-arms its duration", async () => {
        vi.useFakeTimers()
        try {
            session = createToastSession({ generateId: () => "t1" })
            let title = "Old"
            let store = createOptimisticStore<string, string>({
                snapshot: () => title,
                diff: (before) => before,
                applyPatch: (before) => {
                    title = before
                },
                describe: () => "Rename Old",
                generateId: () => "e1",
            })
            track(session, {
                kind: "item.rename",
                store,
                apply: () => {
                    title = "New"
                },
                send: () => Promise.reject(new Error("net")),
                success: "Renamed",
            })
            await whenContent(session, "Couldn't sync — Rename Old")
            await vi.advanceTimersByTimeAsync(2000)
            expect(session.remaining("t1")).toBeLessThan(6000)
            await asBody(session.toasts()[0]!.content).actions![0]!.run()
            expect(store.failed).toHaveLength(1)
            expect(store.failed[0]!.attempts).toBe(2)
            expect(session.toasts()).toHaveLength(1)
            expect(session.toasts()[0]!.duration).toBe(6000)
            expect(session.remaining("t1")).toBe(6000)
            expect(asBody(session.toasts()[0]!.content)).toMatchObject({
                state: "error",
                text: "Couldn't sync — Rename Old",
            })
            expect(asBody(session.toasts()[0]!.content).actions?.[0]?.label).toBe("Retry")
        } finally {
            vi.useRealTimers()
        }
    })

    it("retry failure shows the latest send error", async () => {
        session = createToastSession({ generateId: () => "t1" })
        let title = "Old"
        let store = createOptimisticStore<string, string>({
            snapshot: () => title,
            diff: (before) => before,
            applyPatch: (before) => {
                title = before
            },
            describe: () => "Rename Old",
            generateId: () => "e1",
        })
        let n = 0
        let seen: Array<{ err: unknown; what: string }> = []
        track(session, {
            kind: "item.rename",
            store,
            apply: () => {
                title = "New"
            },
            send: () => {
                n += 1
                return Promise.reject(new Error(n === 1 ? "403" : "offline"))
            },
            success: "Renamed",
            error: (err, what) => {
                seen.push({ err, what })
                return err instanceof Error ? err.message : "no"
            },
        })
        await whenContent(session, "403")
        expect(store.failed[0]!.error).toEqual(expect.objectContaining({ message: "403" }))
        await asBody(session.toasts()[0]!.content).actions![0]!.run()
        expect(store.failed[0]!.error).toEqual(expect.objectContaining({ message: "offline" }))
        expect(contents(session)).toEqual(["offline"])
        expect(seen[1]).toEqual({ err: expect.objectContaining({ message: "offline" }), what: "Rename Old" })
    })

    it("onFail rollback with a store reverts a toggle once", async () => {
        session = createToastSession({ generateId: () => "t1" })
        let pinned = false
        let store = createOptimisticStore<boolean, boolean>({
            snapshot: () => pinned,
            diff: (before) => before,
            applyPatch: (before) => {
                pinned = before
            },
            describe: () => "Pin",
            generateId: () => "e1",
        })
        track(session, {
            kind: "item.pin",
            store,
            apply: () => {
                pinned = !pinned
            },
            send: () => Promise.reject(new Error("net")),
            success: "Pinned",
            onFail: "rollback",
            rollback: () => {
                pinned = !pinned
            },
        })
        await whenContent(session, "Couldn't sync — Pin")
        expect(pinned).toBe(false)
        expect(store.failed).toEqual([])
    })
})
