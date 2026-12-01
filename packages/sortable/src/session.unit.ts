// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest"
import { computeAutoScrollDelta, computeAutoScrollDeltaX } from "./auto-scroll-geometry"
import { HOLD_ACTIVATION, SORTABLE_FEEL, type SortableFeel } from "./feel"
import { createSortableSession, findScrollParent } from "./session"
import type { SortableAxis } from "./geometry"

function fakeEl(start: number, size: number, axis: SortableAxis = "y"): HTMLElement {
    let el = document.createElement("div")
    vi.spyOn(el, "getBoundingClientRect").mockReturnValue({
        top: axis === "y" ? start : 0,
        bottom: axis === "y" ? start + size : size,
        left: axis === "x" ? start : 0,
        right: axis === "x" ? start + size : size,
        width: axis === "x" ? size : 100,
        height: axis === "y" ? size : 40,
        x: axis === "x" ? start : 0,
        y: axis === "y" ? start : 0,
        toJSON: () => ({}),
    } as DOMRect)
    return el
}

function pointer(type: string, clientX: number, clientY: number, pointerId = 1): PointerEvent {
    return new PointerEvent(type, {
        clientX,
        clientY,
        bubbles: true,
        pointerId,
        button: 0,
        pointerType: "mouse",
    })
}

function moveTo(clientX: number, clientY: number): void {
    document.dispatchEvent(pointer("pointermove", clientX, clientY))
}

function upAt(clientX: number, clientY: number): void {
    document.dispatchEvent(pointer("pointerup", clientX, clientY))
}

function makeViewport(
    axis: SortableAxis,
    opts?: { start?: number; client?: number; scrollSize?: number; scroll?: number },
) {
    let start = opts?.start ?? 100
    let client = opts?.client ?? 160
    let scrollSize = opts?.scrollSize ?? 800
    let scroll = opts?.scroll ?? 0
    let vp = document.createElement("div")
    vi.spyOn(vp, "getBoundingClientRect").mockReturnValue({
        top: axis === "y" ? start : 0,
        bottom: axis === "y" ? start + client : 40,
        left: axis === "x" ? start : 0,
        right: axis === "x" ? start + client : 200,
        width: axis === "x" ? client : 200,
        height: axis === "y" ? client : 40,
        x: axis === "x" ? start : 0,
        y: axis === "y" ? start : 0,
        toJSON: () => ({}),
    } as DOMRect)
    if (axis === "y") {
        Object.defineProperty(vp, "clientHeight", { configurable: true, get: () => client })
        Object.defineProperty(vp, "scrollHeight", { configurable: true, get: () => scrollSize })
        Object.defineProperty(vp, "scrollTop", {
            configurable: true,
            get: () => scroll,
            set: (v: number) => {
                scroll = Math.max(0, Math.min(v, Math.max(0, scrollSize - client)))
            },
        })
    } else {
        Object.defineProperty(vp, "clientWidth", { configurable: true, get: () => client })
        Object.defineProperty(vp, "scrollWidth", { configurable: true, get: () => scrollSize })
        Object.defineProperty(vp, "scrollLeft", {
            configurable: true,
            get: () => scroll,
            set: (v: number) => {
                scroll = Math.max(0, Math.min(v, Math.max(0, scrollSize - client)))
            },
        })
    }
    return {
        vp,
        getScroll: () => scroll,
    }
}

function mockRaf() {
    let queued: FrameRequestCallback[] = []
    let orig = globalThis.requestAnimationFrame
    globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => {
        queued.push(cb)
        return queued.length
    }) as typeof requestAnimationFrame
    return {
        flush(n = 1) {
            for (let i = 0; i < n; i++) {
                let cb = queued.shift()
                if (cb) cb(performance.now())
            }
        },
        restore() {
            globalThis.requestAnimationFrame = orig
        },
    }
}

let sessions: Array<ReturnType<typeof createSortableSession<string>>> = []
let rafRestore: (() => void) | null = null

afterEach(() => {
    for (let s of sessions) s.cancel()
    sessions = []
    vi.useRealTimers()
    rafRestore?.()
    rafRestore = null
    document.body.replaceChildren()
})

function setup(opts?: {
    items?: string[]
    axis?: SortableAxis
    activation?: typeof HOLD_ACTIVATION
    getItemSize?: () => number
    getViewport?: () => HTMLElement | null
    canDragKey?: (key: string | number) => boolean
    onDragEnd?: (reason: "pointerup" | "cancel") => void
    onReorder?: (items: string[]) => void
    onAutoScroll?: (delta: number, viewport: HTMLElement) => void
    reducedMotion?: () => boolean
    feel?: Partial<SortableFeel>
    handleSelector?: string
    keyboard?: boolean
    clampToItems?: boolean
    announce?:
        | false
        | {
              speak?: (text: string) => void
              pickedUp?: (position: number, total: number, key: string | number) => string
              moved?: (position: number, total: number, key: string | number) => string
              dropped?: (position: number, total: number, key: string | number) => string
              cancelled?: (position: number, total: number, key: string | number) => string
          }
}) {
    let items = opts?.items ?? ["a", "b", "c"]
    let onReorder = vi.fn(opts?.onReorder)
    let session = createSortableSession({
        axis: opts?.axis ?? "y",
        getItems: () => items,
        getKey: (it) => it,
        onReorder,
        getItemSize: opts?.getItemSize,
        getViewport: opts?.getViewport,
        activation: opts?.activation,
        canDragKey: opts?.canDragKey,
        onDragEnd: opts?.onDragEnd,
        onAutoScroll: opts?.onAutoScroll,
        reducedMotion: opts?.reducedMotion,
        feel: opts?.feel,
        handleSelector: opts?.handleSelector,
        keyboard: opts?.keyboard,
        clampToItems: opts?.clampToItems,
        announce: opts?.announce,
    })
    sessions.push(session)
    return { session, onReorder, items }
}

