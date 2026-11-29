import { afterEach, describe, expect, it } from "vitest"
import { createOptimisticStore } from "./optimistic"
import { createToastSession, type ToastSession } from "./session"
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

function contents(session: ToastSession): string[] {
    return session.toasts().map((t) => String(t.content))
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
            apply: () => {
                order.push("apply")
                return 7
            },
            send: () => pending.promise,
            success: "Saved",
        })
        expect(await done).toBe(7)
        expect(order).toEqual(["apply", "toast"])
        expect(contents(session)).toEqual(["Saved"])
        expect(session.toasts()[0]!.id).toBe("t1")
        pending.resolve()
        await pending.promise
        expect(contents(session)).toEqual(["Saved"])
    })

    it("formats success from the apply result", async () => {
        session = createToastSession({ generateId: () => "t1" })
        await track(session, {
            apply: () => "Room",
            success: (name) => `Renamed ${name}`,
        })
        expect(contents(session)).toEqual(["Renamed Room"])
    })

    it("has no failure path when send is omitted", async () => {
        let value = 1
        session = createToastSession({ generateId: () => "t1" })
        await track(session, {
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
        expect(await done).toBe(2)
        expect(contents(session)).toEqual(["Saved"])
        pending.reject(new Error("net"))
        await whenContent(session, "Couldn't sync")
        expect(value).toBe(2)
        expect(session.toasts()).toHaveLength(1)
        expect(session.toasts()[0]!.id).toBe("t1")
        expect(contents(session)).toEqual(["Couldn't sync"])
    })

    it("shows an error toast when success was omitted", async () => {
        let seq = 0
        session = createToastSession({ generateId: () => `t${++seq}` })
        let pending = deferred()
        await track(session, {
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

    it("uses what as the default error string", async () => {
        session = createToastSession({ generateId: () => "t1" })
        let pending = deferred()
        await track(session, {
            apply: () => 1,
            send: () => pending.promise,
            success: "Saved",
            what: "Rename Old",
        })
        pending.reject(new Error("net"))
        await whenContent(session, "Rename Old")
        expect(contents(session)).toEqual(["Rename Old"])
    })

    it("passes the rejection to an error function", async () => {
        session = createToastSession({ generateId: () => "t1" })
        let pending = deferred()
        await track(session, {
            apply: () => 1,
            send: () => pending.promise,
            success: "Saved",
            error: (err) => (err instanceof Error ? err.message : "no"),
        })
        pending.reject(new Error("offline"))
        await whenContent(session, "offline")
        expect(contents(session)).toEqual(["offline"])
    })

    it("runs undo on onFail rollback", async () => {
        let value = 1
        session = createToastSession({ generateId: () => "t1" })
        let pending = deferred()
        await track(session, {
            apply: () => {
                value = 2
                return value
            },
            send: () => pending.promise,
            success: "Saved",
            error: "Couldn't sync",
            onFail: "rollback",
            undo: () => {
                value = 1
            },
        })
        pending.reject(new Error("net"))
        await whenContent(session, "Couldn't sync")
        expect(value).toBe(1)
    })

    it("lets a host compose store.run with track toasts", async () => {
        let seq = 0
        session = createToastSession({ generateId: () => `t${++seq}` })
        let title = "Old"
        let store = createOptimisticStore<string, string>({
            snapshot: () => title,
            diff: (before, after) => before,
            applyPatch: (before) => {
                title = before
            },
            describe: () => "Rename Old",
            generateId: () => "e1",
        })
        let { result, sent } = store.run(
            "item.rename",
            () => {
                title = "New"
                return title
            },
            () => Promise.reject(new Error("net")),
        )
        let done = track(session, {
            apply: () => result,
            send: () =>
                sent.then((entry) => {
                    if (entry) throw entry
                }),
            success: "Renamed",
            error: (err) => {
                if (err && typeof err === "object" && "what" in err) {
                    return `Couldn't sync: ${String(err.what)}`
                }
                return "Couldn't sync"
            },
        })
        expect(await done).toBe("New")
        expect(title).toBe("New")
        expect(contents(session)).toEqual(["Renamed"])
        await whenContent(session, "Couldn't sync: Rename Old")
        expect(title).toBe("New")
        expect(store.failed).toHaveLength(1)
        expect(store.failed[0]!.what).toBe("Rename Old")
        store.discard(store.failed[0]!)
        expect(title).toBe("Old")
    })
})
