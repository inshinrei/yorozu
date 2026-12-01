import {
    DEFAULT_DECODE_BUDGET_ACTIVE,
    DEFAULT_DECODE_BUDGET_PEEK,
    DEFAULT_DECODE_BUDGET_THUMB,
    type MediaDecodeBudget,
    type MediaDecodeRequest,
} from "./decode"
import type {
    FilmstripItemSizes,
    MediaViewerAttach,
    MediaViewerChromeSlots,
    MediaViewerItem,
    MediaViewerNavFrom,
    MediaViewerNeighbor,
    MediaViewerOpenOpts,
    MediaViewerOrigin,
    MediaViewerSessionOpts,
    MediaViewerSnapshot,
    MediaVisibleIds,
} from "./types"

export const MEDIA_FILMSTRIP_MAX_WIDTH_DEFAULT: string = "36%"
export const DEFAULT_FILMSTRIP_ITEM_SIZE_PX: number = 44
export const DEFAULT_FILMSTRIP_CURRENT_ITEM_SIZE_PX: number = 160
export const DEFAULT_FILMSTRIP_GAP_PX: number = 2
export const DEFAULT_FILMSTRIP_CURRENT_GAP_PX: number = 8
export const DEFAULT_FILMSTRIP_THUMB_HEIGHT_PX: number = 64
export const DEFAULT_FILMSTRIP_OVERSCAN: number = 4

export type {
    FilmstripItemSizes,
    MediaFilmstripLayout,
    MediaFilmstripOpts,
    MediaKind,
    MediaViewer,
    MediaViewerAttach,
    MediaViewerChrome,
    MediaViewerChromeApi,
    MediaViewerChromeSlots,
    MediaViewerItem,
    MediaViewerNavFrom,
    MediaViewerNeighbor,
    MediaViewerOpenOpts,
    MediaViewerOrigin,
    MediaViewerSessionOpts,
    MediaViewerSnapshot,
    MediaVisibleIds,
} from "./types"

export function filmstripItemSizes(opts?: {
    neighbor?: number
    current?: number
    gap?: number
    currentGap?: number
}): FilmstripItemSizes {
    let gap = opts?.gap ?? DEFAULT_FILMSTRIP_GAP_PX
    let currentGap = opts?.currentGap ?? DEFAULT_FILMSTRIP_CURRENT_GAP_PX
    return {
        neighbor: (opts?.neighbor ?? DEFAULT_FILMSTRIP_ITEM_SIZE_PX) + gap,
        current: (opts?.current ?? DEFAULT_FILMSTRIP_CURRENT_ITEM_SIZE_PX) + currentGap,
    }
}

function isPositiveFinite(n: unknown): n is number {
    return typeof n === "number" && Number.isFinite(n) && n > 0
}

function filmstripItemSizeIsExplicit(itemSizePx: unknown): boolean {
    if (typeof itemSizePx === "number") return isPositiveFinite(itemSizePx)
    if (itemSizePx != null && typeof itemSizePx === "object") {
        let raw = itemSizePx as { neighbor?: unknown; current?: unknown }
        return isPositiveFinite(raw.neighbor) || isPositiveFinite(raw.current)
    }
    return false
}

function resolveFilmstripItemSizes(itemSizePx: unknown, virtualize: boolean): FilmstripItemSizes {
    if (typeof itemSizePx === "number" && isPositiveFinite(itemSizePx)) {
        return { neighbor: itemSizePx, current: itemSizePx }
    }
    if (itemSizePx != null && typeof itemSizePx === "object") {
        let raw = itemSizePx as { neighbor?: unknown; current?: unknown }
        let defaults = filmstripItemSizes()
        return {
            neighbor: isPositiveFinite(raw.neighbor) ? raw.neighbor : defaults.neighbor,
            current: isPositiveFinite(raw.current) ? raw.current : defaults.current,
        }
    }
    if (virtualize) return filmstripItemSizes()
    return { neighbor: DEFAULT_FILMSTRIP_ITEM_SIZE_PX, current: DEFAULT_FILMSTRIP_ITEM_SIZE_PX }
}

function areIdArraysEqual(a: readonly string[] | undefined, b: readonly string[] | undefined): boolean {
    if (a === b) return true
    if (a === undefined || b === undefined) return false
    if (a.length !== b.length) return false
    for (let i = 0; i < a.length; i++) {
        if (a[i] !== b[i]) return false
    }
    return true
}