function registerKeys(
    session: ReturnType<typeof createSortableSession<string>>,
    keys: string[],
    size = 40,
    axis: SortableAxis = "y",
) {
    return keys.map((key, i) => session.registerItem(fakeEl(i * size, size, axis), key))
}

function mountFocusable(
    session: ReturnType<typeof createSortableSession<string>>,
    keys: string[],
    size = 40,
    axis: SortableAxis = "y",
): Map<string, HTMLElement> {
    let nodes = new Map<string, HTMLElement>()
    for (let i = 0; i < keys.length; i++) {
        let key = keys[i]!
        let el = fakeEl(i * size, size, axis)
        el.tabIndex = 0
        document.body.append(el)
        session.registerItem(el, key)
        nodes.set(key, el)
    }
    return nodes
}

function liveText(): string | null {
    return document.querySelector("[aria-live='polite']")?.textContent ?? null
}

function press(el: HTMLElement, key: string, init?: KeyboardEventInit): KeyboardEvent {
    el.focus()
    let ev = new KeyboardEvent("keydown", {
        key,
        bubbles: true,
        cancelable: true,
        ...init,
    })
    el.dispatchEvent(ev)
    return ev
}

describe("createSortableSession", () => {
    it("pointerDown + move below threshold stays inactive and does not reorder on up", () => {
        let { session, onReorder } = setup()
        registerKeys(session, ["a", "b", "c"])

        session.pointerDown("a", pointer("pointerdown", 0, 20))
        moveTo(0, 28)
        expect(session.isActive).toBe(false)
        expect(session.draggingKey).toBeNull()
        upAt(0, 28)
        expect(onReorder).not.toHaveBeenCalled()
    })

    it("activate becomes active immediately without dispatching pointermove", () => {
        let { session } = setup()
        registerKeys(session, ["a", "b", "c"])
        let moves = 0
        let onMove = () => {
            moves += 1
        }
        document.addEventListener("pointermove", onMove)
        try {
            session.activate("a", 0, 20)
            expect(session.isActive).toBe(true)
            expect(session.draggingKey).toBe("a")
            expect(moves).toBe(0)
        } finally {
            document.removeEventListener("pointermove", onMove)
        }
    })

    it("pointerDown + move past moveThresholdPx along the axis activates and sets draggingKey", () => {
        let { session } = setup()
        registerKeys(session, ["a", "b", "c"])
        let ticks = 0
        session.subscribe(() => {
            ticks += 1
        })

        session.pointerDown("a", pointer("pointerdown", 0, 20))
        expect(ticks).toBe(0)
        moveTo(0, 35)
        expect(session.isActive).toBe(true)
        expect(session.draggingKey).toBe("a")
        expect(session.liftScale).toBe(SORTABLE_FEEL.liftScale)
        expect(session.liftScale).toBe(1.05)
        expect(ticks).toBeGreaterThan(0)
    })

    it("onReorder receives moveItem of the full getItems() array including unregistered keys", () => {
        let { session, onReorder } = setup({ items: ["a", "b", "c", "d"], getItemSize: () => 40 })
        registerKeys(session, ["a", "b"])

        session.pointerDown("a", pointer("pointerdown", 0, 20))
        moveTo(0, 150)
        upAt(0, 150)

        expect(onReorder).toHaveBeenCalledTimes(1)
        expect(onReorder.mock.calls[0]![0]).toEqual(["b", "c", "d", "a"])
    })

    it("destroy of a non-dragged registered node during an active drag does not cancel", () => {
        let { session } = setup()
        let regs = registerKeys(session, ["a", "b", "c"])

        session.pointerDown("a", pointer("pointerdown", 0, 20))
        moveTo(0, 35)
        expect(session.isActive).toBe(true)

        regs[1]!.destroy()
        expect(session.isActive).toBe(true)
        expect(session.draggingKey).toBe("a")
    })

    it("destroy of the dragged node does not cancel; pointerup still ends the gesture", () => {
        let { session, onReorder } = setup()
        let regs = registerKeys(session, ["a", "b", "c"])

        session.pointerDown("a", pointer("pointerdown", 0, 20))
        moveTo(0, 35)
        expect(session.isActive).toBe(true)

        regs[0]!.destroy()
        expect(session.isActive).toBe(true)
        expect(session.draggingKey).toBe("a")

        upAt(0, 35)
        expect(session.isActive).toBe(false)
        expect(session.draggingKey).toBeNull()
        expect(onReorder).not.toHaveBeenCalled()
    })

    it("HOLD_ACTIVATION: move 5px before 200ms never activates", () => {
        vi.useFakeTimers()
        let { session, onReorder } = setup({ activation: HOLD_ACTIVATION })
        registerKeys(session, ["a", "b", "c"])

        session.pointerDown("a", pointer("pointerdown", 0, 20))
        moveTo(0, 25)
        vi.advanceTimersByTime(200)
        expect(session.isActive).toBe(false)
        expect(session.draggingKey).toBeNull()

        moveTo(0, 50)
        expect(session.isActive).toBe(false)
        upAt(0, 50)
        expect(onReorder).not.toHaveBeenCalled()
    })

    it("HOLD: cancel during delay never becomes active and does not reorder", () => {
        vi.useFakeTimers()
        let { session, onReorder } = setup({ activation: HOLD_ACTIVATION })
        registerKeys(session, ["a", "b", "c"])

        session.pointerDown("a", pointer("pointerdown", 0, 20))
        expect(session.isActive).toBe(false)
        session.cancel()
        vi.advanceTimersByTime(200)
        expect(session.isActive).toBe(false)
        expect(session.draggingKey).toBeNull()

        moveTo(0, 100)
        upAt(0, 100)
        expect(onReorder).not.toHaveBeenCalled()
    })

    it("HOLD: becomeActive re-checks canDragKey", () => {
        vi.useFakeTimers()
        let allow = true
        let { session, onReorder } = setup({
            activation: HOLD_ACTIVATION,
            canDragKey: () => allow,
        })
        registerKeys(session, ["a", "b", "c"])

        session.pointerDown("a", pointer("pointerdown", 0, 20))
        allow = false
        vi.advanceTimersByTime(200)
        expect(session.isActive).toBe(false)
        expect(session.draggingKey).toBeNull()

        moveTo(0, 100)
        upAt(0, 100)
        expect(onReorder).not.toHaveBeenCalled()
    })

    it("HOLD: becomeActive setPointerCapture on the pointerdown target", () => {
        vi.useFakeTimers()
        let { session } = setup({ activation: HOLD_ACTIVATION })
        registerKeys(session, ["a", "b", "c"])

        let target = document.createElement("div")
        document.body.appendChild(target)
        let capture = vi.fn()
        target.setPointerCapture = capture

        let ev = pointer("pointerdown", 0, 20)
        Object.defineProperty(ev, "target", { configurable: true, value: target })
        session.pointerDown("a", ev)
        expect(capture).not.toHaveBeenCalled()

        vi.advanceTimersByTime(200)
        expect(session.isActive).toBe(true)
        expect(capture).toHaveBeenCalledWith(1)

        target.remove()
    })

    it("getOffset follows pointer delta for the active key and shifts siblings by one item size", () => {
        let { session } = setup({ getItemSize: () => 40 })
        registerKeys(session, ["a", "b", "c"])

        session.pointerDown("a", pointer("pointerdown", 0, 20))
        moveTo(0, 70)
        expect(session.isActive).toBe(true)
        expect(session.getOffset("a")).toBe(50)
        expect(session.getOffset("b")).toBe(-40)
        expect(session.getOffset("c")).toBe(0)
    })

    it("onDragEnd fires pointerup after drop and cancel only when a drag was active", () => {
        let onDragEnd = vi.fn()
        let { session } = setup({ onDragEnd })
        registerKeys(session, ["a", "b", "c"])
        session.pointerDown("a", pointer("pointerdown", 0, 20))
        upAt(0, 20)
        expect(onDragEnd).not.toHaveBeenCalled()

        session.pointerDown("a", pointer("pointerdown", 0, 20))
        moveTo(0, 35)
        session.cancel()
        expect(onDragEnd).toHaveBeenCalledWith("cancel")

        onDragEnd.mockClear()
        session.pointerDown("a", pointer("pointerdown", 0, 20))
        moveTo(0, 35)
        upAt(0, 35)
        expect(onDragEnd).toHaveBeenCalledWith("pointerup")
    })

    it("onReorder throw still resets so a later pointerDown can activate", () => {
        let { session, onReorder } = setup({
            getItemSize: () => 40,
            onReorder: () => {
                throw new Error("reorder failed")
            },
        })
        registerKeys(session, ["a", "b", "c"])

        session.pointerDown("a", pointer("pointerdown", 0, 20))
        moveTo(0, 150)
        let onWindowError = (ev: Event) => {
            ev.preventDefault()
        }
        window.addEventListener("error", onWindowError)
        try {
            upAt(0, 150)
        } catch {
            // host throw may surface from pointerup
        } finally {
            window.removeEventListener("error", onWindowError)
        }
        expect(onReorder).toHaveBeenCalledTimes(1)
        expect(session.isActive).toBe(false)
        expect(session.draggingKey).toBeNull()

        session.pointerDown("a", pointer("pointerdown", 0, 20))
        moveTo(0, 35)
        expect(session.isActive).toBe(true)
        expect(session.draggingKey).toBe("a")
    })

    it("ignores pointermove and pointerup from a foreign pointerId", () => {
        let { session } = setup({ getItemSize: () => 40 })
        registerKeys(session, ["a", "b", "c"])

        session.pointerDown("a", pointer("pointerdown", 0, 20))
        moveTo(0, 70)
        expect(session.isActive).toBe(true)
        let offsetA = session.getOffset("a")
        let insert = session.insertIndex
        expect(offsetA).toBe(50)
        expect(insert).not.toBeNull()

        document.dispatchEvent(pointer("pointermove", 0, 150, 2))
        expect(session.getOffset("a")).toBe(offsetA)
        expect(session.insertIndex).toBe(insert)

        document.dispatchEvent(pointer("pointerup", 0, 150, 2))
        expect(session.isActive).toBe(true)
        expect(session.draggingKey).toBe("a")
        expect(session.getOffset("a")).toBe(offsetA)

        upAt(0, 70)
        expect(session.isActive).toBe(false)
        expect(session.draggingKey).toBeNull()
    })

    it("Space on a focused registered item lifts without onReorder; Enter does the same", () => {
        let { session, onReorder } = setup({ items: ["a", "b", "c", "d"] })
        let nodes = mountFocusable(session, ["a", "b", "c", "d"])
        press(nodes.get("a")!, " ")
        expect(session.isActive).toBe(true)
        expect(session.draggingKey).toBe("a")
        expect(onReorder).not.toHaveBeenCalled()
        session.cancel()

        let { session: enterSession, onReorder: enterReorder } = setup({ items: ["a", "b", "c", "d"] })
        let enterNodes = mountFocusable(enterSession, ["a", "b", "c", "d"])
        press(enterNodes.get("a")!, "Enter")
        expect(enterSession.isActive).toBe(true)
        expect(enterSession.draggingKey).toBe("a")
        expect(enterReorder).not.toHaveBeenCalled()
    })

    it("Space, ArrowDown, Space reorders a after b", () => {
        let onDragEnd = vi.fn()
        let { session, onReorder } = setup({ items: ["a", "b", "c", "d"], onDragEnd })
        let nodes = mountFocusable(session, ["a", "b", "c", "d"])
        press(nodes.get("a")!, " ")
        press(nodes.get("a")!, "ArrowDown")
        press(nodes.get("a")!, " ")
        expect(onReorder).toHaveBeenCalledTimes(1)
        expect(onReorder.mock.calls[0]![0]).toEqual(["b", "a", "c", "d"])
        expect(onDragEnd).toHaveBeenCalledWith("pointerup")
        expect(session.isActive).toBe(false)
    })

    it("Space, three ArrowDown, Space moves a to the end", () => {
        let { session, onReorder } = setup({ items: ["a", "b", "c", "d"] })
        let nodes = mountFocusable(session, ["a", "b", "c", "d"])
        press(nodes.get("a")!, " ")
        press(nodes.get("a")!, "ArrowDown")
        press(nodes.get("a")!, "ArrowDown")
        press(nodes.get("a")!, "ArrowDown")
        press(nodes.get("a")!, " ")
        expect(onReorder.mock.calls[0]![0]).toEqual(["b", "c", "d", "a"])
    })

    it("announces keyboard pickup, move, drop, and cancel", () => {
        let { session } = setup({ items: ["a", "b", "c", "d"] })
        let nodes = mountFocusable(session, ["a", "b", "c", "d"])
        press(nodes.get("a")!, " ")
        expect(liveText()).toBe("Picked up, position 1 of 4")
        expect(document.querySelector("[aria-live='polite']")?.getAttribute("aria-atomic")).toBe("true")
        press(nodes.get("a")!, "ArrowDown")
        expect(liveText()).toBe("Moved to position 2 of 4")
        press(nodes.get("a")!, " ")
        expect(liveText()).toBe("Dropped, position 2 of 4")
        press(nodes.get("c")!, " ")
        expect(liveText()).toBe("Picked up, position 3 of 4")
        press(nodes.get("c")!, "Escape")
        expect(liveText()).toBe("Cancelled")
    })

    it("announces cancel when keyboard focus leaves the grabbed item", () => {
        let { session } = setup({ items: ["a", "b", "c", "d"] })
        let nodes = mountFocusable(session, ["a", "b", "c", "d"])
        press(nodes.get("a")!, " ")
        let outside = document.createElement("button")
        document.body.append(outside)
        nodes.get("a")!.dispatchEvent(new FocusEvent("focusout", { bubbles: true, relatedTarget: outside }))
        expect(liveText()).toBe("Cancelled")
    })

    it("does not announce a pointer drag", () => {
        let { session } = setup({ items: ["a", "b", "c", "d"] })
        registerKeys(session, ["a", "b", "c", "d"])
        session.activate("a", 0, 20)
        session.cancel()
        expect(document.querySelector("[aria-live='polite']")?.textContent).toBe("")
    })

    it("creates an empty live region when the first item is registered", () => {
        let { session } = setup({ items: ["a", "b"] })
        expect(document.querySelector("[aria-live='polite']")).toBeNull()
        registerKeys(session, ["a"])
        let region = document.querySelector("[aria-live='polite']")
        expect(region).toBeInstanceOf(HTMLElement)
        expect(region?.textContent).toBe("")
        expect(region?.getAttribute("aria-atomic")).toBe("true")
    })

    it("passes the item key to announce text after drop and cancel", () => {
        let seen: Array<string | number | undefined> = []
        let line = (position: number, total: number, key: string | number): string => {
            seen.push(key)
            return `${key} ${position}/${total}`
        }
        let { session } = setup({
            items: ["a", "b", "c", "d"],
            announce: {
                pickedUp: line,
                moved: line,
                dropped: line,
                cancelled: line,
            },
        })
        let nodes = mountFocusable(session, ["a", "b", "c", "d"])
        press(nodes.get("a")!, " ")
        press(nodes.get("a")!, "ArrowDown")
        press(nodes.get("a")!, " ")
        press(nodes.get("c")!, " ")
        press(nodes.get("c")!, "Escape")
        expect(seen).toEqual(["a", "a", "a", "c", "c"])
    })

    it("uses host announce text and speak instead of the live region", () => {
        let spoken: string[] = []
        let { session } = setup({
            items: ["a", "b", "c", "d"],
            announce: {
                pickedUp: (position, total) => `lift ${position}/${total}`,
                moved: (position, total) => `shift ${position}/${total}`,
                speak: (text) => {
                    spoken.push(text)
                },
            },
        })
        let nodes = mountFocusable(session, ["a", "b", "c", "d"])
        press(nodes.get("a")!, " ")
        press(nodes.get("a")!, "ArrowDown")
        expect(spoken).toEqual(["lift 1/4", "shift 2/4"])
        expect(document.querySelector("[aria-live='polite']")).toBeNull()
    })

    it("skips announcements when announce is false", () => {
        let { session } = setup({ items: ["a", "b"], announce: false })
        let nodes = mountFocusable(session, ["a", "b"])
        press(nodes.get("a")!, " ")
        press(nodes.get("a")!, "ArrowDown")
        expect(document.querySelector("[aria-live='polite']")).toBeNull()
    })

    it("Escape cancels a keyboard grab without onReorder", () => {
        let onDragEnd = vi.fn()
        let { session, onReorder } = setup({ items: ["a", "b", "c", "d"], onDragEnd })
        let nodes = mountFocusable(session, ["a", "b", "c", "d"])
        press(nodes.get("a")!, " ")
        press(nodes.get("a")!, "Escape")
        expect(onReorder).not.toHaveBeenCalled()
        expect(onDragEnd).toHaveBeenCalledWith("cancel")
        expect(session.isActive).toBe(false)
    })

    it("focusout outside the grabbed node cancels; focusout onto a child does not", () => {
        let onDragEnd = vi.fn()
        let { session, onReorder } = setup({ items: ["a", "b", "c", "d"], onDragEnd })
        let nodes = mountFocusable(session, ["a", "b", "c", "d"])
        let a = nodes.get("a")!
        let child = document.createElement("span")
        child.tabIndex = 0
        a.append(child)
        press(a, " ")
        expect(session.isActive).toBe(true)
        a.dispatchEvent(new FocusEvent("focusout", { bubbles: true, relatedTarget: child }))
        expect(session.isActive).toBe(true)
        let outside = document.createElement("div")
        outside.tabIndex = 0
        document.body.append(outside)
        a.dispatchEvent(new FocusEvent("focusout", { bubbles: true, relatedTarget: outside }))
        expect(onReorder).not.toHaveBeenCalled()
        expect(onDragEnd).toHaveBeenCalledWith("cancel")
        expect(session.isActive).toBe(false)
    })

    it("pointer preview ignores arrows; Escape cancels", () => {
        let onDragEnd = vi.fn()
        let { session, onReorder } = setup({ items: ["a", "b", "c", "d"], onDragEnd })
        mountFocusable(session, ["a", "b", "c", "d"])
        session.activate("a", 0, 20)
        let insert = session.insertIndex
        expect(session.isActive).toBe(true)
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true }))
        expect(session.insertIndex).toBe(insert)
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }))
        expect(onReorder).not.toHaveBeenCalled()
        expect(onDragEnd).toHaveBeenCalledWith("cancel")
        expect(session.isActive).toBe(false)
    })

    it("HOLD pending Escape never becomes active and does not onDragEnd", () => {
        vi.useFakeTimers()
        let onDragEnd = vi.fn()
        let { session, onReorder } = setup({
            items: ["a", "b", "c", "d"],
            activation: HOLD_ACTIVATION,
            onDragEnd,
        })
        mountFocusable(session, ["a", "b", "c", "d"])
        session.pointerDown("a", pointer("pointerdown", 0, 20))
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }))
        expect(session.isActive).toBe(false)
        expect(onReorder).not.toHaveBeenCalled()
        expect(onDragEnd).not.toHaveBeenCalled()
    })

    it("Space on an input child does not grab; after grab, Space on an input child does not drop; Escape still cancels", () => {
        let onDragEnd = vi.fn()
        let { session, onReorder } = setup({ items: ["a", "b", "c", "d"], onDragEnd })
        let nodes = mountFocusable(session, ["a", "b", "c", "d"])
        let a = nodes.get("a")!
        let input = document.createElement("input")
        a.append(input)
        press(input, " ")
        expect(session.isActive).toBe(false)
        press(a, " ")
        expect(session.isActive).toBe(true)
        press(input, " ")
        expect(session.isActive).toBe(true)
        expect(onReorder).not.toHaveBeenCalled()
        press(input, "Escape")
        expect(onDragEnd).toHaveBeenCalledWith("cancel")
        expect(session.isActive).toBe(false)
    })

    it("Enter on a button inside a row does not grab", () => {
        let { session } = setup({ items: ["a", "b", "c", "d"] })
        let nodes = mountFocusable(session, ["a", "b", "c", "d"])
        let button = document.createElement("button")
        button.type = "button"
        nodes.get("a")!.append(button)
        let ev = press(button, "Enter")
        expect(session.draggingKey).toBeNull()
        expect(ev.defaultPrevented).toBe(false)
    })

    it("Enter that is already prevented does not grab the row", () => {
        let { session } = setup({ items: ["a", "b", "c", "d"] })
        let nodes = mountFocusable(session, ["a", "b", "c", "d"])
        let row = nodes.get("a")!
        row.addEventListener("keydown", (event) => {
            event.preventDefault()
        })
        let ev = press(row, "Enter")
        expect(session.draggingKey).toBeNull()
        expect(ev.defaultPrevented).toBe(true)
    })

    it("Enter on a matching handle grabs, and a different control does not", () => {
        let { session } = setup({ items: ["a", "b", "c", "d"], handleSelector: "[data-handle]" })
        let nodes = mountFocusable(session, ["a", "b", "c", "d"])
        let handle = document.createElement("button")
        handle.type = "button"
        handle.setAttribute("data-handle", "")
        let other = document.createElement("button")
        other.type = "button"
        nodes.get("a")!.append(handle, other)
        let skipped = press(other, "Enter")
        expect(session.draggingKey).toBeNull()
        expect(skipped.defaultPrevented).toBe(false)
        press(handle, "Enter")
        expect(session.draggingKey).toBe("a")
    })

    it("canDragKey false refuses Space grab", () => {
        let { session } = setup({ items: ["a", "b", "c", "d"], canDragKey: () => false })
        let nodes = mountFocusable(session, ["a", "b", "c", "d"])
        press(nodes.get("a")!, " ")
        expect(session.isActive).toBe(false)
    })

    it("keyboard getOffset on the active key is the start delta toward the destination", () => {
        let { session } = setup({ items: ["a", "b", "c", "d"], getItemSize: () => 40 })
        let nodes = mountFocusable(session, ["a", "b", "c", "d"])
        press(nodes.get("a")!, " ")
        press(nodes.get("a")!, "ArrowDown")
        expect(session.getOffset("a")).toBe(40)
        expect(session.getOffset("b")).toBe(-40)
    })

    it("ctrlKey Space does not grab", () => {
        let { session } = setup({ items: ["a", "b", "c", "d"] })
        let nodes = mountFocusable(session, ["a", "b", "c", "d"])
        press(nodes.get("a")!, " ", { ctrlKey: true })
        expect(session.isActive).toBe(false)
    })

    it("keydown repeat ArrowDown steps again", () => {
        let { session, onReorder } = setup({ items: ["a", "b", "c", "d"] })
        let nodes = mountFocusable(session, ["a", "b", "c", "d"])
        press(nodes.get("a")!, " ")
        press(nodes.get("a")!, "ArrowDown", { repeat: true })
        press(nodes.get("a")!, "ArrowDown", { repeat: true })
        press(nodes.get("a")!, " ")
        expect(onReorder.mock.calls[0]![0]).toEqual(["b", "c", "a", "d"])
    })

    it("destroying the last registered item during a keyboard grab cancels", () => {
        let onDragEnd = vi.fn()
        let { session } = setup({ items: ["a"], onDragEnd })
        let el = fakeEl(0, 40, "y")
        el.tabIndex = 0
        document.body.append(el)
        let handle = session.registerItem(el, "a")
        press(el, " ")
        expect(session.isActive).toBe(true)
        handle.destroy()
        expect(session.isActive).toBe(false)
        expect(onDragEnd).toHaveBeenCalledWith("cancel")
    })
})

