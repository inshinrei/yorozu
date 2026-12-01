import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest"
import { DEFAULT_DECODE_BUDGET_ACTIVE, DEFAULT_DECODE_BUDGET_PEEK, DEFAULT_DECODE_BUDGET_THUMB } from "./decode"
import {
    createMediaViewer,
    DEFAULT_FILMSTRIP_CURRENT_GAP_PX,
    DEFAULT_FILMSTRIP_CURRENT_ITEM_SIZE_PX,
    DEFAULT_FILMSTRIP_GAP_PX,
    DEFAULT_FILMSTRIP_ITEM_SIZE_PX,
    DEFAULT_FILMSTRIP_OVERSCAN,
    filmstripItemSizes,
    MEDIA_FILMSTRIP_MAX_WIDTH_DEFAULT,
    type MediaViewerAttach,
    type MediaViewerItem,
    type MediaVisibleIds,
} from "./session"
import type { MediaViewerSessionOpts } from "./types"

type CloseFn = NonNullable<MediaViewerSessionOpts["onClose"]>
type IndexChangeFn = NonNullable<MediaViewerSessionOpts["onIndexChange"]>
type RequestFn = NonNullable<MediaViewerSessionOpts["onRequestOlder"]>

function img(id: string, src: string | null = `${id}.jpg`): MediaViewerItem {
    return { id, kind: "image", src }
}

