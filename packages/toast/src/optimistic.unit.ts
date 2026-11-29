import { describe, expect, it } from "vitest"
import { createOptimisticStore, type FailedEntry } from "./optimistic"

type Item = { id: string; title: string; color: string }
type Model = { items: Map<string, Item>; order: string[] }
type ItemPatch =
    | { op: "fields"; id: string; back: Partial<Item> }
    | { op: "remove"; id: string }
    | { op: "restore"; id: string; item: Item; index: number }
type Patch = { items: ItemPatch[]; order?: string[] }
type Event = { what: string; id: string; state: FailedEntry<Patch>["state"]; attempts: number }

function cloneItem(item: Item): Item {
    return { id: item.id, title: item.title, color: item.color }
}

function snapshot(model: Model): Model {
    let items = new Map<string, Item>()
    for (let [id, item] of model.items) items.set(id, cloneItem(item))
    return { items, order: model.order.slice() }
}

function fieldBack(before: Item, after: Item): Partial<Item> | null {
    let back: Partial<Item> = {}
    let changed = false
    if (before.title !== after.title) {
        back.title = before.title
        changed = true
    }
    if (before.color !== after.color) {
        back.color = before.color
        changed = true
    }
    return changed ? back : null
}

function diff(before: Model, after: Model): Patch {
    let items: ItemPatch[] = []
    let ids = new Set<string>([...before.items.keys(), ...after.items.keys()])
    for (let id of ids) {
        let prev = before.items.get(id)
        let next = after.items.get(id)
        if (!prev && next) items.push({ op: "remove", id })
        else if (prev && !next) {
            items.push({ op: "restore", id, item: cloneItem(prev), index: before.order.indexOf(id) })
        } else if (prev && next) {
            let back = fieldBack(prev, next)
            if (back) items.push({ op: "fields", id, back })
        }
    }
    let patch: Patch = { items }
    if (before.order.join("\0") !== after.order.join("\0")) patch.order = before.order.slice()
    return patch
}

function applyPatch(model: Model, patch: Patch): void {
    for (let entry of patch.items) {
        if (entry.op === "remove") {
            model.items.delete(entry.id)
            let i = model.order.indexOf(entry.id)
            if (i >= 0) model.order.splice(i, 1)
        } else if (entry.op === "restore") {
            model.items.set(entry.id, cloneItem(entry.item))
            if (!model.order.includes(entry.id)) {
                model.order.splice(Math.min(entry.index, model.order.length), 0, entry.id)
            }
        } else {
            let item = model.items.get(entry.id)
            if (item) Object.assign(item, entry.back)
        }
    }
    if (patch.order) model.order = patch.order.slice()
}

function targetsOf(patch: Patch): Record<string, string[]> {
    return {
        items: patch.items.map((e) => e.id),
        order: patch.order ? ["__order"] : [],
    }
}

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

function failThen(next: () => Promise<unknown>): () => Promise<unknown> {
    let n = 0
    return () => {
        n += 1
        if (n === 1) return Promise.reject(new Error("net"))
        return next()
    }
}

function setup(opts?: { describe?: (kind: string, patch: Patch) => string; targets?: boolean }) {
    let a: Item = { id: "a", title: "Old", color: "red" }
    let b: Item = { id: "b", title: "Bee", color: "green" }
    let model: Model = {
        items: new Map([
            [a.id, a],
            [b.id, b],
        ]),
        order: ["a", "b"],
    }
    let seq = 0
    let events: Event[] = []
    let store = createOptimisticStore<Model, Patch>({
        snapshot: () => snapshot(model),
        diff,
        applyPatch: (patch) => applyPatch(model, patch),
        describe: opts?.describe,
        generateId: () => `e${++seq}`,
        now: () => 1000 + seq,
        targets: opts?.targets === false ? undefined : targetsOf,
    })
    store.onChange((what, entry) => {
        events.push({ what, id: entry.id, state: entry.state, attempts: entry.attempts })
    })
    return { a, b, model, store, events }
}