describe("createSortableSession auto-scroll", () => {
    it("Y: pointer in the 60px end zone changes scrollTop on rAF", () => {
        let { vp, getScroll } = makeViewport("y")
        let raf = mockRaf()
        rafRestore = raf.restore
        let { session } = setup({ getViewport: () => vp })
        registerKeys(session, ["a", "b", "c"])

        session.pointerDown("a", pointer("pointerdown", 0, 20))
        moveTo(0, 250)

        let start = getScroll()
        raf.flush(5)
        expect(getScroll()).toBeGreaterThan(start)
    })

    it("X: pointer in the 60px end zone changes scrollLeft on rAF", () => {
        let { vp, getScroll } = makeViewport("x")
        let raf = mockRaf()
        rafRestore = raf.restore
        let { session } = setup({ axis: "x", getViewport: () => vp })
        registerKeys(session, ["a", "b", "c"], 40, "x")

        session.pointerDown("a", pointer("pointerdown", 20, 0))
        moveTo(250, 0)
        raf.flush(1)
        let expectedX = computeAutoScrollDeltaX(250, { left: 100, right: 260 }, 60, 8)
        expect(expectedX).toBeGreaterThan(0)
        expect(getScroll()).toBe(expectedX)
    })

    it("defaults to zone 60 and max step 8", () => {
        let { vp, getScroll } = makeViewport("y")
        let raf = mockRaf()
        rafRestore = raf.restore
        let { session } = setup({ getViewport: () => vp })
        registerKeys(session, ["a", "b", "c"])

        session.pointerDown("a", pointer("pointerdown", 0, 20))
        moveTo(0, 180)
        raf.flush(3)
        expect(getScroll()).toBe(0)

        moveTo(0, 250)
        raf.flush(1)
        let expected = computeAutoScrollDelta(250, { top: 100, bottom: 260 }, 60, 8)
        expect(expected).toBeGreaterThan(0)
        expect(expected).toBeLessThanOrEqual(8)
        expect(getScroll()).toBe(expected)
    })

    it("after auto-scroll, getOverlayOffset is pointer delta only; getOffset includes scrollDelta", () => {
        let { vp, getScroll } = makeViewport("y")
        let raf = mockRaf()
        rafRestore = raf.restore
        let { session } = setup({ getViewport: () => vp, getItemSize: () => 40 })
        registerKeys(session, ["a", "b", "c"])

        session.pointerDown("a", pointer("pointerdown", 0, 20))
        moveTo(0, 250)
        expect(session.isActive).toBe(true)

        let pointerDelta = 230
        expect(session.getOverlayOffset()).toBe(pointerDelta)
        expect(session.getOffset("a")).toBe(pointerDelta)

        raf.flush(1)
        let scrolled = getScroll()
        expect(scrolled).toBeGreaterThan(0)
        expect(session.getOverlayOffset()).toBe(pointerDelta)
        expect(session.getOffset("a")).toBe(pointerDelta + scrolled)
        expect(session.getOffset("b")).toBe(-40)
    })

    it("forwards onAutoScroll from the session after an applied scroll write", () => {
        let { vp, getScroll } = makeViewport("y")
        let raf = mockRaf()
        rafRestore = raf.restore
        let onAutoScroll = vi.fn()
        let { session } = setup({ getViewport: () => vp, onAutoScroll })
        registerKeys(session, ["a", "b", "c"])
        session.pointerDown("a", pointer("pointerdown", 0, 20))
        moveTo(0, 250)
        raf.flush(1)
        expect(getScroll()).toBeGreaterThan(0)
        expect(onAutoScroll).toHaveBeenCalledTimes(1)
        expect(onAutoScroll.mock.calls[0]![0]).toBe(getScroll())
        expect(onAutoScroll.mock.calls[0]![1]).toBe(vp)
    })
})

