// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { HeavyAnimationLock, HeavyLockLevel } from "../core/heavy-lock"
import { createHeavyAnimationLock } from "../core/heavy-lock"
import { setLevelSource, type AnimationLevel } from "../core/level"
import type { Playback } from "../core/types"
import { LAYOUT_GROW_EPSILON_PX } from "../layout-grow/grow"
import { ANCHORED_GROW_EASING, ANCHORED_GROW_MS, createAnchoredGrow, type AnchoredGrow } from "./grow"

type Natural = { width: number; height: number }

type Box = {
    el: HTMLElement
    natural: Natural
}

type ScrollModel = {
    top: number
    leftWrites: number
    topWrites: number
}

type Pinned = Box & {
    scroller: HTMLElement
    scroll: ScrollModel
    distance: () => number
    anchorOffset: () => number
}

const CLIENT: number = 100
const EXTRA: number = 1000

function createBox(width: number, height: number): Box {
    let natural: Natural = { width, height }
    let el = document.createElement("div")
    document.body.append(el)
    let read = (inline: string, fallback: number): number => {
        if (inline === "") return fallback
        let parsed = Number.parseFloat(inline)
        if (!Number.isFinite(parsed)) return fallback
        return parsed
    }
    Object.defineProperty(el, "offsetWidth", {
        configurable: true,
        get: () => read(el.style.width, natural.width),
    })
    Object.defineProperty(el, "offsetHeight", {
        configurable: true,
        get: () => read(el.style.height, natural.height),
    })
    return { el, natural }
}

function pin(box: Box, scrollTop: number): Pinned {
    let scroller = document.createElement("div")
    document.body.append(scroller)
    let scroll: ScrollModel = { top: scrollTop, leftWrites: 0, topWrites: 0 }
    let maxScroll = (): number => Math.max(0, EXTRA + box.el.offsetHeight - CLIENT)
    Object.defineProperty(scroller, "clientHeight", { configurable: true, get: () => CLIENT })
    Object.defineProperty(scroller, "scrollHeight", {
        configurable: true,
        get: () => EXTRA + box.el.offsetHeight,
    })
    Object.defineProperty(scroller, "scrollTop", {
        configurable: true,
        get: () => scroll.top,
        set: (value: number) => {
            scroll.topWrites += 1
            let next = value
            if (next < 0) next = 0
            let max = maxScroll()
            if (next > max) next = max
            scroll.top = next
        },
    })
    Object.defineProperty(scroller, "scrollLeft", {
        configurable: true,
        get: () => 0,
        set: () => {
            scroll.leftWrites += 1
        },
    })
    scroller.getBoundingClientRect = () => new DOMRect(0, 0, 80, CLIENT)
    box.el.getBoundingClientRect = () =>
        new DOMRect(0, box.el.offsetHeight - scroll.top, box.el.offsetWidth, box.el.offsetHeight)
    return {
        ...box,
        scroller,
        scroll,
        distance: () => EXTRA + box.el.offsetHeight - scroll.top - CLIENT,
        anchorOffset: () => box.el.getBoundingClientRect().top - scroller.getBoundingClientRect().top,
    }
}

function watchLock(): { lock: HeavyAnimationLock; reasons: string[]; levels: Array<HeavyLockLevel | undefined> } {
    let inner = createHeavyAnimationLock({ timeoutMs: 0 })
    let reasons: string[] = []
    let levels: Array<HeavyLockLevel | undefined> = []
    let lock: HeavyAnimationLock = {
        acquire: (reason, acquireOpts) => {
            reasons.push(reason)
            levels.push(acquireOpts?.level)
            return inner.acquire(reason, acquireOpts)
        },
        isHeld: () => inner.isHeld(),
        level: () => inner.level(),
        subscribe: (listener) => inner.subscribe(listener),
    }
    return { lock, reasons, levels }
}

function spyStyle(el: HTMLElement, name: "width" | "height"): string[] {
    let seen: string[] = []
    let desc = Object.getOwnPropertyDescriptor(CSSStyleDeclaration.prototype, name)
    let get = desc?.get
    let set = desc?.set
    if (get === undefined || set === undefined) return seen
    Object.defineProperty(el.style, name, {
        configurable: true,
        get: () => get.call(el.style),
        set: (value: string) => {
            seen.push(String(value))
            set.call(el.style, value)
        },
    })
    return seen
}