describe("createOptimisticStore", () => {
    it("applies the change immediately and does not wait for send", async () => {
        let { a, store } = setup()
        let pending = deferred()
        let { result, sent } = store.run(
            "item.rename",
            () => {
                a.title = "New"
                return a.title
            },
            () => pending.promise,
        )
        expect(result).toBe("New")
        expect(a.title).toBe("New")
        expect(store.failed).toEqual([])
        pending.resolve()
        expect(await sent).toBe(null)
        expect(store.failed).toEqual([])
    })

    it("resolves sent to null on send ok and does not register a failed entry", async () => {
        let { a, store, events } = setup()
        let { sent } = store.run(
            "item.rename",
            () => {
                a.title = "New"
                return a.title
            },
            () => Promise.resolve("ok"),
        )
        expect(await sent).toBe(null)
        expect(store.failed).toEqual([])
        expect(events).toEqual([])
        expect(a.title).toBe("New")
    })

    it("keeps the change on send fail and registers a failed entry", async () => {
        let { a, store, events } = setup({
            describe: (kind, patch) => {
                let fields = patch.items.find((e) => e.op === "fields")
                if (fields?.op === "fields" && fields.back.title) return `Rename ${fields.back.title}`
                return kind
            },
        })
        let err = new Error("net")
        let { sent } = store.run(
            "item.rename",
            () => {
                a.title = "New"
                return a.title
            },
            () => Promise.reject(err),
        )
        let entry = await sent
        expect(a.title).toBe("New")
        expect(entry).toEqual({
            id: "e1",
            kind: "item.rename",
            what: "Rename Old",
            patch: { items: [{ op: "fields", id: "a", back: { title: "Old" } }] },
            targets: { items: ["a"], order: [] },
            attempts: 1,
            state: "failed",
            at: 1001,
            error: err,
        })
        expect(store.failed).toEqual([entry])
        expect(store.failed[0]).toBe(entry)
        expect(events).toEqual([{ what: "failed", id: "e1", state: "failed", attempts: 1 }])
    })

    it("uses kind as what when describe is omitted", async () => {
        let { a, store } = setup({ describe: undefined })
        let { sent } = store.run(
            "item.rename",
            () => {
                a.title = "New"
            },
            () => Promise.reject(new Error("net")),
        )
        let entry = await sent
        expect(entry?.what).toBe("item.rename")
    })

    it("defaults targets to an empty object when the option is omitted", async () => {
        let { a, store } = setup({ targets: false })
        let { sent } = store.run(
            "item.rename",
            () => {
                a.title = "New"
            },
            () => Promise.reject(new Error("net")),
        )
        let entry = await sent
        expect(entry?.targets).toEqual({})
        expect(store.isUnsynced("items", "a")).toBe(false)
    })

    it("retry of a missing or retrying entry returns false", async () => {
        let { a, store } = setup()
        let pending = deferred()
        let n = 0
        let send = () => {
            n += 1
            if (n === 1) return Promise.reject(new Error("net"))
            return pending.promise
        }
        let { sent } = store.run(
            "item.rename",
            () => {
                a.title = "New"
            },
            send,
        )
        let entry = (await sent)!
        expect(await store.retry({ ...entry })).toBe(false)
        let first = store.retry(entry)
        expect(entry.state).toBe("retrying")
        expect(await store.retry(entry)).toBe(false)
        pending.resolve()
        expect(await first).toBe(true)
        expect(store.failed).toEqual([])
    })

    it("retry send ok removes the entry and emits synced", async () => {
        let { a, store, events } = setup()
        let { sent } = store.run(
            "item.rename",
            () => {
                a.title = "New"
            },
            failThen(() => Promise.resolve()),
        )
        let entry = (await sent)!
        expect(await store.retry(entry)).toBe(true)
        expect(store.failed).toEqual([])
        expect(a.title).toBe("New")
        expect(events.map((e) => e.what)).toEqual(["failed", "retrying", "synced"])
    })

    it("retry send fail increments attempts and emits failed-again", async () => {
        let { a, store, events } = setup()
        let { sent } = store.run(
            "item.rename",
            () => {
                a.title = "New"
            },
            () => Promise.reject(new Error("net")),
        )
        let entry = (await sent)!
        expect(await store.retry(entry)).toBe(false)
        expect(entry.state).toBe("failed")
        expect(entry.attempts).toBe(2)
        expect(store.failed).toEqual([entry])
        expect(events.map((e) => e.what)).toEqual(["failed", "retrying", "failed-again"])
        expect(a.title).toBe("New")
    })

    it("retry replaces entry.error with the error from the failed retry", async () => {
        let first = new Error("403")
        let second = new Error("offline")
        let n = 0
        let { a, store } = setup()
        let seen: unknown
        store.onChange((what, entry) => {
            if (what === "failed-again") seen = entry.error
        })
        let { sent } = store.run(
            "item.rename",
            () => {
                a.title = "New"
            },
            () => {
                n += 1
                return Promise.reject(n === 1 ? first : second)
            },
        )
        let entry = (await sent)!
        expect(entry.error).toBe(first)
        expect(await store.retry(entry)).toBe(false)
        expect(entry.error).toBe(second)
        expect(store.failed[0]!.error).toBe(second)
        expect(seen).toBe(second)
    })

    it("retryAll retries a snapshot of the current failed list", async () => {
        let { a, b, store } = setup()
        let { sent: sentA } = store.run(
            "item.rename",
            () => {
                a.title = "NewA"
            },
            failThen(() => Promise.resolve()),
        )
        let { sent: sentB } = store.run(
            "item.recolor",
            () => {
                b.color = "blue"
            },
            failThen(() => Promise.resolve()),
        )
        await sentA
        await sentB
        expect(store.failed).toHaveLength(2)
        expect(await store.retryAll()).toEqual([true, true])
        expect(store.failed).toEqual([])
        expect(a.title).toBe("NewA")
        expect(b.color).toBe("blue")
    })

    it("discard applies the inverse patch and emits discarded", async () => {
        let { a, store, events } = setup()
        let { sent } = store.run(
            "item.rename",
            () => {
                a.title = "New"
            },
            () => Promise.reject(new Error("net")),
        )
        let entry = (await sent)!
        expect(store.discard(entry)).toBe(true)
        expect(a.title).toBe("Old")
        expect(store.failed).toEqual([])
        expect(events.map((e) => e.what)).toEqual(["failed", "discarded"])
        expect(store.discard(entry)).toBe(false)
        expect(a.title).toBe("Old")
        expect(events.map((e) => e.what)).toEqual(["failed", "discarded"])
    })

    it("discard restores only the fields that action changed", async () => {
        let { a, store } = setup()
        let { sent: renameSent } = store.run(
            "item.rename",
            () => {
                a.title = "New"
            },
            () => Promise.reject(new Error("net")),
        )
        store.run(
            "item.recolor",
            () => {
                a.color = "blue"
            },
            () => Promise.resolve(),
        )
        let rename = (await renameSent)!
        expect(a).toEqual({ id: "a", title: "New", color: "blue" })
        store.discard(rename)
        expect(a).toEqual({ id: "a", title: "Old", color: "blue" })
        expect(store.failed).toEqual([])
    })

    it("discard restores order without clobbering later item edits", async () => {
        let { a, b, model, store } = setup()
        let { sent } = store.run(
            "item.reorder",
            () => {
                model.order = ["b", "a"]
            },
            () => Promise.reject(new Error("net")),
        )
        store.run(
            "item.recolor",
            () => {
                a.color = "blue"
                b.color = "yellow"
            },
            () => Promise.resolve(),
        )
        let reorder = (await sent)!
        expect(model.order).toEqual(["b", "a"])
        store.discard(reorder)
        expect(model.order).toEqual(["a", "b"])
        expect(a.color).toBe("blue")
        expect(b.color).toBe("yellow")
    })

    it("isUnsynced is true for a failed target id including while retrying", async () => {
        let { a, b, store } = setup()
        let pending = deferred()
        let n = 0
        let send = () => {
            n += 1
            if (n === 1) return Promise.reject(new Error("net"))
            return pending.promise
        }
        let { sent } = store.run(
            "item.rename",
            () => {
                a.title = "New"
            },
            send,
        )
        await sent
        expect(store.isUnsynced("items", "a")).toBe(true)
        expect(store.isUnsynced("items", "b")).toBe(false)
        expect(store.isUnsynced("order", "__order")).toBe(false)
        let retrying = store.retry(store.failed[0]!)
        expect(store.failed[0]!.state).toBe("retrying")
        expect(store.isUnsynced("items", "a")).toBe(true)
        pending.resolve()
        expect(await retrying).toBe(true)
        expect(store.isUnsynced("items", "a")).toBe(false)
    })

    it("discard while retrying returns false and does not apply the patch", async () => {
        let { a, store, events } = setup()
        let pending = deferred()
        let n = 0
        let send = () => {
            n += 1
            if (n === 1) return Promise.reject(new Error("net"))
            return pending.promise
        }
        let { sent } = store.run(
            "item.rename",
            () => {
                a.title = "New"
            },
            send,
        )
        let entry = (await sent)!
        let retrying = store.retry(entry)
        expect(entry.state).toBe("retrying")
        expect(store.discard(entry)).toBe(false)
        expect(a.title).toBe("New")
        expect(store.failed).toEqual([entry])
        expect(events.map((e) => e.what)).toEqual(["failed", "retrying", "discard-blocked"])
        pending.resolve()
        expect(await retrying).toBe(true)
        expect(a.title).toBe("New")
        expect(store.failed).toEqual([])
    })

    it("run registers a failed entry when send throws synchronously", async () => {
        let { a, store, events } = setup()
        let { result, sent } = store.run(
            "item.rename",
            () => {
                a.title = "New"
                return a.title
            },
            () => {
                throw new Error("sync")
            },
        )
        expect(result).toBe("New")
        expect(a.title).toBe("New")
        let entry = await sent
        expect(entry?.kind).toBe("item.rename")
        expect(store.failed).toEqual([entry])
        expect(events.map((e) => e.what)).toEqual(["failed"])
    })

    it("retry treats a synchronous send throw as failure", async () => {
        let { a, store, events } = setup()
        let n = 0
        let send = () => {
            n += 1
            if (n === 1) return Promise.reject(new Error("net"))
            throw new Error("sync")
        }
        let { sent } = store.run(
            "item.rename",
            () => {
                a.title = "New"
            },
            send,
        )
        let entry = (await sent)!
        expect(await store.retry(entry)).toBe(false)
        expect(entry.state).toBe("failed")
        expect(entry.attempts).toBe(2)
        expect(store.failed).toEqual([entry])
        expect(a.title).toBe("New")
        expect(events.map((e) => e.what)).toEqual(["failed", "retrying", "failed-again"])
    })

    it("run onFail rollback applies the inverse and does not register", async () => {
        let { a, store, events } = setup()
        let { result, sent } = store.run(
            "item.rename",
            () => {
                a.title = "New"
                return a.title
            },
            () => Promise.reject(new Error("net")),
            { onFail: "rollback" },
        )
        expect(result).toBe("New")
        let entry = await sent
        expect(entry?.kind).toBe("item.rename")
        expect(a.title).toBe("Old")
        expect(store.failed).toEqual([])
        expect(events.map((e) => e.what)).toEqual(["rolled-back"])
    })

    it("onChange unsubscribes", async () => {
        let { a, store, events } = setup()
        let extra: string[] = []
        let stop = store.onChange((what) => {
            extra.push(what)
        })
        let { sent } = store.run(
            "item.rename",
            () => {
                a.title = "New"
            },
            () => Promise.reject(new Error("net")),
        )
        await sent
        stop()
        store.discard(store.failed[0]!)
        expect(extra).toEqual(["failed"])
        expect(events.map((e) => e.what)).toEqual(["failed", "discarded"])
    })
})