describe("findScrollParent", () => {
    it("returns null when there is no overflow ancestor", () => {
        let el = document.createElement("div")
        document.body.appendChild(el)
        expect(findScrollParent(el)).toBeNull()
        el.remove()
    })

    it("returns the nearest overflow ancestor when content overflows on Y", () => {
        let parent = document.createElement("div")
        let child = document.createElement("div")
        parent.appendChild(child)
        document.body.appendChild(parent)

        Object.defineProperty(parent, "scrollHeight", { configurable: true, get: () => 400 })
        Object.defineProperty(parent, "clientHeight", { configurable: true, get: () => 100 })
        vi.spyOn(globalThis, "getComputedStyle").mockImplementation((node) => {
            if (node === parent) {
                return { overflowY: "auto" } as CSSStyleDeclaration
            }
            return { overflowY: "visible" } as CSSStyleDeclaration
        })

        try {
            expect(findScrollParent(child)).toBe(parent)
        } finally {
            vi.restoreAllMocks()
            parent.remove()
        }
    })

    it("returns the nearest overflow ancestor when content overflows on X", () => {
        let parent = document.createElement("div")
        let child = document.createElement("div")
        parent.appendChild(child)
        document.body.appendChild(parent)

        Object.defineProperty(parent, "scrollWidth", { configurable: true, get: () => 400 })
        Object.defineProperty(parent, "clientWidth", { configurable: true, get: () => 100 })
        vi.spyOn(globalThis, "getComputedStyle").mockImplementation((node) => {
            if (node === parent) {
                return { overflowX: "auto" } as CSSStyleDeclaration
            }
            return { overflowX: "visible" } as CSSStyleDeclaration
        })

        try {
            expect(findScrollParent(child, "x")).toBe(parent)
        } finally {
            vi.restoreAllMocks()
            parent.remove()
        }
    })
})