describe("createMediaViewer", () => {
    let viewer: MediaViewerAttach | undefined
    let onClose: Mock<CloseFn>
    let onIndexChange: Mock<IndexChangeFn>
    let onRequestOlder: Mock<RequestFn>
    let onRequestNewer: Mock<RequestFn>

    beforeEach(() => {
        onClose = vi.fn<CloseFn>()
        onIndexChange = vi.fn<IndexChangeFn>()
        onRequestOlder = vi.fn<RequestFn>()
        onRequestNewer = vi.fn<RequestFn>()
        viewer = createMediaViewer({ onClose, onIndexChange, onRequestOlder, onRequestNewer })
    })

    afterEach(() => {
        viewer?.destroy()
        viewer = undefined
    })

    it("starts closed with empty snapshot", () => {
        let snap = viewer!.snapshot()
        expect(snap).toEqual({
            open: false,
            openGen: 0,
            items: [],
            index: 0,
            current: null,
            neighbors: { older: null, newer: null },
            canOlder: false,
            canNewer: false,
            origin: null,
            ghost: false,
            filmstrip: false,
            filmstripMaxWidth: MEDIA_FILMSTRIP_MAX_WIDTH_DEFAULT,
            filmstripLayout: {
                virtualize: false,
                sizes: { neighbor: DEFAULT_FILMSTRIP_ITEM_SIZE_PX, current: DEFAULT_FILMSTRIP_ITEM_SIZE_PX },
                explicitItemSize: false,
                overscan: DEFAULT_FILMSTRIP_OVERSCAN,
            },
        })
        expect(MEDIA_FILMSTRIP_MAX_WIDTH_DEFAULT).toBe("36%")
        expect(viewer!.snapshot()).not.toBe(viewer!.snapshot())
        expect(viewer!.chrome()).toBeNull()
        expect(viewer!.lastNav()).toBeNull()
        expect(viewer!.wantsGhost("open")).toBe(false)
        expect(typeof viewer!.reducedMotion).toBe("function")
        expect(viewer!.reducedMotion()).toBe(false)
    })

    it("open bumps openGen and close keeps it", () => {
        expect(viewer!.snapshot().openGen).toBe(0)
        viewer!.open({ items: [img("a")] })
        expect(viewer!.snapshot().openGen).toBe(1)
        viewer!.close()
        expect(viewer!.snapshot().open).toBe(false)
        expect(viewer!.snapshot().openGen).toBe(1)
        viewer!.open({ items: [img("b")] })
        expect(viewer!.snapshot().openGen).toBe(2)
        expect(viewer!.snapshot().current?.id).toBe("b")
    })

    it("reducedMotion is true only when prefersReducedMotion returns true", () => {
        expect(typeof viewer!.reducedMotion).toBe("function")
        expect(viewer!.reducedMotion()).toBe(false)
        let reduced = createMediaViewer({ prefersReducedMotion: () => true })
        expect(reduced.reducedMotion()).toBe(true)
        reduced.destroy()
        let off = createMediaViewer({ prefersReducedMotion: () => false })
        expect(off.reducedMotion()).toBe(false)
        off.destroy()
    })

    it("swipeParallax is true by default and when true, false only when swipeParallax is false", () => {
        expect(typeof viewer!.swipeParallax).toBe("function")
        expect(viewer!.swipeParallax()).toBe(true)
        let on = createMediaViewer({ swipeParallax: true })
        expect(on.swipeParallax()).toBe(true)
        on.destroy()
        let off = createMediaViewer({ swipeParallax: false })
        expect(off.swipeParallax()).toBe(false)
        off.destroy()
    })

    it("open copies items, clamps index, derives neighbors", () => {
        let a = img("a")
        let b = img("b")
        let c = img("c")
        viewer!.open({ items: [a, b, c], index: 1 })
        let snap = viewer!.snapshot()
        expect(snap.open).toBe(true)
        expect(snap.items).toEqual([a, b, c])
        expect(snap.items).not.toBe([a, b, c] as unknown as typeof snap.items)
        expect(snap.items[1]).toBe(b)
        expect(snap.index).toBe(1)
        expect(snap.current).toBe(b)
        expect(snap.neighbors).toEqual({
            older: { id: "a", kind: "image", src: "a.jpg" },
            newer: { id: "c", kind: "image", src: "c.jpg" },
        })
        expect(snap.canOlder).toBe(true)
        expect(snap.canNewer).toBe(true)
        expect(snap.ghost).toBe(false)
        viewer!.open({ items: [a], index: 9 })
        expect(viewer!.snapshot().index).toBe(0)
    })

    it("derived neighbors copy poster when present on the item", () => {
        viewer!.open({
            items: [
                img("a"),
                { id: "v", kind: "video", src: "v.mp4", poster: "p.jpg" },
                { id: "w", kind: "video", src: "w.mp4" },
            ],
            index: 0,
        })
        expect(viewer!.snapshot().neighbors.newer).toEqual({
            id: "v",
            kind: "video",
            src: "v.mp4",
            poster: "p.jpg",
        })
        viewer!.goTo(1)
        expect(viewer!.snapshot().neighbors.newer).toEqual({
            id: "w",
            kind: "video",
            src: "w.mp4",
        })
        expect(viewer!.snapshot().neighbors.newer).not.toHaveProperty("poster")
    })

    it("open with origin enables ghost unless ghost:false or reduced motion", () => {
        let origin = {
            id: "a",
            rect: { top: 0, left: 0, width: 10, height: 10 },
            imageUrl: "a.jpg",
            objectFit: "cover" as const,
        }
        viewer!.open({ items: [img("a")], origin })
        expect(viewer!.snapshot().ghost).toBe(true)
        expect(viewer!.snapshot().origin).toEqual(origin)
        expect(viewer!.wantsGhost("open")).toBe(true)
        viewer!.open({ items: [img("a")], origin, ghost: false })
        expect(viewer!.snapshot().ghost).toBe(false)
        expect(viewer!.wantsGhost("open")).toBe(false)
        let reduced = createMediaViewer({ prefersReducedMotion: () => true })
        reduced.open({ items: [img("a")], origin })
        expect(reduced.wantsGhost("open")).toBe(false)
        expect(reduced.snapshot().ghost).toBe(true)
        reduced.destroy()
    })

    it("beginClose returns whether close ghost should run and close({ghost:false}) skips", () => {
        let origin = {
            id: "a",
            rect: { top: 0, left: 0, width: 10, height: 10 },
            imageUrl: "a.jpg",
            objectFit: "contain" as const,
        }
        viewer!.open({ items: [img("a")], origin })
        expect(viewer!.beginClose()).toBe(true)
        expect(viewer!.snapshot().open).toBe(true)
        expect(viewer!.wantsGhost("close")).toBe(true)
        viewer!.close()
        expect(viewer!.snapshot().open).toBe(false)
        expect(viewer!.snapshot().current?.id).toBe("a")
        expect(onClose).toHaveBeenCalledTimes(1)
        viewer!.close()
        expect(onClose).toHaveBeenCalledTimes(1)

        viewer!.open({ items: [img("a")], origin })
        expect(viewer!.beginClose({ ghost: false })).toBe(false)
        expect(viewer!.wantsGhost("close")).toBe(false)
        viewer!.forceClose()
        expect(viewer!.snapshot().open).toBe(false)
        expect(onClose).toHaveBeenCalledTimes(2)
    })

    it("prev/next move in-window or request edges; swipe lastNav is distinct", () => {
        viewer!.open({ items: [img("a"), img("b"), img("c")], index: 1 })
        viewer!.prev()
        expect(viewer!.snapshot().index).toBe(0)
        expect(viewer!.snapshot().current?.id).toBe("a")
        expect(viewer!.lastNav()).toBe("key")
        expect(onIndexChange).toHaveBeenLastCalledWith(0, viewer!.snapshot().current)
        viewer!.prev()
        expect(onRequestOlder).not.toHaveBeenCalled()
        viewer!.setCanNav({ older: true })
        expect(viewer!.snapshot().canOlder).toBe(true)
        viewer!.prev("swipe")
        expect(viewer!.snapshot().index).toBe(0)
        expect(onRequestOlder).toHaveBeenCalledTimes(1)
        expect(viewer!.lastNav()).toBe("swipe")
        viewer!.goTo(2)
        expect(viewer!.lastNav()).toBe("jump")
        viewer!.next("swipe")
        expect(onRequestNewer).not.toHaveBeenCalled()
        viewer!.setCanNav({ newer: true })
        viewer!.next()
        expect(onRequestNewer).toHaveBeenCalledTimes(1)
    })

    it("edge prev/next notify subscribers so lastNav is visible", () => {
        let ticks = 0
        viewer!.subscribe(() => {
            ticks += 1
        })
        viewer!.open({ items: [img("a")], canOlder: true, canNewer: true })
        ticks = 0
        viewer!.prev("swipe")
        expect(onRequestOlder).toHaveBeenCalledTimes(1)
        expect(viewer!.snapshot().index).toBe(0)
        expect(viewer!.lastNav()).toBe("swipe")
        expect(ticks).toBe(1)
        viewer!.next("key")
        expect(onRequestNewer).toHaveBeenCalledTimes(1)
        expect(viewer!.lastNav()).toBe("key")
        expect(ticks).toBe(2)
    })

    it("setItems keeps current id when present; explicit neighbors win including null", () => {
        viewer!.open({ items: [img("a"), img("b")], index: 1 })
        viewer!.setItems([img("x"), img("b"), img("y")])
        expect(viewer!.snapshot().index).toBe(1)
        expect(viewer!.snapshot().current?.id).toBe("b")
        viewer!.setNeighbors({ older: null, newer: { id: "peek", kind: "video", src: null } })
        expect(viewer!.snapshot().neighbors).toEqual({
            older: null,
            newer: { id: "peek", kind: "video", src: null },
        })
        expect(viewer!.snapshot().canNewer).toBe(true)
    })

    it("setItems and open bump itemsRev; setCanNav does not", () => {
        viewer!.open({ items: [img("a")] })
        let rev = viewer!.itemsRev()
        viewer!.setCanNav({ older: true })
        expect(viewer!.itemsRev()).toBe(rev)
        viewer!.setItems([img("a")])
        expect(viewer!.itemsRev()).toBe(rev + 1)
        viewer!.open({ items: [img("a")] })
        expect(viewer!.itemsRev()).toBe(rev + 2)
    })

    it("subscribe notifies on open/nav/close and unsubscribes; destroy is terminal", () => {
        let n = 0
        let stop = viewer!.subscribe(() => {
            n += 1
        })
        viewer!.open({ items: [img("a"), img("b")] })
        viewer!.next()
        stop()
        viewer!.prev()
        expect(n).toBe(2)
        viewer!.destroy()
        let after = n
        viewer!.open({ items: [img("z")] })
        viewer!.destroy()
        expect(viewer!.snapshot().open).toBe(false)
        expect(n).toBeGreaterThanOrEqual(after)
    })

    it("open with empty items is still open with current null", () => {
        viewer!.open({ items: [] })
        let snap = viewer!.snapshot()
        expect(snap.open).toBe(true)
        expect(snap.current).toBeNull()
        expect(snap.items).toEqual([])
        expect(snap.index).toBe(0)
    })

    it("forceClose without beginClose closes and fires onClose once", () => {
        viewer!.open({ items: [img("a")] })
        expect(viewer!.snapshot().open).toBe(true)
        viewer!.forceClose()
        expect(viewer!.snapshot().open).toBe(false)
        expect(onClose).toHaveBeenCalledTimes(1)
        viewer!.forceClose()
        expect(onClose).toHaveBeenCalledTimes(1)
    })

    it("setItems uses the passed index, clamped", () => {
        viewer!.open({ items: [img("a"), img("b"), img("c")], index: 0 })
        viewer!.setItems([img("x"), img("y"), img("z"), img("w")], 2)
        expect(viewer!.snapshot().index).toBe(2)
        expect(viewer!.snapshot().current?.id).toBe("z")
        viewer!.setItems([img("only")], 9)
        expect(viewer!.snapshot().index).toBe(0)
        expect(viewer!.snapshot().current?.id).toBe("only")
        viewer!.setItems([], 3)
        expect(viewer!.snapshot().index).toBe(0)
        expect(viewer!.snapshot().current).toBeNull()
    })

    it("goTo the same index is a no-op", () => {
        viewer!.open({ items: [img("a"), img("b")], index: 1 })
        let ticks = 0
        viewer!.subscribe(() => {
            ticks += 1
        })
        ticks = 0
        viewer!.goTo(1)
        expect(ticks).toBe(0)
        expect(onIndexChange).not.toHaveBeenCalled()
        viewer!.goTo(0)
        expect(ticks).toBe(1)
        expect(onIndexChange).toHaveBeenCalledTimes(1)
    })

    it("reduced motion: wantsGhost close is false even with origin", () => {
        let origin = {
            id: "a",
            rect: { top: 0, left: 0, width: 10, height: 10 },
            imageUrl: "a.jpg",
            objectFit: "cover" as const,
        }
        let reduced = createMediaViewer({ prefersReducedMotion: () => true })
        reduced.open({ items: [img("a")], origin })
        expect(reduced.snapshot().origin).toEqual(origin)
        expect(reduced.wantsGhost("close")).toBe(false)
        expect(reduced.beginClose()).toBe(false)
        reduced.destroy()
    })

    it("subscribe after destroy does not add listeners; double destroy is a no-op", () => {
        let n = 0
        viewer!.open({ items: [img("a"), img("b")] })
        viewer!.destroy()
        let stop = viewer!.subscribe(() => {
            n += 1
        })
        viewer!.open({ items: [img("z")] })
        viewer!.next()
        viewer!.close()
        viewer!.forceClose()
        viewer!.destroy()
        stop()
        expect(n).toBe(0)
        expect(viewer!.snapshot().open).toBe(false)
    })

    it("filmstrip defaults on for 2+ items and off for 0–1", () => {
        expect(viewer!.snapshot().filmstrip).toBe(false)
        viewer!.open({ items: [] })
        expect(viewer!.snapshot().filmstrip).toBe(false)
        viewer!.open({ items: [img("a")] })
        expect(viewer!.snapshot().filmstrip).toBe(false)
        viewer!.open({ items: [img("a"), img("b")] })
        expect(viewer!.snapshot().filmstrip).toBe(true)
        viewer!.open({ items: [img("a"), img("b"), img("c")] })
        expect(viewer!.snapshot().filmstrip).toBe(true)
        viewer!.open({ items: [img("a"), img("b")], filmstrip: false })
        expect(viewer!.snapshot().filmstrip).toBe(false)
        viewer!.open({ items: [img("a")], filmstrip: true })
        expect(viewer!.snapshot().filmstrip).toBe(false)
    })

    it("setFilmstrip forces off and turns on only with 2+ items; notifies on change", () => {
        let ticks = 0
        viewer!.subscribe(() => {
            ticks += 1
        })
        viewer!.open({ items: [img("a"), img("b"), img("c")] })
        expect(viewer!.snapshot().filmstrip).toBe(true)
        ticks = 0
        viewer!.setFilmstrip(false)
        expect(viewer!.snapshot().filmstrip).toBe(false)
        expect(ticks).toBe(1)
        viewer!.setFilmstrip(false)
        expect(ticks).toBe(1)
        viewer!.setFilmstrip(true)
        expect(viewer!.snapshot().filmstrip).toBe(true)
        expect(ticks).toBe(2)

        viewer!.open({ items: [img("a")] })
        expect(viewer!.snapshot().filmstrip).toBe(false)
        ticks = 0
        viewer!.setFilmstrip(true)
        expect(viewer!.snapshot().filmstrip).toBe(false)
        viewer!.setFilmstrip(false)
        expect(viewer!.snapshot().filmstrip).toBe(false)
        expect(ticks).toBeGreaterThanOrEqual(1)
        viewer!.setItems([img("a"), img("b")])
        expect(viewer!.snapshot().filmstrip).toBe(false)
        ticks = 0
        viewer!.setFilmstrip(true)
        expect(viewer!.snapshot().filmstrip).toBe(true)
        expect(ticks).toBe(1)
    })

    it("filmstrip object enables strip; thumb src helper is stored", () => {
        let srcOf = (item: MediaViewerItem) => item.poster ?? `thumb:${item.id}`
        viewer!.open({
            items: [img("a"), img("b"), img("c")],
            filmstrip: { virtualize: true, itemSizePx: 40, overscan: 2 },
            filmstripThumbSrc: srcOf,
        })
        expect(viewer!.snapshot().filmstrip).toBe(true)
        expect(viewer!.snapshot().filmstripLayout).toEqual({
            virtualize: true,
            sizes: { neighbor: 40, current: 40 },
            explicitItemSize: true,
            overscan: 2,
        })
        expect(viewer!.filmstripThumbSrc()?.(img("a"))).toBe("thumb:a")
    })

    it("virtualize without itemSizePx uses mixed default pitches; number stays uniform", () => {
        viewer!.open({ items: [img("a"), img("b")], filmstrip: { virtualize: true } })
        expect(viewer!.snapshot().filmstripLayout.virtualize).toBe(true)
        expect(viewer!.snapshot().filmstripLayout.sizes).toEqual(filmstripItemSizes())
        expect(viewer!.snapshot().filmstripLayout.explicitItemSize).toBe(false)
        viewer!.open({ items: [img("a"), img("b")], filmstrip: { virtualize: true, itemSizePx: 40 } })
        expect(viewer!.snapshot().filmstripLayout.sizes).toEqual({ neighbor: 40, current: 40 })
        viewer!.open({
            items: [img("a"), img("b")],
            filmstrip: { virtualize: true, itemSizePx: { neighbor: 20, current: 30 } },
        })
        expect(viewer!.snapshot().filmstripLayout.sizes).toEqual({ neighbor: 20, current: 30 })
        viewer!.open({
            items: [img("a"), img("b")],
            filmstrip: { virtualize: true, itemSizePx: { neighbor: 0, current: Number.NaN } },
        })
        expect(viewer!.snapshot().filmstripLayout.sizes).toEqual(filmstripItemSizes())
        viewer!.open({
            items: [img("a"), img("b")],
            filmstrip: { virtualize: true, itemSizePx: { neighbor: 20, current: -1 } },
        })
        expect(viewer!.snapshot().filmstripLayout.sizes).toEqual({
            neighbor: 20,
            current: filmstripItemSizes().current,
        })
    })

    it("filmstrip default pitches use cap 160 and current gap 8", () => {
        expect(DEFAULT_FILMSTRIP_GAP_PX).toBe(2)
        expect(DEFAULT_FILMSTRIP_CURRENT_GAP_PX).toBe(8)
        expect(DEFAULT_FILMSTRIP_CURRENT_ITEM_SIZE_PX).toBe(160)
        expect(filmstripItemSizes()).toEqual({ neighbor: 46, current: 168 })
        expect(filmstripItemSizes({ neighbor: 20, current: 30, gap: 1, currentGap: 4 })).toEqual({
            neighbor: 21,
            current: 34,
        })
    })

    it("filmstripExplicitItemSize is true only for a valid itemSizePx", () => {
        expect(viewer!.snapshot().filmstripLayout.explicitItemSize).toBe(false)
        viewer!.open({ items: [img("a"), img("b")], filmstrip: { virtualize: true } })
        expect(viewer!.snapshot().filmstripLayout.explicitItemSize).toBe(false)
        viewer!.open({ items: [img("a"), img("b")], filmstrip: { virtualize: true, itemSizePx: 40 } })
        expect(viewer!.snapshot().filmstripLayout.explicitItemSize).toBe(true)
        viewer!.open({
            items: [img("a"), img("b")],
            filmstrip: { virtualize: true, itemSizePx: { neighbor: 20, current: 30 } },
        })
        expect(viewer!.snapshot().filmstripLayout.explicitItemSize).toBe(true)
        viewer!.open({
            items: [img("a"), img("b")],
            filmstrip: { virtualize: true, itemSizePx: { neighbor: 0, current: Number.NaN } },
        })
        expect(viewer!.snapshot().filmstripLayout.explicitItemSize).toBe(false)
        viewer!.open({ items: [img("a"), img("b")], filmstrip: true })
        expect(viewer!.snapshot().filmstripLayout.explicitItemSize).toBe(false)
    })

    it("filmstrip object defaults and boolean paths do not virtualize", () => {
        expect(viewer!.snapshot().filmstripLayout).toEqual({
            virtualize: false,
            sizes: { neighbor: DEFAULT_FILMSTRIP_ITEM_SIZE_PX, current: DEFAULT_FILMSTRIP_ITEM_SIZE_PX },
            explicitItemSize: false,
            overscan: DEFAULT_FILMSTRIP_OVERSCAN,
        })
        expect(viewer!.filmstripThumbSrc()).toBeUndefined()
        viewer!.open({ items: [img("a"), img("b")] })
        expect(viewer!.snapshot().filmstrip).toBe(true)
        expect(viewer!.snapshot().filmstripLayout.virtualize).toBe(false)
        expect(viewer!.snapshot().filmstripLayout.sizes.current).toBe(DEFAULT_FILMSTRIP_ITEM_SIZE_PX)
        expect(viewer!.snapshot().filmstripLayout.overscan).toBe(DEFAULT_FILMSTRIP_OVERSCAN)
        viewer!.open({ items: [img("a"), img("b")], filmstrip: { itemSizePx: 32, overscan: 1 } })
        expect(viewer!.snapshot().filmstrip).toBe(true)
        expect(viewer!.snapshot().filmstripLayout.virtualize).toBe(false)
        expect(viewer!.snapshot().filmstripLayout.sizes.current).toBe(32)
        expect(viewer!.snapshot().filmstripLayout.overscan).toBe(1)
        viewer!.open({ items: [img("a"), img("b")], filmstrip: false })
        expect(viewer!.snapshot().filmstrip).toBe(false)
        expect(viewer!.snapshot().filmstripLayout.virtualize).toBe(false)
        viewer!.open({
            items: [img("a"), img("b")],
            filmstrip: { virtualize: true, itemSizePx: 40, overscan: 2 },
        })
        expect(viewer!.snapshot().filmstripLayout.virtualize).toBe(true)
        expect(viewer!.snapshot().filmstripLayout.overscan).toBe(2)
        viewer!.open({ items: [img("a"), img("b")], filmstrip: true })
        expect(viewer!.snapshot().filmstripLayout.virtualize).toBe(false)
        expect(viewer!.snapshot().filmstripLayout.sizes.current).toBe(DEFAULT_FILMSTRIP_ITEM_SIZE_PX)
        expect(viewer!.filmstripThumbSrc()).toBeUndefined()
    })

    it("filmstripMaxWidth defaults compact and can be set to full width", () => {
        viewer!.open({ items: [img("a"), img("b")] })
        expect(viewer!.snapshot().filmstripMaxWidth).toBe("36%")
        viewer!.open({ items: [img("a"), img("b")], filmstripMaxWidth: "100%" })
        expect(viewer!.snapshot().filmstripMaxWidth).toBe("100%")
        let ticks = 0
        viewer!.subscribe(() => {
            ticks += 1
        })
        viewer!.setFilmstripMaxWidth("24rem")
        expect(viewer!.snapshot().filmstripMaxWidth).toBe("24rem")
        expect(ticks).toBe(1)
        viewer!.setFilmstripMaxWidth("  24rem  ")
        expect(ticks).toBe(1)
        viewer!.setFilmstripMaxWidth("   ")
        expect(viewer!.snapshot().filmstripMaxWidth).toBe(MEDIA_FILMSTRIP_MAX_WIDTH_DEFAULT)
        expect(ticks).toBe(2)
    })

    it("decodeFn and decodeBudget round-trip", () => {
        expect(viewer!.decodeFn()).toBeUndefined()
        expect(viewer!.decodeBudget()).toEqual({
            active: DEFAULT_DECODE_BUDGET_ACTIVE,
            peek: DEFAULT_DECODE_BUDGET_PEEK,
            thumb: DEFAULT_DECODE_BUDGET_THUMB,
        })
        let decode = async () => null
        let custom = createMediaViewer({ decode, decodeBudget: { peek: 3 } })
        expect(custom.decodeFn()).toBe(decode)
        expect(custom.decodeBudget()).toEqual({
            active: DEFAULT_DECODE_BUDGET_ACTIVE,
            peek: 3,
            thumb: DEFAULT_DECODE_BUDGET_THUMB,
        })
        expect(custom.decodeBudget()).not.toBe(custom.decodeBudget())
        custom.destroy()
    })

    it("isGesturing defaults false; setGesturing is idempotent-notify free for same value", () => {
        expect(viewer!.isGesturing()).toBe(false)
        let n = 0
        viewer!.subscribe(() => {
            n += 1
        })
        viewer!.setGesturing(true)
        expect(viewer!.isGesturing()).toBe(true)
        viewer!.setGesturing(true)
        viewer!.setGesturing(false)
        expect(viewer!.isGesturing()).toBe(false)
        expect(n).toBe(0)
    })

    it("session does not auto-call onVisible; notifyVisible coalesces and re-fires after open", () => {
        let seen: MediaVisibleIds[] = []
        viewer!.destroy()
        viewer = createMediaViewer({
            onVisible: (ids) => {
                seen.push({ stage: ids.stage, peeks: [...ids.peeks], thumbs: [...ids.thumbs] })
            },
        })
        viewer.open({ items: [img("a"), img("b")], index: 0, filmstrip: false })
        viewer.next("next")
        viewer.setNeighbors({
            older: { id: "a", kind: "image", src: "a.jpg" },
            newer: null,
        })
        viewer.setItems([img("a"), img("b")], 1)
        expect(seen).toEqual([])
        let first: MediaVisibleIds = { stage: "a", peeks: ["b"], thumbs: [] }
        viewer.notifyVisible(first)
        expect(seen).toEqual([first])
        viewer.notifyVisible({ stage: "a", peeks: ["b"], thumbs: [] })
        expect(seen).toHaveLength(1)
        viewer.notifyVisible({ stage: "b", peeks: ["a"], thumbs: [] })
        expect(seen.at(-1)).toEqual({ stage: "b", peeks: ["a"], thumbs: [] })
        expect(seen).toHaveLength(2)
        viewer.open({ items: [img("a"), img("b")], index: 0, filmstrip: false })
        expect(seen).toHaveLength(2)
        viewer.notifyVisible({ stage: "a", peeks: ["b"], thumbs: [] })
        expect(seen).toHaveLength(3)
        expect(seen.at(-1)).toEqual(first)
    })

    it("notifyVisible coalesces by fields so a pipe item id does not collide", () => {
        let seen: MediaVisibleIds[] = []
        viewer!.destroy()
        viewer = createMediaViewer({
            onVisible: (ids) => {
                seen.push({ stage: ids.stage, peeks: [...ids.peeks], thumbs: [...ids.thumbs] })
            },
        })
        let thumbsPipe: MediaVisibleIds = { stage: "a", peeks: [], thumbs: ["|"] }
        let peeksPipe: MediaVisibleIds = { stage: "a", peeks: ["|"], thumbs: [] }
        viewer.notifyVisible(thumbsPipe)
        viewer.notifyVisible({ stage: "a", peeks: [], thumbs: ["|"] })
        expect(seen).toEqual([thumbsPipe])
        viewer.notifyVisible(peeksPipe)
        expect(seen).toEqual([thumbsPipe, peeksPipe])
        viewer.notifyVisible({ stage: "a", peeks: ["|"], thumbs: [] })
        expect(seen).toHaveLength(2)
    })

    it("gif is a valid item kind and snapshot preserves it", () => {
        viewer!.open({ items: [{ id: "g", kind: "gif", src: "g.gif", poster: "g.jpg" }] })
        expect(viewer!.snapshot().current?.kind).toBe("gif")
    })
})