function visibleIdsEqual(a: MediaVisibleIds, b: MediaVisibleIds): boolean {
    return a.stage === b.stage && areIdArraysEqual(a.peeks, b.peeks) && areIdArraysEqual(a.thumbs, b.thumbs)
}

function clampIndex(index: number, length: number): number {
    if (length <= 0) return 0
    if (index < 0) return 0
    if (index > length - 1) return length - 1
    return index
}

function toNeighbor(item: MediaViewerItem | undefined): MediaViewerNeighbor | null {
    if (item == null) return null
    let neighbor: MediaViewerNeighbor = { id: item.id, kind: item.kind, src: item.src ?? null }
    if (item.poster) neighbor.poster = item.poster
    return neighbor
}

export function createMediaViewer(opts?: MediaViewerSessionOpts): MediaViewerAttach {
    let alive = true
    let openFlag = false
    let openGen = 0
    let items: MediaViewerItem[] = []
    let index = 0
    let origin: MediaViewerOrigin | null = null
    let openGhost = false
    let closeGhostOverride: boolean | undefined
    let explicitNeighbors: { older: MediaViewerNeighbor | null; newer: MediaViewerNeighbor | null } | null = null
    let olderFlag = false
    let newerFlag = false
    let chromeSlots: MediaViewerChromeSlots | null = null
    let navFrom: MediaViewerNavFrom | null = null
    let filmstripWanted = true
    let filmstripVirtualizeFlag = false
    let filmstripExplicitItemSizeFlag = false
    let filmstripSizes: FilmstripItemSizes = {
        neighbor: DEFAULT_FILMSTRIP_ITEM_SIZE_PX,
        current: DEFAULT_FILMSTRIP_ITEM_SIZE_PX,
    }
    let filmstripOverscanValue = DEFAULT_FILMSTRIP_OVERSCAN
    let filmstripThumbSrcFn: ((item: MediaViewerItem) => string | null) | undefined
    let filmstripMaxWidth = MEDIA_FILMSTRIP_MAX_WIDTH_DEFAULT
    let gesturingFlag = false
    let lastVisible: MediaVisibleIds | undefined
    let itemsRev = 0
    let listeners = new Set<() => void>()
    let decodeBudgetValue: MediaDecodeBudget = {
        active: opts?.decodeBudget?.active ?? DEFAULT_DECODE_BUDGET_ACTIVE,
        peek: opts?.decodeBudget?.peek ?? DEFAULT_DECODE_BUDGET_PEEK,
        thumb: opts?.decodeBudget?.thumb ?? DEFAULT_DECODE_BUDGET_THUMB,
    }

    function notify(): void {
        for (let listener of listeners) listener()
    }

    function reducedMotion(): boolean {
        return opts?.prefersReducedMotion?.() === true
    }

    function swipeParallax(): boolean {
        return opts?.swipeParallax !== false
    }

    function chromeAutoHideMs(): number {
        let ms = opts?.chromeAutoHideMs ?? 0
        return Number.isFinite(ms) && ms > 0 ? ms : 0
    }

    function currentItem(): MediaViewerItem | null {
        if (items.length === 0) return null
        return items[index] ?? null
    }

    function resolveNeighbors(): { older: MediaViewerNeighbor | null; newer: MediaViewerNeighbor | null } {
        if (explicitNeighbors != null) {
            return { older: explicitNeighbors.older, newer: explicitNeighbors.newer }
        }
        return {
            older: toNeighbor(items[index - 1]),
            newer: toNeighbor(items[index + 1]),
        }
    }

    function resolveFilmstrip(): boolean {
        return filmstripWanted && items.length >= 2
    }

    function applyFilmstripOpenOpts(openOpts: MediaViewerOpenOpts): void {
        filmstripThumbSrcFn = openOpts.filmstripThumbSrc
        let f = openOpts.filmstrip
        if (f === false) {
            filmstripWanted = false
            filmstripVirtualizeFlag = false
            filmstripExplicitItemSizeFlag = false
            filmstripSizes = {
                neighbor: DEFAULT_FILMSTRIP_ITEM_SIZE_PX,
                current: DEFAULT_FILMSTRIP_ITEM_SIZE_PX,
            }
            filmstripOverscanValue = DEFAULT_FILMSTRIP_OVERSCAN
            return
        }
        filmstripWanted = true
        if (f === true || f === undefined) {
            filmstripVirtualizeFlag = false
            filmstripExplicitItemSizeFlag = false
            filmstripSizes = {
                neighbor: DEFAULT_FILMSTRIP_ITEM_SIZE_PX,
                current: DEFAULT_FILMSTRIP_ITEM_SIZE_PX,
            }
            filmstripOverscanValue = DEFAULT_FILMSTRIP_OVERSCAN
            return
        }
        filmstripVirtualizeFlag = f.virtualize === true
        filmstripExplicitItemSizeFlag = filmstripItemSizeIsExplicit(f.itemSizePx)
        filmstripSizes = resolveFilmstripItemSizes(f.itemSizePx, filmstripVirtualizeFlag)
        filmstripOverscanValue =
            typeof f.overscan === "number" && Number.isFinite(f.overscan) && f.overscan >= 0
                ? f.overscan
                : DEFAULT_FILMSTRIP_OVERSCAN
    }

    function snapshot(): MediaViewerSnapshot {
        return {
            open: openFlag,
            openGen,
            items: items.slice(),
            index,
            current: currentItem(),
            neighbors: resolveNeighbors(),
            canOlder: index > 0 || olderFlag,
            canNewer: index < items.length - 1 || newerFlag,
            origin,
            ghost: openGhost,
            filmstrip: resolveFilmstrip(),
            filmstripMaxWidth,
            filmstripLayout: {
                virtualize: filmstripVirtualizeFlag,
                sizes: { neighbor: filmstripSizes.neighbor, current: filmstripSizes.current },
                explicitItemSize: filmstripExplicitItemSizeFlag,
                overscan: filmstripOverscanValue,
            },
        }
    }

    function wantsGhost(kind: "open" | "close"): boolean {
        if (reducedMotion()) return false
        if (kind === "open") return openGhost
        if (origin == null) return false
        if (closeGhostOverride !== undefined) return closeGhostOverride
        return openGhost
    }

    function open(openOpts: MediaViewerOpenOpts): void {
        if (!alive) return
        itemsRev += 1
        items = openOpts.items.slice()
        index = clampIndex(openOpts.index ?? 0, items.length)
        origin = openOpts.origin ?? null
        openGhost = openOpts.ghost === false ? false : origin != null
        closeGhostOverride = undefined
        explicitNeighbors = openOpts.neighbors ?? null
        olderFlag = openOpts.canOlder === true
        newerFlag = openOpts.canNewer === true
        chromeSlots = openOpts.chrome ?? null
        navFrom = null
        applyFilmstripOpenOpts(openOpts)
        if (typeof openOpts.filmstripMaxWidth === "string" && openOpts.filmstripMaxWidth.trim() !== "") {
            filmstripMaxWidth = openOpts.filmstripMaxWidth.trim()
        }
        lastVisible = undefined
        openGen += 1
        openFlag = true
        notify()
    }

    function beginClose(closeOpts?: { ghost?: boolean }): boolean {
        if (!alive || !openFlag) return false
        if (closeOpts != null && closeOpts.ghost !== undefined) {
            closeGhostOverride = closeOpts.ghost
        } else {
            closeGhostOverride = undefined
        }
        notify()
        return wantsGhost("close")
    }

    function finishClose(): void {
        if (!alive || !openFlag) return
        openFlag = false
        navFrom = null
        notify()
        opts?.onClose?.()
    }

    function close(): void {
        finishClose()
    }

    function forceClose(): void {
        if (!alive || !openFlag) return
        closeGhostOverride = false
        finishClose()
    }

    function setItems(nextItems: readonly MediaViewerItem[], nextIndex?: number): void {
        if (!alive) return
        itemsRev += 1
        let prevId = currentItem()?.id
        items = nextItems.slice()
        if (nextIndex !== undefined) {
            index = clampIndex(nextIndex, items.length)
        } else if (prevId != null) {
            let found = items.findIndex((item) => item.id === prevId)
            index = found >= 0 ? found : clampIndex(index, items.length)
        } else {
            index = clampIndex(index, items.length)
        }
        notify()
    }

    function setNeighbors(neighbors: { older: MediaViewerNeighbor | null; newer: MediaViewerNeighbor | null }): void {
        if (!alive) return
        explicitNeighbors = { older: neighbors.older, newer: neighbors.newer }
        notify()
    }

    function setCanNav(can: { older?: boolean; newer?: boolean }): void {
        if (!alive) return
        if (can.older !== undefined) olderFlag = can.older
        if (can.newer !== undefined) newerFlag = can.newer
        notify()
    }

    function prev(from: MediaViewerNavFrom = "key"): void {
        if (!alive || !openFlag) return
        if (index > 0) {
            index -= 1
            navFrom = from
            notify()
            let item = currentItem()
            if (item != null) opts?.onIndexChange?.(index, item)
            return
        }
        if (olderFlag) {
            navFrom = from
            opts?.onRequestOlder?.()
            notify()
            return
        }
    }

    function next(from: MediaViewerNavFrom = "key"): void {
        if (!alive || !openFlag) return
        if (index < items.length - 1) {
            index += 1
            navFrom = from
            notify()
            let item = currentItem()
            if (item != null) opts?.onIndexChange?.(index, item)
            return
        }
        if (newerFlag) {
            navFrom = from
            opts?.onRequestNewer?.()
            notify()
            return
        }
    }

    function goTo(target: number): void {
        if (!alive || !openFlag) return
        let nextIdx = clampIndex(target, items.length)
        if (nextIdx === index) return
        index = nextIdx
        navFrom = "jump"
        notify()
        let item = currentItem()
        if (item != null) opts?.onIndexChange?.(index, item)
    }

    function setFilmstrip(on: boolean): void {
        if (!alive) return
        if (filmstripWanted === on) return
        filmstripWanted = on
        notify()
    }

    function setFilmstripMaxWidth(width: string): void {
        if (!alive) return
        let next = width.trim()
        if (next === "") next = MEDIA_FILMSTRIP_MAX_WIDTH_DEFAULT
        if (filmstripMaxWidth === next) return
        filmstripMaxWidth = next
        notify()
    }

    function filmstripThumbSrc(): ((item: MediaViewerItem) => string | null) | undefined {
        return filmstripThumbSrcFn
    }

    function chrome(): MediaViewerChromeSlots | null {
        return chromeSlots
    }

    function lastNav(): MediaViewerNavFrom | null {
        return navFrom
    }

    function decodeFn(): ((req: MediaDecodeRequest) => Promise<CanvasImageSource | null>) | undefined {
        return opts?.decode
    }

    function decodeBudget(): MediaDecodeBudget {
        return {
            active: decodeBudgetValue.active,
            peek: decodeBudgetValue.peek,
            thumb: decodeBudgetValue.thumb,
        }
    }

    function isGesturing(): boolean {
        return gesturingFlag
    }

    function setGesturing(on: boolean): void {
        if (!alive) return
        gesturingFlag = on
    }

    function notifyVisible(ids: MediaVisibleIds): void {
        if (!alive) return
        let next: MediaVisibleIds = {
            stage: ids.stage,
            peeks: ids.peeks.slice(),
            thumbs: ids.thumbs.slice(),
        }
        if (lastVisible != null && visibleIdsEqual(lastVisible, next)) return
        lastVisible = next
        opts?.onVisible?.(next)
    }

    function subscribe(listener: () => void): () => void {
        if (!alive) return () => {}
        listeners.add(listener)
        return () => {
            listeners.delete(listener)
        }
    }

    function destroy(): void {
        if (!alive) return
        alive = false
        openFlag = false
        navFrom = null
        lastVisible = undefined
        notify()
        listeners.clear()
    }

    return {
        open,
        beginClose,
        close,
        forceClose,
        setItems,
        setNeighbors,
        setCanNav,
        prev,
        next,
        goTo,
        setFilmstrip,
        setFilmstripMaxWidth,
        reducedMotion,
        swipeParallax,
        chromeAutoHideMs,
        filmstripThumbSrc,
        chrome,
        lastNav,
        wantsGhost,
        subscribe,
        snapshot,
        decodeFn,
        decodeBudget,
        isGesturing,
        setGesturing,
        notifyVisible,
        itemsRev: (): number => itemsRev,
        destroy,
    }
}