describe("createSortableSession reduced-motion feel", () => {
    it("defaults to authored liftScale and sibling transition", () => {
        let { session } = setup()
        expect(session.axis).toBe("y")
        expect(session.liftScale).toBe(1.05)
        expect(session.siblingTransition).toBe("250ms cubic-bezier(0.42, 0, 0.58, 1)")
    })

    it("maps liftScale to 1 and siblingTransition to none while reducedMotion() is true", () => {
        let reduced = true
        let { session } = setup({ reducedMotion: () => reduced })
        expect(session.liftScale).toBe(1)
        expect(session.siblingTransition).toBe("none")
        reduced = false
        expect(session.liftScale).toBe(1.05)
        expect(session.siblingTransition).toBe("250ms cubic-bezier(0.42, 0, 0.58, 1)")
    })

    it("merges partial feel and still zeros lift when reduced", () => {
        let { session } = setup({
            feel: { liftScale: 1.2, siblingMs: 100 },
            reducedMotion: () => true,
        })
        expect(session.liftScale).toBe(1)
        expect(session.siblingTransition).toBe("none")
        let { session: full } = setup({ feel: { liftScale: 1.2, siblingMs: 100 } })
        expect(full.liftScale).toBe(1.2)
        expect(full.siblingTransition).toBe("100ms cubic-bezier(0.42, 0, 0.58, 1)")
    })

    it("exposes axis x when constructed on x", () => {
        let { session } = setup({ axis: "x" })
        expect(session.axis).toBe("x")
    })
})