async function advance(ms: number): Promise<void> {
    await vi.advanceTimersByTimeAsync(ms)
}

async function settled(playback: Playback): Promise<boolean | "pending"> {
    let result: boolean | "pending" = "pending"
    void playback.done.then((ok) => {
        result = ok
    })
    await Promise.resolve()
    return result
}

describe("createAnchoredGrow", () => {
    let open: AnchoredGrow[] = []

    beforeEach(() => {
        vi.useFakeTimers()
        vi.stubGlobal(
            "requestAnimationFrame",
            (cb: FrameRequestCallback) => setTimeout(() => cb(performance.now()), 16) as unknown as number,
        )
        vi.stubGlobal("cancelAnimationFrame", (id: number) => {
            clearTimeout(id)
        })
    })

    afterEach(() => {
        for (let grow of open) grow.destroy()
        open = []
        setLevelSource(null)
        document.body.replaceChildren()
        vi.useRealTimers()
        vi.unstubAllGlobals()
    })

    function use(grow: AnchoredGrow): AnchoredGrow {
        open.push(grow)
        return grow
    }

    it("exports 260ms and the ease-out cubic bezier", () => {
        expect(ANCHORED_GROW_MS).toBe(260)
        expect(ANCHORED_GROW_EASING).toBe("cubic-bezier(0.2, 0, 0, 1)")
    })

    it("starts at the old border box, restores overflow, and clears to the natural size", async () => {
        let box = createBox(20, 40)
        box.el.style.overflow = "auto"
        let watched = watchLock()
        let frames: number[] = []
        let grow = use(
            createAnchoredGrow({
                el: box.el,
                level: () => "high",
                lock: watched.lock,
                onFrame: (progress) => {
                    frames.push(progress)
                    expect(box.el.style.overflow).toBe("hidden")
                    if (progress === 1) {
                        expect(box.el.style.width).toBe("90px")
                        expect(box.el.style.height).toBe("140px")
                    }
                },
            }),
        )
        let playback = grow.run(() => {
            box.natural.width = 90
            box.natural.height = 140
        })
        expect(box.el.style.width).toBe("20px")
        expect(box.el.style.height).toBe("40px")
        expect(box.el.style.overflow).toBe("hidden")
        expect(watched.lock.isHeld()).toBe(true)
        expect(watched.reasons).toEqual(["anchored-grow"])
        expect(watched.levels).toEqual(["any"])
        expect(await settled(playback)).toBe("pending")
        await advance(ANCHORED_GROW_MS - 32)
        expect(await settled(playback)).toBe("pending")
        await advance(80)
        expect(await playback.done).toBe(true)
        expect(box.el.style.width).toBe("")
        expect(box.el.style.height).toBe("")
        expect(box.el.style.overflow).toBe("auto")
        expect(box.el.offsetWidth).toBe(90)
        expect(box.el.offsetHeight).toBe(140)
        expect(watched.lock.isHeld()).toBe(false)
        expect(frames.length).toBeGreaterThan(2)
        expect(frames[0]).toBeGreaterThan(0)
        expect(frames[frames.length - 1]).toBe(1)
        for (let progress of frames) {
            expect(progress).toBeGreaterThanOrEqual(0)
            expect(progress).toBeLessThanOrEqual(1)
        }
    })

    it("clip false leaves overflow alone", async () => {
        let box = createBox(20, 40)
        box.el.style.overflow = "auto"
        let grow = use(createAnchoredGrow({ el: box.el, level: () => "high", clip: false }))
        let playback = grow.run(() => {
            box.natural.height = 80
        })
        expect(box.el.style.overflow).toBe("auto")
        await advance(ANCHORED_GROW_MS + 80)
        expect(await playback.done).toBe(true)
        expect(box.el.style.overflow).toBe("auto")
    })

    it("from zero starts at 0, eases vertical margin in, and restores the host inline margin", async () => {
        let box = createBox(20, 40)
        box.el.style.marginTop = "8px"
        let grow = use(createAnchoredGrow({ el: box.el, level: () => "high" }))
        let playback = grow.run(
            () => {
                box.natural.width = 50
                box.natural.height = 90
            },
            { from: "zero" },
        )
        expect(box.el.style.width).toBe("0px")
        expect(box.el.style.height).toBe("0px")
        expect(box.el.style.marginTop).toBe("0px")
        await advance(ANCHORED_GROW_MS + 80)
        expect(await playback.done).toBe(true)
        expect(box.el.style.width).toBe("")
        expect(box.el.style.height).toBe("")
        expect(box.el.style.marginTop).toBe("8px")
        expect(box.el.offsetWidth).toBe(50)
        expect(box.el.offsetHeight).toBe(90)
    })

    it("to zero ends at 0, zeroes vertical margin and padding, then restores the host inline values", async () => {
        let box = createBox(20, 40)
        box.el.style.marginTop = "11px"
        box.el.style.marginBottom = "12px"
        box.el.style.paddingTop = "13px"
        box.el.style.paddingBottom = "14px"
        let grow = use(
            createAnchoredGrow({
                el: box.el,
                level: () => "high",
                onFrame: (progress) => {
                    if (progress !== 1) return
                    expect(box.el.style.width).toBe("0px")
                    expect(box.el.style.height).toBe("0px")
                    expect(box.el.style.marginTop).toBe("0px")
                    expect(box.el.style.marginBottom).toBe("0px")
                    expect(box.el.style.paddingTop).toBe("0px")
                    expect(box.el.style.paddingBottom).toBe("0px")
                },
            }),
        )
        let playback = grow.run(() => {}, { to: "zero" })
        expect(box.el.style.width).toBe("20px")
        expect(box.el.style.height).toBe("40px")
        expect(box.el.style.marginTop).toBe("11px")
        expect(box.el.style.paddingBottom).toBe("14px")
        await advance(ANCHORED_GROW_MS + 80)
        expect(await playback.done).toBe(true)
        expect(box.el.style.width).toBe("")
        expect(box.el.style.height).toBe("")
        expect(box.el.style.marginTop).toBe("11px")
        expect(box.el.style.marginBottom).toBe("12px")
        expect(box.el.style.paddingTop).toBe("13px")
        expect(box.el.style.paddingBottom).toBe("14px")
    })

    it("axis block leaves width untouched and axis inline leaves height untouched", async () => {
        let block = createBox(20, 40)
        let blockGrow = use(createAnchoredGrow({ el: block.el, axis: "block", level: () => "high" }))
        let blockPlay = blockGrow.run(() => {
            block.natural.width = 80
            block.natural.height = 100
        })
        expect(block.el.style.width).toBe("")
        expect(block.el.style.height).toBe("40px")
        await advance(ANCHORED_GROW_MS + 80)
        expect(await blockPlay.done).toBe(true)
        expect(block.el.style.width).toBe("")
        expect(block.el.offsetWidth).toBe(80)

        let inline = createBox(20, 40)
        inline.el.style.marginTop = "9px"
        let inlineGrow = use(createAnchoredGrow({ el: inline.el, axis: "inline", level: () => "high" }))
        let inlinePlay = inlineGrow.run(
            () => {
                inline.natural.width = 70
                inline.natural.height = 110
            },
            { to: "zero" },
        )
        expect(inline.el.style.height).toBe("")
        expect(inline.el.style.width).toBe("20px")
        expect(inline.el.style.marginTop).toBe("9px")
        await advance(ANCHORED_GROW_MS + 80)
        expect(await inlinePlay.done).toBe(true)
        expect(inline.el.style.height).toBe("")
        expect(inline.el.style.marginTop).toBe("9px")
        expect(inline.el.offsetHeight).toBe(110)
    })

    it("keeps the end within 1px when the scroller started at the end", async () => {
        let box = createBox(20, 40)
        let scene = pin(box, EXTRA + 40 - CLIENT)
        let distances: number[] = []
        let grow = use(
            createAnchoredGrow({
                el: box.el,
                scroller: scene.scroller,
                level: () => "high",
                pin: "none",
                onFrame: () => {
                    distances.push(scene.distance())
                },
            }),
        )
        let playback = grow.run(
            () => {
                box.natural.height = 120
            },
            { pin: "end-if-at-end" },
        )
        await advance(ANCHORED_GROW_MS + 80)
        expect(await playback.done).toBe(true)
        expect(distances.length).toBeGreaterThan(2)
        for (let distance of distances) expect(distance).toBeLessThanOrEqual(1)
        expect(scene.scroll.leftWrites).toBe(0)
    })

    it("keeps the anchor offset read before mutate when the scroller did not start at the end", async () => {
        let box = createBox(20, 40)
        let scene = pin(box, 100)
        let expected = 0
        let offsets: number[] = []
        let grow = use(
            createAnchoredGrow({
                el: box.el,
                scroller: scene.scroller,
                anchor: () => box.el,
                level: () => "high",
                onFrame: () => {
                    offsets.push(scene.anchorOffset())
                },
            }),
        )
        expected = scene.anchorOffset()
        let playback = grow.run(() => {
            box.natural.height = 120
        })
        expect(scene.anchorOffset()).toBeCloseTo(expected, 5)
        await advance(ANCHORED_GROW_MS + 80)
        expect(await playback.done).toBe(true)
        expect(offsets.length).toBeGreaterThan(2)
        for (let offset of offsets) expect(offset).toBeCloseTo(expected, 5)
        expect(scene.distance()).toBeGreaterThan(1)
    })

    it("uses stable when the end distance is the threshold and end mode when it is closer", async () => {
        let atThreshold = createBox(20, 40)
        let thresholdScene = pin(atThreshold, EXTRA + 40 - CLIENT - 6)
        let thresholdOffset = 0
        let thresholdGrow = use(
            createAnchoredGrow({
                el: atThreshold.el,
                scroller: thresholdScene.scroller,
                anchor: () => atThreshold.el,
                level: () => "high",
                durationMs: 80,
            }),
        )
        thresholdOffset = thresholdScene.anchorOffset()
        let thresholdPlay = thresholdGrow.run(() => {
            atThreshold.natural.height = 120
        })
        expect(thresholdScene.anchorOffset()).toBeCloseTo(thresholdOffset, 5)
        expect(thresholdScene.distance()).toBeGreaterThan(1)

        let inside = createBox(20, 40)
        let insideScene = pin(inside, EXTRA + 40 - CLIENT - 5)
        let distances: number[] = []
        let insideGrow = use(
            createAnchoredGrow({
                el: inside.el,
                scroller: insideScene.scroller,
                level: () => "high",
                durationMs: 80,
                onFrame: () => {
                    distances.push(insideScene.distance())
                },
            }),
        )
        let insidePlay = insideGrow.run(() => {
            inside.natural.height = 120
        })
        await advance(80 + 64)
        expect(await thresholdPlay.done).toBe(true)
        expect(await insidePlay.done).toBe(true)
        expect(distances.length).toBeGreaterThan(1)
        for (let distance of distances) expect(distance).toBeLessThanOrEqual(1)
    })

    it("pin none never writes scrollTop and a missing anchor does not throw", async () => {
        let box = createBox(20, 40)
        let scene = pin(box, EXTRA + 40 - CLIENT)
        let grow = use(
            createAnchoredGrow({
                el: box.el,
                scroller: scene.scroller,
                pin: "none",
                level: () => "high",
            }),
        )
        let playback = grow.run(() => {
            box.natural.height = 120
        })
        expect(box.el.style.height).toBe("40px")
        await advance(ANCHORED_GROW_MS + 80)
        expect(await playback.done).toBe(true)
        expect(scene.scroll.topWrites).toBe(0)
        expect(scene.scroll.leftWrites).toBe(0)

        let missing = createBox(20, 40)
        let missingScene = pin(missing, 100)
        let missingGrow = use(
            createAnchoredGrow({
                el: missing.el,
                scroller: missingScene.scroller,
                anchor: () => null,
                pin: "stable",
                level: () => "high",
                durationMs: 80,
            }),
        )
        let missingPlay = missingGrow.run(() => {
            missing.natural.height = 90
        })
        await advance(80 + 64)
        expect(await missingPlay.done).toBe(true)
        expect(missingScene.scroll.topWrites).toBe(0)
        expect(missing.el.style.height).toBe("")
        expect(missing.el.offsetHeight).toBe(90)
    })

    it("keeps tweening size when the scroller detaches", async () => {
        let box = createBox(20, 40)
        let scene = pin(box, EXTRA + 40 - CLIENT)
        let detached = false
        let writesAtDetach = 0
        let grow = use(
            createAnchoredGrow({
                el: box.el,
                scroller: scene.scroller,
                level: () => "high",
                onFrame: (progress) => {
                    if (detached || progress < 0.2) return
                    detached = true
                    writesAtDetach = scene.scroll.topWrites
                    scene.scroller.remove()
                },
            }),
        )
        let playback = grow.run(() => {
            box.natural.height = 120
        })
        await advance(ANCHORED_GROW_MS + 80)
        expect(await playback.done).toBe(true)
        expect(detached).toBe(true)
        expect(scene.scroll.topWrites).toBe(writesAtDetach)
        expect(box.el.style.height).toBe("")
        expect(box.el.offsetHeight).toBe(120)
    })

    it("calls reducedFade once and does not leave an intermediate size", async () => {
        let box = createBox(20, 40)
        let heights = spyStyle(box.el, "height")
        let fades = 0
        let faded: HTMLElement | null = null
        let frames = 0
        let watched = watchLock()
        let grow = use(
            createAnchoredGrow({
                el: box.el,
                level: () => "med",
                lock: watched.lock,
                reducedFade: (node) => {
                    fades += 1
                    faded = node
                },
                onFrame: () => {
                    frames += 1
                },
            }),
        )
        let playback = grow.run(() => {
            box.natural.height = 90
        })
        expect(fades).toBe(1)
        expect(faded).toBe(box.el)
        expect(frames).toBe(0)
        expect(heights).not.toContain("40px")
        expect(box.el.style.height).toBe("")
        expect(box.el.offsetHeight).toBe(90)
        expect(watched.lock.isHeld()).toBe(false)
        expect(await playback.done).toBe(true)
        await advance(ANCHORED_GROW_MS)
        expect(frames).toBe(0)
    })

    it("low and disabled snap with no fade and no lock", async () => {
        let lowBox = createBox(20, 40)
        let lowHeights = spyStyle(lowBox.el, "height")
        let lowFades = 0
        let lowLock = watchLock()
        let low = use(
            createAnchoredGrow({
                el: lowBox.el,
                level: () => "low",
                lock: lowLock.lock,
                reducedFade: () => {
                    lowFades += 1
                },
            }),
        )
        let lowPlay = low.run(() => {
            lowBox.natural.height = 90
        })
        expect(await lowPlay.done).toBe(true)
        expect(lowFades).toBe(0)
        expect(lowHeights).not.toContain("40px")
        expect(lowBox.el.style.height).toBe("")
        expect(lowBox.el.offsetHeight).toBe(90)
        expect(lowLock.lock.isHeld()).toBe(false)

        let offBox = createBox(20, 40)
        let offFades = 0
        let offLock = watchLock()
        let off = use(
            createAnchoredGrow({
                el: offBox.el,
                level: () => "med",
                isEnabled: () => false,
                lock: offLock.lock,
                reducedFade: () => {
                    offFades += 1
                },
            }),
        )
        let offPlay = off.run(() => {
            offBox.natural.height = 70
        })
        expect(await offPlay.done).toBe(true)
        expect(offFades).toBe(0)
        expect(offBox.el.offsetHeight).toBe(70)
        expect(offLock.lock.isHeld()).toBe(false)
        expect(offLock.reasons).toEqual([])
    })

    it("skips a change within LAYOUT_GROW_EPSILON_PX without the lock", async () => {
        let box = createBox(20, 40)
        let watched = watchLock()
        let grow = use(createAnchoredGrow({ el: box.el, level: () => "high", lock: watched.lock }))
        let playback = grow.run(() => {
            box.natural.height = 40 + LAYOUT_GROW_EPSILON_PX
        })
        expect(await playback.done).toBe(true)
        expect(box.el.style.height).toBe("")
        expect(watched.lock.isHeld()).toBe(false)
        expect(watched.reasons).toEqual([])

        let again = createBox(20, 40)
        let againLock = watchLock()
        let againGrow = use(createAnchoredGrow({ el: again.el, level: () => "high", lock: againLock.lock }))
        let againPlay = againGrow.run(() => {
            again.natural.height = 40 + LAYOUT_GROW_EPSILON_PX + 1
        })
        expect(again.el.style.height).toBe("40px")
        expect(againLock.lock.isHeld()).toBe(true)
        expect(await settled(againPlay)).toBe("pending")
    })

    it("a second run resolves the first false and starts from the live size", async () => {
        let box = createBox(20, 40)
        let watched = watchLock()
        let grow = use(
            createAnchoredGrow({
                el: box.el,
                axis: "block",
                level: () => "high",
                lock: watched.lock,
                easing: "cubic-bezier(0, 0, 1, 1)",
                durationMs: 320,
            }),
        )
        let first = grow.run(() => {
            box.natural.height = 120
        })
        await advance(160)
        let live = box.el.offsetHeight
        expect(live).toBe(80)
        let second = grow.run(() => {
            box.natural.height = 200
        })
        expect(await first.done).toBe(false)
        expect(box.el.style.height).toBe("80px")
        expect(watched.lock.isHeld()).toBe(true)
        await advance(320 + 64)
        expect(await second.done).toBe(true)
        expect(box.el.style.height).toBe("")
        expect(box.el.offsetHeight).toBe(200)
        expect(watched.lock.isHeld()).toBe(false)
    })

    it("detach mid-run resolves false and clears inline size", async () => {
        let box = createBox(20, 40)
        let watched = watchLock()
        let grow = use(createAnchoredGrow({ el: box.el, level: () => "high", lock: watched.lock }))
        let playback = grow.run(() => {
            box.natural.height = 120
        })
        await advance(48)
        expect(box.el.style.height).not.toBe("")
        box.el.remove()
        await advance(48)
        expect(await playback.done).toBe(false)
        expect(box.el.style.height).toBe("")
        expect(watched.lock.isHeld()).toBe(false)
    })

    it("a detached element resolves false without writing styles", async () => {
        let box = createBox(20, 40)
        box.el.remove()
        let mutated = false
        let watched = watchLock()
        let grow = use(createAnchoredGrow({ el: box.el, level: () => "high", lock: watched.lock }))
        let playback = grow.run(() => {
            mutated = true
            box.natural.height = 80
        })
        expect(mutated).toBe(true)
        expect(await playback.done).toBe(false)
        expect(box.el.style.height).toBe("")
        expect(watched.lock.isHeld()).toBe(false)
    })

    it("cancel releases the lock and clears styles", async () => {
        let box = createBox(20, 40)
        let watched = watchLock()
        let grow = use(createAnchoredGrow({ el: box.el, level: () => "high", lock: watched.lock }))
        let playback = grow.run(() => {
            box.natural.height = 120
        })
        expect(watched.lock.isHeld()).toBe(true)
        playback.cancel()
        expect(await playback.done).toBe(false)
        expect(box.el.style.height).toBe("")
        expect(watched.lock.isHeld()).toBe(false)
    })

    it("finish clears to the natural size, stops the pin, and resolves true", async () => {
        let box = createBox(20, 40)
        let scene = pin(box, EXTRA + 40 - CLIENT)
        let watched = watchLock()
        let grow = use(
            createAnchoredGrow({
                el: box.el,
                scroller: scene.scroller,
                level: () => "high",
                lock: watched.lock,
            }),
        )
        let playback = grow.run(() => {
            box.natural.height = 120
        })
        await advance(48)
        let writes = scene.scroll.topWrites
        grow.finish()
        expect(await playback.done).toBe(true)
        expect(box.el.style.height).toBe("")
        expect(box.el.offsetHeight).toBe(120)
        expect(watched.lock.isHeld()).toBe(false)
        await advance(ANCHORED_GROW_MS)
        expect(scene.scroll.topWrites).toBe(writes)
        grow.finish()
    })

    it("destroy cancels, clears when connected, and a second destroy is a no-op", async () => {
        let box = createBox(20, 40)
        let watched = watchLock()
        let grow = use(createAnchoredGrow({ el: box.el, level: () => "high", lock: watched.lock }))
        let playback = grow.run(() => {
            box.natural.height = 120
        })
        grow.destroy()
        expect(await playback.done).toBe(false)
        expect(box.el.style.height).toBe("")
        expect(watched.lock.isHeld()).toBe(false)
        grow.destroy()
        let again = grow.run(() => {
            box.natural.height = 10
        })
        expect(await again.done).toBe(false)
        expect(box.el.style.height).toBe("")
        expect(box.el.offsetHeight).toBe(10)
    })

    it("drops below high by finishing without reducedFade", async () => {
        let box = createBox(20, 40)
        let level: AnimationLevel = "high"
        let fades = 0
        let watched = watchLock()
        let grow = use(
            createAnchoredGrow({
                el: box.el,
                level: () => level,
                lock: watched.lock,
                reducedFade: () => {
                    fades += 1
                },
            }),
        )
        let playback = grow.run(() => {
            box.natural.height = 120
        })
        await advance(32)
        expect(watched.lock.isHeld()).toBe(true)
        level = "med"
        await advance(16)
        expect(await playback.done).toBe(true)
        expect(fades).toBe(0)
        expect(box.el.style.height).toBe("")
        expect(box.el.offsetHeight).toBe(120)
        expect(watched.lock.isHeld()).toBe(false)
    })

    it("waits delayMs before reporting progress", async () => {
        let box = createBox(20, 40)
        let frames: number[] = []
        let grow = use(
            createAnchoredGrow({
                el: box.el,
                level: () => "high",
                onFrame: (progress) => {
                    frames.push(progress)
                },
            }),
        )
        let playback = grow.run(
            () => {
                box.natural.height = 100
            },
            { delayMs: 100, durationMs: 200 },
        )
        await advance(96)
        expect(box.el.style.height).toBe("40px")
        expect(frames).toEqual([])
        await advance(16)
        expect(frames).toHaveLength(1)
        expect(frames[0]).toBeCloseTo(0.06, 5)
        await advance(200 + 64)
        expect(await playback.done).toBe(true)
        expect(frames[frames.length - 1]).toBe(1)
    })

    it("samples a parsed cubic bezier and falls back to the default curve", async () => {
        async function heightAt(easing: string | undefined): Promise<number> {
            let box = createBox(20, 40)
            let seen = 0
            let grow = use(
                createAnchoredGrow({
                    el: box.el,
                    axis: "block",
                    level: () => "high",
                    durationMs: 320,
                    easing,
                    onFrame: (progress) => {
                        if (Math.abs(progress - 0.5) < 1e-9) seen = box.el.offsetHeight
                    },
                }),
            )
            grow.run(() => {
                box.natural.height = 120
            })
            await advance(160)
            grow.destroy()
            return seen
        }

        expect(await heightAt("cubic-bezier(0, 0, 1, 1)")).toBe(80)
        let eased = await heightAt(undefined)
        expect(eased).toBeGreaterThan(100)
        expect(eased).toBeLessThan(120)
        expect(await heightAt("ease-out")).toBeCloseTo(eased, 5)
        expect(await heightAt(ANCHORED_GROW_EASING)).toBeCloseTo(eased, 5)
    })

    it("omitted level follows setLevelSource", async () => {
        setLevelSource(() => "high")
        let high = createBox(20, 40)
        let highLock = watchLock()
        let highGrow = use(createAnchoredGrow({ el: high.el, lock: highLock.lock }))
        highGrow.run(() => {
            high.natural.height = 80
        })
        expect(highLock.lock.isHeld()).toBe(true)

        setLevelSource(() => "med")
        let med = createBox(20, 40)
        let fades = 0
        let medLock = watchLock()
        let medGrow = use(
            createAnchoredGrow({
                el: med.el,
                lock: medLock.lock,
                reducedFade: () => {
                    fades += 1
                },
            }),
        )
        let playback = medGrow.run(() => {
            med.natural.height = 80
        })
        expect(await playback.done).toBe(true)
        expect(fades).toBe(1)
        expect(medLock.lock.isHeld()).toBe(false)
        expect(med.el.style.height).toBe("")
    })

    it("writes border-box sizes for a content-box element and restores box-sizing", async () => {
        let box = createBox(20, 40)
        box.el.style.boxSizing = "content-box"
        let seen: string[] = []
        let grow = use(
            createAnchoredGrow({
                el: box.el,
                axis: "block",
                level: () => "high",
                onFrame: () => {
                    seen.push(box.el.style.boxSizing)
                },
            }),
        )
        let playback = grow.run(() => {
            box.natural.height = 90
        })
        expect(box.el.style.boxSizing).toBe("border-box")
        await advance(ANCHORED_GROW_MS + 80)
        expect(await playback.done).toBe(true)
        expect(seen.every((value) => value === "border-box")).toBe(true)
        expect(box.el.style.boxSizing).toBe("content-box")
    })

    it("holds an axis that does not move at its start size so a width tween cannot re-wrap the height", async () => {
        let box = createBox(20, 40)
        let heights: string[] = []
        let grow = use(
            createAnchoredGrow({
                el: box.el,
                level: () => "high",
                onFrame: () => {
                    heights.push(box.el.style.height)
                },
            }),
        )
        let playback = grow.run(() => {
            box.natural.width = 90
        })
        expect(box.el.style.height).toBe("40px")
        await advance(ANCHORED_GROW_MS + 80)
        expect(await playback.done).toBe(true)
        expect(heights.length).toBeGreaterThan(2)
        expect(heights.every((value) => value === "40px")).toBe(true)
        expect(box.el.style.height).toBe("")
    })
})
