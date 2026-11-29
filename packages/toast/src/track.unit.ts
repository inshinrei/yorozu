import { afterEach, describe, expect, it } from "vitest"
import { createOptimisticStore } from "./optimistic"
import { createToastSession, type ToastBody, type ToastContent, type ToastSession } from "./session"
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
        expect(rolled).toBe(1)
        expect(asBody(session.toasts()[0]!.content).actions).toBeUndefined()
    })
})