describe("createSortableSession moveBy", () => {
    it("moves a key by delta in getItems() order and reports the new index", () => {
        let { session, onReorder } = setup({ items: ["a", "b", "c", "d"] })
        expect(session.moveBy("b", 1)).toBe(2)
        expect(onReorder).toHaveBeenCalledTimes(1)
        expect(onReorder.mock.calls[0]![0]).toEqual(["a", "c", "b", "d"])
        expect(session.moveBy("d", -2)).toBe(1)
        expect(onReorder.mock.calls[1]![0]).toEqual(["a", "d", "b", "c"])
    })

    it("clamps to the ends and returns null without onReorder when nothing moves", () => {
        let { session, onReorder } = setup({ items: ["a", "b", "c"] })
        expect(session.moveBy("a", -1)).toBeNull()
        expect(session.moveBy("c", 1)).toBeNull()
        expect(session.moveBy("b", 0)).toBeNull()
        expect(onReorder).not.toHaveBeenCalled()
        expect(session.moveBy("a", 99)).toBe(2)
        expect(onReorder.mock.calls[0]![0]).toEqual(["b", "c", "a"])
    })

    it("returns null for an unknown key, a refused key, and while a drag is active", () => {
        let { session, onReorder } = setup({ items: ["a", "b", "c"], canDragKey: (k) => k !== "b" })
        registerKeys(session, ["a", "b", "c"])
        expect(session.moveBy("zzz", 1)).toBeNull()
        expect(session.moveBy("b", 1)).toBeNull()
        session.activate("a", 0, 20)
        expect(session.moveBy("c", -1)).toBeNull()
        expect(onReorder).not.toHaveBeenCalled()
    })

    it("does not fire onDragEnd: it is not a gesture", () => {
        let onDragEnd = vi.fn()
        let { session } = setup({ onDragEnd })
        session.moveBy("a", 1)
        expect(onDragEnd).not.toHaveBeenCalled()
    })

    it("truncates a fractional delta and rejects NaN and Infinity", () => {
        let { session, onReorder } = setup({ items: ["a", "b", "c", "d"] })
        expect(session.moveBy("a", 1.9)).toBe(1)
        expect(onReorder.mock.calls[0]![0]).toEqual(["b", "a", "c", "d"])
        expect(session.moveBy("d", -1.9)).toBe(2)
        expect(onReorder.mock.calls[1]![0]).toEqual(["a", "b", "d", "c"])
        expect(session.moveBy("b", Number.NaN)).toBeNull()
        expect(session.moveBy("b", Number.POSITIVE_INFINITY)).toBeNull()
        expect(session.moveBy("b", Number.NEGATIVE_INFINITY)).toBeNull()
        expect(session.moveBy("b", 0.4)).toBeNull()
        expect(onReorder).toHaveBeenCalledTimes(2)
    })

    it("onReorder keeps neighbors that canDragKey refuses", () => {
        let { session, onReorder } = setup({ items: ["a", "b", "c"], canDragKey: (k) => k !== "c" })
        expect(session.moveBy("a", 1)).toBe(1)
        expect(onReorder.mock.calls[0]![0]).toEqual(["b", "a", "c"])
    })
})

