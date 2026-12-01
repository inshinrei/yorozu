import { applyCanvasImageSource, type MediaDecodePort, type MediaDecodeRole } from "../decode"
import type { MediaViewerAttach, MediaViewerItem, MediaViewerNeighbor, MediaViewerSnapshot } from "../types"
import { isZoomable } from "./css"

export type AttachPanes = {
    paintPanes: (snap: MediaViewerSnapshot) => void
    reset: () => void
}

export function createPanes(opts: {
    getStrip: () => HTMLElement | null
    viewer: MediaViewerAttach
    decodePort: MediaDecodePort
    isDetached: () => boolean
    reducedMotion: () => boolean
    measureZoom: () => void
    nativeVideoControls?: () => boolean
    onPaneState?: (event: { id: string; state: "loading" | "ready" | "error" }) => void
}): AttachPanes {
    function paneState(pane: HTMLElement, id: string, state: "loading" | "ready" | "error"): void {
        if (state === "error") pane.setAttribute("data-yorozu-media-error", "")
        else pane.removeAttribute("data-yorozu-media-error")
        opts.onPaneState?.({ id, state })
    }

    let paneKeys = new WeakMap<HTMLElement, string>()
    let paneIds: { older?: string; active?: string; newer?: string } = {}
    let paintedItemsRev = -1

    function placePane(el: HTMLElement, side: "older" | "active" | "newer"): void {
        let strip = opts.getStrip()
        if (!strip) return
        if (side === "older") {
            strip.insertBefore(el, strip.firstChild)
            return
        }
        if (side === "newer") {
            strip.append(el)
            return
        }
        let newer = strip.querySelector('[data-side="newer"]')
        if (newer) strip.insertBefore(el, newer)
        else strip.append(el)
    }

    function clipHost(parent: HTMLElement): HTMLElement {
        let clip = document.createElement("div")
        clip.setAttribute("data-yorozu-media-clip", "")
        parent.append(clip)
        return clip
    }

    function restampOnLoad(image: HTMLImageElement): void {
        image.addEventListener("load", () => opts.measureZoom())
        if (image.complete) opts.measureZoom()
    }

    function paneContentKey(side: string, item: MediaViewerItem | MediaViewerNeighbor): string {
        let poster = "poster" in item && item.poster ? item.poster : ""
        let alt = "alt" in item && item.alt ? item.alt : ""
        let motion = opts.reducedMotion() ? "rm" : "full"
        return `${side}:${item.id}:${item.kind}:${item.src ?? ""}:${poster}:${alt}:${motion}`
    }

    function peekBitmapSrc(item: MediaViewerNeighbor): string | null {
        if (item.kind === "video") {
            return typeof item.poster === "string" && item.poster.length > 0 ? item.poster : null
        }
        return item.src ?? null
    }

    function fillPeek(pane: HTMLElement, item: MediaViewerNeighbor, side: "older" | "newer"): void {
        let hostDecode = opts.viewer.decodeFn()
        let src = peekBitmapSrc(item)
        if (hostDecode && src) {
            let loading = document.createElement("div")
            loading.setAttribute("data-yorozu-media-loading", "")
            pane.append(loading)
            let key = paneKeys.get(pane)
            let role: MediaDecodeRole = side === "older" ? "peek-older" : "peek-newer"
            void opts.decodePort
                .request({ id: item.id, role, src, decode: hostDecode })
                .then((source: CanvasImageSource | null): void => {
                    if (opts.isDetached() || !pane.isConnected || paneKeys.get(pane) !== key) return
                    pane.replaceChildren()
                    if (source) {
                        let painted = applyCanvasImageSource(clipHost(pane), source, { peek: true, alt: "" })
                        if (painted instanceof HTMLImageElement) {
                            restampOnLoad(painted)
                            return
                        }
                    }
                    opts.measureZoom()
                })
            return
        }
        if (item.kind === "video") {
            let poster = item.poster
            if (typeof poster === "string" && poster.length > 0) {
                let image = document.createElement("img")
                image.setAttribute("data-yorozu-media-peek", "")
                image.alt = ""
                image.draggable = false
                let key = paneKeys.get(pane)
                image.onerror = (): void => {
                    if (opts.isDetached() || !pane.isConnected || paneKeys.get(pane) !== key) return
                    pane.replaceChildren()
                }
                clipHost(pane).append(image)
                image.src = poster
                restampOnLoad(image)
                return
            }
            let loading = document.createElement("div")
            loading.setAttribute("data-yorozu-media-loading", "")
            pane.append(loading)
            return
        }
        if (item.src) {
            let image = document.createElement("img")
            image.setAttribute("data-yorozu-media-peek", "")
            image.alt = ""
            image.draggable = false
            let key = paneKeys.get(pane)
            image.onerror = (): void => {
                if (opts.isDetached() || !pane.isConnected || paneKeys.get(pane) !== key) return
                pane.replaceChildren()
            }
            clipHost(pane).append(image)
            image.src = item.src
            restampOnLoad(image)
            return
        }
        let loading = document.createElement("div")
        loading.setAttribute("data-yorozu-media-loading", "")
        pane.append(loading)
    }

    function activeBitmapSrc(item: MediaViewerItem | MediaViewerNeighbor): string | null {
        if (item.kind === "gif" && opts.reducedMotion()) {
            return item.poster || item.src || null
        }
        return item.src || null
    }

    function fillActive(pane: HTMLElement, item: MediaViewerItem | MediaViewerNeighbor): void {
        pane.removeAttribute("data-yorozu-media-error")
        if (item.kind === "video") {
            let video = document.createElement("video")
            video.setAttribute("data-yorozu-media-stage", "")
            video.controls = opts.nativeVideoControls?.() ?? true
            video.autoplay = true
            video.playsInline = true
            video.setAttribute("playsinline", "")
            if (item.src) video.src = item.src
            if ("poster" in item && item.poster) video.poster = item.poster
            let loading = document.createElement("div")
            loading.setAttribute("data-yorozu-media-loading", "")
            let clip = clipHost(pane)
            clip.append(video)
            pane.append(loading)
            let restampClip = (): void => {
                opts.measureZoom()
            }
            let clearLoading = (): void => {
                loading.remove()
                video.removeEventListener("loadeddata", clearLoading)
                restampClip()
            }
            video.addEventListener("loadedmetadata", restampClip)
            video.addEventListener("loadeddata", clearLoading)
            paneState(pane, item.id, "loading")
            video.addEventListener("loadeddata", (): void => paneState(pane, item.id, "ready"), { once: true })
            video.addEventListener(
                "error",
                (): void => {
                    if (opts.isDetached() || !pane.isConnected) return
                    loading.remove()
                    paneState(pane, item.id, "error")
                },
                { once: true },
            )
            return
        }
        let src = activeBitmapSrc(item)
        if (!src) {
            let loading = document.createElement("div")
            loading.setAttribute("data-yorozu-media-loading", "")
            pane.append(loading)
            return
        }
        let hostDecode = opts.viewer.decodeFn()
        let zoomable = isZoomable(item)
        let host: HTMLElement = pane
        if (zoomable) {
            let wrap = document.createElement("div")
            wrap.setAttribute("data-yorozu-media-zoom", "")
            pane.append(wrap)
            host = wrap
        }
        host = clipHost(host)
        if (hostDecode) {
            let loading = document.createElement("div")
            loading.setAttribute("data-yorozu-media-loading", "")
            host.append(loading)
            let key = paneKeys.get(pane)
            let alt = "alt" in item && item.alt ? item.alt : ""
            void opts.decodePort
                .request({ id: item.id, role: "active", src, decode: hostDecode })
                .then((source: CanvasImageSource | null): void => {
                    if (opts.isDetached() || !pane.isConnected || paneKeys.get(pane) !== key) return
                    host.replaceChildren()
                    if (source) {
                        let painted = applyCanvasImageSource(host, source, { stage: true, alt })
                        if (painted instanceof HTMLImageElement) {
                            restampOnLoad(painted)
                            return
                        }
                    }
                    opts.measureZoom()
                })
            return
        }
        let image = document.createElement("img")
        image.setAttribute("data-yorozu-media-stage", "")
        image.alt = "alt" in item && item.alt ? item.alt : ""
        image.draggable = false
        let key = paneKeys.get(pane)
        paneState(pane, item.id, "loading")
        image.onerror = (): void => {
            if (opts.isDetached() || !pane.isConnected || paneKeys.get(pane) !== key) return
            pane.replaceChildren()
            paneState(pane, item.id, "error")
        }
        image.addEventListener(
            "load",
            (): void => {
                if (paneKeys.get(pane) === key) paneState(pane, item.id, "ready")
            },
            { once: true },
        )
        host.append(image)
        image.src = src
        restampOnLoad(image)
    }

    function syncPane(
        side: "older" | "active" | "newer",
        item: MediaViewerItem | MediaViewerNeighbor | null,
        keep: Set<string>,
    ): void {
        let strip = opts.getStrip()
        if (!strip) return
        let existing = strip.querySelector(`[data-side="${side}"]`) as HTMLElement | null
        let prevId = paneIds[side]
        if (item == null) {
            existing?.remove()
            delete paneIds[side]
            if (opts.viewer.decodeFn() && prevId && !keep.has(prevId)) opts.decodePort.abort(prevId)
            return
        }
        let key = paneContentKey(side, item)
        if (!existing) {
            existing = document.createElement("div")
            existing.setAttribute("data-yorozu-media-pane", "")
            existing.setAttribute("data-side", side)
            placePane(existing, side)
        } else if (paneKeys.get(existing) === key) {
            if (!existing.hasAttribute("data-yorozu-media-error")) return
            if (opts.viewer.itemsRev() === paintedItemsRev) return
        } else if (opts.viewer.decodeFn() && prevId && !keep.has(prevId)) {
            opts.decodePort.abort(prevId)
        }
        paneIds[side] = item.id
        paneKeys.set(existing, key)
        existing.replaceChildren()
        if (side === "active") fillActive(existing, item)
        else fillPeek(existing, item, side)
    }

    function paintPanes(snap: MediaViewerSnapshot): void {
        let keep = new Set<string>()
        if (snap.neighbors.older) keep.add(snap.neighbors.older.id)
        if (snap.current) keep.add(snap.current.id)
        if (snap.neighbors.newer) keep.add(snap.neighbors.newer.id)
        if (opts.viewer.decodeFn() && opts.viewer.isGesturing()) opts.decodePort.abortExcept(keep)
        syncPane("older", snap.neighbors.older, keep)
        syncPane("active", snap.current, keep)
        syncPane("newer", snap.neighbors.newer, keep)
        paintedItemsRev = opts.viewer.itemsRev()
    }

    function reset(): void {
        paneIds = {}
        paneKeys = new WeakMap()
        paintedItemsRev = -1
    }

    return { paintPanes, reset }
}