describe("createSortableSession keyboard: false", () => {
    it("Space and Enter on a focused registered item do not grab, and no live region is mounted", () => {
        let { session, onReorder } = setup({ items: ["a", "b", "c"], keyboard: false })
        let nodes = mountFocusable(session, ["a", "b", "c"])
        let ev = press(nodes.get("a")!, " ")
        expect(ev.defaultPrevented).toBe(false)
        press(nodes.get("a")!, "Enter")
        press(nodes.get("a")!, "ArrowDown")
        expect(session.isActive).toBe(false)
        expect(onReorder).not.toHaveBeenCalled()
        expect(document.querySelector("[aria-live]")).toBeNull()
    })

    it("pointer drags and moveBy still work", () => {
        let { session, onReorder } = setup({ items: ["a", "b", "c"], keyboard: false, getItemSize: () => 40 })
        registerKeys(session, ["a", "b", "c"])
        session.pointerDown("a", pointer("pointerdown", 0, 20))
        moveTo(0, 70)
        expect(session.isActive).toBe(true)
        upAt(0, 70)
        expect(onReorder.mock.calls[0]![0]).toEqual(["b", "a", "c"])
        expect(session.moveBy("c", -1)).toBe(1)
    })

    it("destroying the last registered item during a pointer drag cancels", () => {
        let onDragEnd = vi.fn()
        let { session, onReorder } = setup({ keyboard: false, onDragEnd, getItemSize: () => 40 })
        let regs = registerKeys(session, ["a", "b", "c"])
        session.pointerDown("a", pointer("pointerdown", 0, 20))
        moveTo(0, 70)
        expect(session.isActive).toBe(true)
        for (let handle of regs) handle.destroy()
        expect(session.isActive).toBe(false)
        expect(onDragEnd).toHaveBeenCalledWith("cancel")
        expect(onReorder).not.toHaveBeenCalled()
        upAt(0, 70)
        expect(onReorder).not.toHaveBeenCalled()
    })

    it("Escape cancels a pointer drag, and Space still does not grab", () => {
        let onDragEnd = vi.fn()
        let { session, onReorder } = setup({
            items: ["a", "b", "c"],
            keyboard: false,
            onDragEnd,
            getItemSize: () => 40,
        })
        let nodes = mountFocusable(session, ["a", "b", "c"])
        session.pointerDown("a", pointer("pointerdown", 0, 20))
        moveTo(0, 70)
        expect(session.isActive).toBe(true)
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }))
        expect(session.isActive).toBe(false)
        expect(onReorder).not.toHaveBeenCalled()
        expect(onDragEnd).toHaveBeenCalledWith("cancel")
        press(nodes.get("a")!, " ")
        expect(session.isActive).toBe(false)
    })
})

describe("createSortableSession clampToItems", () => {
    it("clamps the active item's offset and the overlay offset to the span of the items", () => {
        let { session } = setup({ clampToItems: true, getItemSize: () => 40 })
        registerKeys(session, ["a", "b", "c"])
        session.pointerDown("b", pointer("pointerdown", 0, 60))
        moveTo(0, 600)
        expect(session.getOffset("b")).toBe(40)
        expect(session.getOverlayOffset()).toBe(40)
        moveTo(0, -600)
        expect(session.getOffset("b")).toBe(-40)
        expect(session.getOverlayOffset()).toBe(-40)
        moveTo(0, 70)
        expect(session.getOffset("b")).toBe(10)
    })

    it("is off by default: the offset follows the pointer past the last item", () => {
        let { session } = setup({ getItemSize: () => 40 })
        registerKeys(session, ["a", "b", "c"])
        session.pointerDown("b", pointer("pointerdown", 0, 60))
        moveTo(0, 600)
        expect(session.getOffset("b")).toBe(540)
        expect(session.getOverlayOffset()).toBe(540)
    })

    it("clamps using each row's own start and end when heights differ", () => {
        let { session } = setup({ clampToItems: true, items: ["a", "b", "c"] })
        session.registerItem(fakeEl(0, 20), "a")
        session.registerItem(fakeEl(20, 40), "b")
        session.registerItem(fakeEl(60, 80), "c")
        session.pointerDown("b", pointer("pointerdown", 0, 40))
        moveTo(0, 600)
        expect(session.getOffset("b")).toBe(80)
        expect(session.getOverlayOffset()).toBe(80)
        moveTo(0, -600)
        expect(session.getOffset("b")).toBe(-20)
        expect(session.getOverlayOffset()).toBe(-20)
    })

    it("the clamp follows auto-scroll: the overlay bound shrinks by the scrolled distance", () => {
        let raf = mockRaf()
        rafRestore = raf.restore
        let { vp, getScroll } = makeViewport("y", { start: 0, client: 120, scrollSize: 400 })
        let { session } = setup({ clampToItems: true, getItemSize: () => 40, getViewport: () => vp })
        registerKeys(session, ["a", "b", "c"])
        session.pointerDown("a", pointer("pointerdown", 0, 20))
        moveTo(0, 118)
        raf.flush(2)
        expect(getScroll()).toBeGreaterThan(0)
        expect(session.getOffset("a")).toBeLessThanOrEqual(80)
        expect(session.getOverlayOffset()).toBeLessThanOrEqual(80 - getScroll())
    })
})
