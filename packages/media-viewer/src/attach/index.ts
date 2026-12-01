import { createMediaDecodePort } from "../decode"
import { fitContain, stageContentSize } from "../layout"
import { createMediaShell, type MediaShell } from "../shell"
import {
    mediaPagerFieldActive,
    mediaSwipeParallaxScale,
    mediaSwipeParallaxTransformStyle,
    mediaSwipeParallaxX,
} from "../swipe"
import { createMediaSwipe, type MediaSwipe } from "../swipe-controller"
import type { MediaViewerAttach, MediaViewerNavFrom, MediaVisibleIds } from "../types"
import { createMediaImageZoom, type MediaImageZoom } from "../zoom-controller"
import { createChrome } from "./chrome"
import { createChromeIdle, type ChromeIdle } from "../chrome-idle"
import { isZoomable, readPadding, viewportFallback } from "./css"
import { createFilmstripDom } from "./filmstrip-dom"
import { createGhostFlight } from "./ghost-flight"
import { createOverlay, type AttachOverlayNodes } from "./overlay"
import { createPanes } from "./panes"
import { createZoomInput, type AttachZoomInput } from "./zoom-input"

export type MediaPaneState = "loading" | "ready" | "error"

export type MediaPaneStateEvent = { id: string; state: MediaPaneState }

export type AttachMediaViewerOpts = {
    getGhostHost?: () => HTMLElement | null
    getHistoryClipRoot?: () => HTMLElement | null
    ariaLabel?: string
    // G2: false hides the native <video> controls so the host can render its own bar (default true)
    nativeVideoControls?: boolean
    // G3: active pane lifecycle; on "error" the pane keeps data-yorozu-media-error so hosts can show a retry
    onPaneState?: (event: MediaPaneStateEvent) => void
}

export function attachMediaViewer(
    viewer: MediaViewerAttach,
    root: HTMLElement,
    opts?: AttachMediaViewerOpts,
): () => void {
    root.setAttribute("data-yorozu-media-root", "")

    let detached = false
    let painting = false
    let paintQueued = false
    let startedOpen = false
    let lastContentId: string | null = null
    let rafId: number | null = null
    let shell: MediaShell | null = null

    let paintedOpenGen = -1
    let chromeHidden = false
    let idle: ChromeIdle | null = null
    let chromeListeners = new Set<(hidden: boolean) => void>()

    function setChromeHiddenState(hidden: boolean): void {
        if (hidden === chromeHidden) return
        if (hidden && (shell?.openPhase() !== "open" || swipe.dismissing())) return
        chromeHidden = hidden
        let nodes = overlayNodes()
        if (nodes) applyChromeHidden(nodes)
        for (let listener of chromeListeners) listener(chromeHidden)
    }

    function startIdle(): void {
        idle?.destroy()
        idle = null
        // without chromeAutoHideMs the tap toggle is the only control: pointer moves never change visibility
        let delayMs = viewer.chromeAutoHideMs()
        if (delayMs <= 0) return
        idle = createChromeIdle({ delayMs, onChange: setChromeHiddenState })
        idle.show()
    }

    const CHROME_SLOTS: string =
        "[data-yorozu-media-header], [data-yorozu-media-footer], [data-yorozu-media-chrome], [data-yorozu-media-filmstrip-clip]"

    function onIdlePointer(e: PointerEvent): void {
        if (!idle) return
        let onChrome = e.target instanceof Element && e.target.closest(CHROME_SLOTS) != null
        if (e.pointerType === "touch") {
            // taps toggle through the click handler; a touch only restarts the timer while the chrome is shown
            if (!idle.hidden()) idle.poke("touch")
            return
        }
        if (onChrome) idle.pin("hover")
        else idle.unpin("hover")
        // the click after a mouse press toggles; the press itself must not re-show hidden chrome first
        if (e.type === "pointerdown" && idle.hidden()) return
        idle.poke("pointer")
    }

    function onIdleKey(): void {
        idle?.poke("key")
    }

    function reducedMotion(): boolean {
        return viewer.reducedMotion()
    }

    function ghostHost(): HTMLElement {
        return opts?.getGhostHost?.() ?? document.body
    }

    let zoom: MediaImageZoom = createMediaImageZoom({ prefersReducedMotion: reducedMotion })
    zoom.onChange(() => scheduleRender())
    let swipe: MediaSwipe = createMediaSwipe({
        getEnabled: (): boolean => {
            if (!overlayNodes() || !viewer.snapshot().open) return false
            if (shell && shell.openPhase() !== "open") return false
            let current = viewer.snapshot().current
            if (isZoomable(current) && zoom.isZoomed()) return false
            return true
        },
        getCanOlder: (): boolean => viewer.snapshot().canOlder,
        getCanNewer: (): boolean => viewer.snapshot().canNewer,
        getPrefersReducedMotion: reducedMotion,
        getViewport: (): { width: number; height: number } => {
            let viewport = overlayNodes()?.viewport
            if (viewport) {
                let box = viewport.getBoundingClientRect()
                let width = box.width || viewport.clientWidth
                let height = box.height || viewport.clientHeight
                if (width > 0 && height > 0) return { width, height }
            }
            return viewportFallback()
        },
        onOlder: (): void => {
            viewer.prev("swipe")
        },
        onNewer: (): void => {
            viewer.next("swipe")
        },
        onClose: (): void => {
            requestViewerClose()
        },
        willRebaseNav: (dir: "older" | "newer"): boolean => {
            let snap = viewer.snapshot()
            if (dir === "older") return snap.index > 0
            return snap.index < snap.items.length - 1
        },
        onGestureChange: (): void => {
            syncSwipeGesturing()
        },
        onSettle: (): void => {
            afterSwipeSettle()
        },
    })
    let decodePort = createMediaDecodePort({ budget: viewer.decodeBudget() })

    let zoomInput: AttachZoomInput
    let overlayHandle = createOverlay({
        root,
        ariaLabel: (): string => opts?.ariaLabel ?? "Media viewer",
        measureZoom: (): void => zoomInput.measureZoom(),
    })

    function overlayNodes(): AttachOverlayNodes | null {
        return overlayHandle.nodes()
    }

    zoomInput = createZoomInput({
        getOverlay: (): HTMLElement | null => overlayNodes()?.overlay ?? null,
        getViewport: (): HTMLElement | null => overlayNodes()?.viewport ?? null,
        viewer,
        zoom,
        swipe,
        isDetached: (): boolean => detached,
        scheduleRender,
    })

    let ghostFlight = createGhostFlight({
        getOverlay: (): HTMLElement | null => overlayNodes()?.overlay ?? null,
        getViewport: (): HTMLElement | null => overlayNodes()?.viewport ?? null,
        getGhostHost: ghostHost,
        getHistoryClipRoot: (): HTMLElement | null => opts?.getHistoryClipRoot?.() ?? null,
        viewer,
        isDetached: (): boolean => detached,
        applyOverlayAttrs,
    })

    let panes = createPanes({
        getStrip: (): HTMLElement | null => overlayNodes()?.strip ?? null,
        viewer,
        decodePort,
        isDetached: (): boolean => detached,
        reducedMotion,
        measureZoom: (): void => zoomInput.measureZoom(),
        nativeVideoControls: (): boolean => opts?.nativeVideoControls ?? true,
        onPaneState: (event: { id: string; state: "loading" | "ready" | "error" }): void => opts?.onPaneState?.(event),
    })

    let filmstrip = createFilmstripDom({
        getOverlay: (): HTMLElement | null => overlayNodes()?.overlay ?? null,
        getViewport: (): HTMLElement | null => overlayNodes()?.viewport ?? null,
        getAbortSignal: (): AbortSignal | null => overlayHandle.abortSignal(),
        viewer,
        swipe,
        decodePort,
        isDetached: (): boolean => detached,
        emitVisible,
        openPhase: (): "opening" | "open" | "closing" | null => shell?.openPhase() ?? null,
    })

    let chrome = createChrome({
        getHeader: (): HTMLElement | null => overlayNodes()?.header ?? null,
        getFooter: (): HTMLElement | null => overlayNodes()?.footer ?? null,
        getChromeEl: (): HTMLElement | null => overlayNodes()?.chromeEl ?? null,
        viewer,
        zoom,
        requestClose: requestViewerClose,
        forceClose: forceViewerClose,
        scheduleRender,
        openPhase: (): "opening" | "open" | "closing" | null => shell?.openPhase() ?? null,
        chromeVisibility: {
            hidden: (): boolean => chromeHidden,
            set: (hidden: boolean): void => {
                if (!idle) return setChromeHiddenState(hidden)
                if (hidden) idle.hide()
                else idle.show()
            },
            pin: (reason: string): void => idle?.pin(reason),
            unpin: (reason: string): void => idle?.unpin(reason),
            subscribe: (listener: (hidden: boolean) => void): (() => void) => {
                chromeListeners.add(listener)
                return (): void => {
                    chromeListeners.delete(listener)
                }
            },
        },
    })

    function cancelRaf(): void {
        if (rafId == null) return
        if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(rafId)
        rafId = null
    }

    function needsLiveRender(): boolean {
        return swipe.gesturing() || swipe.settling() || swipe.dismissing()
    }

    function scheduleRender(): void {
        if (detached || overlayNodes() == null) return
        if (rafId != null) return
        const frame = (cb: FrameRequestCallback): number => {
            if (typeof requestAnimationFrame === "function") return requestAnimationFrame(cb)
            return setTimeout(() => cb(0), 0) as unknown as number
        }
        rafId = frame(() => {
            rafId = null
            applyOverlayAttrs()
            if (viewer.snapshot().filmstrip) {
                filmstrip.withMetrics(() => {
                    filmstrip.stampGeometry(viewer.snapshot())
                })
            }
            if (needsLiveRender()) scheduleRender()
        })
    }

    function paneNatural(el: Element | null): { width: number; height: number } | null {
        if (el instanceof HTMLImageElement) {
            if (el.naturalWidth > 0 && el.naturalHeight > 0) {
                return { width: el.naturalWidth, height: el.naturalHeight }
            }
            return null
        }
        if (el instanceof HTMLCanvasElement) {
            if (el.width > 0 && el.height > 0) return { width: el.width, height: el.height }
            return null
        }
        if (el instanceof HTMLVideoElement) {
            if (el.videoWidth > 0 && el.videoHeight > 0) {
                return { width: el.videoWidth, height: el.videoHeight }
            }
            return null
        }
        return null
    }

    function applyPaneParallax(): void {
        let nodes = overlayNodes()
        if (!nodes) return
        let viewport = nodes.viewport
        let live = mediaPagerFieldActive(swipe.offsetX(), swipe.offsetY(), swipe.dismissing())
        let reduced = reducedMotion()
        let vw = viewport.clientWidth || viewportFallback().width
        let offsetX = swipe.offsetX()
        let panes = nodes.strip.querySelectorAll("[data-yorozu-media-pane][data-side]")
        for (let pane of panes) {
            if (!(pane instanceof HTMLElement)) continue
            let sideRaw = pane.getAttribute("data-side")
            if (sideRaw !== "older" && sideRaw !== "active" && sideRaw !== "newer") continue
            let clip = pane.querySelector("[data-yorozu-media-clip]")
            if (!(clip instanceof HTMLElement)) continue
            let inner = clip.querySelector("[data-yorozu-media-stage], [data-yorozu-media-peek]")
            if (!(inner instanceof HTMLElement)) continue
            let content = stageContentSize(pane.clientWidth, pane.clientHeight, readPadding(pane))
            let natural = paneNatural(inner)
            if (!natural) {
                if (content.width > 0 && content.height > 0) {
                    clip.style.width = `${content.width}px`
                    clip.style.height = `${content.height}px`
                }
                inner.style.transform = ""
                continue
            }
            let fit = fitContain(natural, content)
            if (fit) {
                clip.style.width = `${fit.width}px`
                clip.style.height = `${fit.height}px`
            }
            let clipW = clip.clientWidth || fit?.width || 0
            let parallaxX = mediaSwipeParallaxX({
                offsetX,
                side: sideRaw,
                viewportWidth: vw,
                live,
                reduced,
                parallax: viewer.swipeParallax(),
            })
            let scale = mediaSwipeParallaxScale(parallaxX, clipW)
            inner.style.transform = mediaSwipeParallaxTransformStyle(parallaxX, scale)
        }
    }

    function applyOverlayAttrs(): void {
        let nodes = overlayNodes()
        if (!nodes) return
        let overlay = nodes.overlay
        let strip = nodes.strip
        let phase = shell?.openPhase() ?? "open"
        overlay.setAttribute("data-phase", phase)
        if (shell?.scrimSolid()) overlay.setAttribute("data-scrim", "")
        else overlay.removeAttribute("data-scrim")
        let hidden = shell != null && !shell.mediaRevealed() && phase !== "closing"
        if (hidden) overlay.setAttribute("data-media-hidden", "")
        else overlay.removeAttribute("data-media-hidden")
        let dismiss = swipe.dismissing() || swipe.offsetY() > 0
        if (dismiss) overlay.setAttribute("data-swipe-dismiss", "")
        else overlay.removeAttribute("data-swipe-dismiss")
        let viewport = nodes.viewport
        if (mediaPagerFieldActive(swipe.offsetX(), swipe.offsetY(), swipe.dismissing())) {
            viewport.setAttribute("data-pager-field", "")
        } else {
            viewport.removeAttribute("data-pager-field")
        }
        overlay.style.setProperty("--yorozu-media-dismiss-alpha", String(swipe.dismissOpacity()))
        overlay.style.setProperty("--yorozu-media-filmstrip-max-width", viewer.snapshot().filmstripMaxWidth)
        let next = swipe.transformStyle()
        strip.style.transform = next ?? ""
        let dir = shell?.switchDir() ?? "none"
        let key = String(shell?.switchAnimKey() ?? 0)
        if (dir === "none") {
            strip.removeAttribute("data-switch")
            strip.removeAttribute("data-switch-key")
        } else if (strip.getAttribute("data-switch") !== dir || strip.getAttribute("data-switch-key") !== key) {
            strip.removeAttribute("data-switch")
            void strip.offsetWidth
            strip.setAttribute("data-switch-key", key)
            strip.setAttribute("data-switch", dir)
        }
        applyPaneParallax()
        let zoomEl = overlay.querySelector("[data-yorozu-media-zoom]") as HTMLElement | null
        if (zoomEl) zoomEl.style.transform = zoom.transformStyle()
        applyChromeHidden(nodes)
    }

    function applyChromeHidden(nodes: AttachOverlayNodes): void {
        let hosts: HTMLElement[] = [nodes.header, nodes.footer, nodes.chromeEl]
        let clip = nodes.overlay.querySelector("[data-yorozu-media-filmstrip-clip]")
        if (clip instanceof HTMLElement) hosts.push(clip)
        if (chromeHidden) {
            nodes.overlay.setAttribute("data-chrome", "hidden")
            for (let host of hosts) host.setAttribute("aria-hidden", "true")
            return
        }
        nodes.overlay.removeAttribute("data-chrome")
        for (let host of hosts) host.removeAttribute("aria-hidden")
    }

    function toggleChromeHidden(): void {
        if (shell?.openPhase() !== "open") return
        if (swipe.dismissing()) return
        if (idle) idle.toggle()
        else setChromeHiddenState(!chromeHidden)
    }

    function onOverlayClick(e: MouseEvent): void {
        let t = e.target
        if (!(t instanceof Element)) return
        if (!t.closest("[data-yorozu-media-viewport]")) return
        if (
            t.closest(
                "[data-yorozu-media-header], [data-yorozu-media-footer], [data-yorozu-media-chrome], [data-yorozu-media-filmstrip], [data-yorozu-media-filmstrip-clip]",
            )
        ) {
            return
        }
        if (!zoomInput.takeChromeTap()) return
        if (shell?.openPhase() !== "open") return
        if (swipe.dismissing()) return
        toggleChromeHidden()
    }

    function ensureShell(): void {
        if (shell) return
        shell = createMediaShell({
            skipGhost: (): boolean => reducedMotion() || !viewer.wantsGhost("open"),
            hasOpenOrigin: (): boolean => viewer.snapshot().origin != null,
            getOpenPinnedUrl: (): string | null =>
                viewer.snapshot().origin?.imageUrl ?? viewer.snapshot().current?.src ?? null,
            runOpenGhost: ghostFlight.runOpenGhost,
            runCloseGhost: ghostFlight.runCloseGhost,
            cancelGhost: ghostFlight.cancel,
            onFinishClose: (): void => {
                if (viewer.snapshot().open) viewer.close()
            },
            lastNav: (): MediaViewerNavFrom | null => viewer.lastNav(),
        })
    }

    function requestViewerClose(closeOpts?: { ghost?: boolean }): void {
        if (!viewer.snapshot().open) return
        if (!swipe.dismissing()) overlayHandle.clearLinger()
        let wants = viewer.beginClose(closeOpts)
        applyOverlayAttrs()
        if (!wants) {
            ghostFlight.cancel()
            tearDownOverlay()
            viewer.close()
            return
        }
        if (shell) {
            void shell.requestClose()
            return
        }
        tearDownOverlay()
        viewer.close()
    }

    function forceViewerClose(): void {
        overlayHandle.clearLinger()
        ghostFlight.cancel()
        tearDownOverlay({ linger: false })
        overlayHandle.clearLinger()
        if (viewer.snapshot().open) viewer.forceClose()
    }

    function syncSwipeGesturing(): void {
        let on = swipe.gesturing() || swipe.settling() || swipe.dismissing()
        viewer.setGesturing(on)
        if (on) {
            decodePort.pausePeeksAndThumbs()
            return
        }
        decodePort.resume()
    }

    function afterSwipeSettle(): void {
        syncSwipeGesturing()
        if (detached || overlayNodes() == null || overlayHandle.abortSignal() == null) return
        if (viewer.isGesturing()) return
        if (viewer.decodeFn()) {
            let snap = viewer.snapshot()
            panes.paintPanes(snap)
            filmstrip.refreshThumbsAfterSettle()
        }
        emitVisible()
    }

    function visibleIds(): MediaVisibleIds {
        let snap = viewer.snapshot()
        let peeks: string[] = []
        if (snap.neighbors.older) peeks.push(snap.neighbors.older.id)
        if (snap.neighbors.newer) peeks.push(snap.neighbors.newer.id)
        return {
            stage: snap.current?.id ?? "",
            peeks,
            thumbs: filmstrip.paintedThumbIds(snap),
        }
    }

    function emitVisible(): void {
        if (detached || overlayNodes() == null) return
        viewer.notifyVisible(visibleIds())
    }

    function bindZoomInputListeners(nodes: AttachOverlayNodes): void {
        let signal = overlayHandle.abortSignal()!
        nodes.viewport.addEventListener("pointerdown", zoomInput.onPointerDown, { signal })
        nodes.viewport.addEventListener("pointermove", zoomInput.onPointerMove, { signal, passive: false })
        nodes.viewport.addEventListener("pointerup", zoomInput.onPointerUp, { signal })
        nodes.viewport.addEventListener("pointercancel", zoomInput.onPointerCancel, { signal })
        nodes.viewport.addEventListener("wheel", zoomInput.onWheel, { signal, passive: false })
        nodes.overlay.addEventListener("click", onOverlayClick, { signal })
        nodes.overlay.addEventListener("pointermove", onIdlePointer, { signal, passive: true })
        nodes.overlay.addEventListener("pointerdown", onIdlePointer, { signal, passive: true })
        nodes.overlay.addEventListener("keydown", onIdleKey, { signal, capture: true })
    }

    function tearDownOverlay(unmountOpts?: { linger?: boolean }): void {
        chrome.unbindKeys()
        chrome.unmountAll()
        filmstrip.destroy()
        panes.reset()
        zoomInput.reset()
        ghostFlight.cancel()
        ghostFlight.uncover()
        let linger = unmountOpts?.linger ?? swipe.dismissing()
        swipe.reset()
        viewer.setGesturing(false)
        cancelRaf()
        zoom.reset()
        if (viewer.decodeFn()) decodePort.abortExcept([])
        let currentShell = shell
        shell = null
        currentShell?.destroy()
        if (overlayNodes() != null) {
            viewer.notifyVisible({ stage: "", peeks: [], thumbs: [] })
        }
        lastContentId = null
        startedOpen = false
        idle?.destroy()
        idle = null
        chromeHidden = false
        cancelRaf()
        overlayHandle.unmount({ linger })
    }

    function paintOpen(): void {
        let snap = viewer.snapshot()
        if (!snap.open) {
            tearDownOverlay()
            paintedOpenGen = -1
            return
        }
        let isFreshOpen = overlayNodes() == null || snap.openGen !== paintedOpenGen
        if (isFreshOpen && overlayNodes() != null) tearDownOverlay()
        let created = overlayNodes() == null
        if (created) {
            let nodes = overlayHandle.mount()
            bindZoomInputListeners(nodes)
            startedOpen = false
        }
        paintedOpenGen = snap.openGen
        ensureShell()
        panes.paintPanes(snap)
        if (snap.current?.id !== lastContentId) {
            zoomInput.clearWheelZoomRelease()
            zoom.reset()
            lastContentId = snap.current?.id ?? null
        }
        if (shell && snap.current) {
            let nav = viewer.lastNav()
            if (nav) shell.markNav(nav)
            shell.trackContentKey(`${snap.index}:${snap.current.id}`)
        }
        chrome.sync()
        filmstrip.paint(snap)
        let nodes = overlayNodes()
        if (!nodes) return
        chrome.bindKeys()
        if (created) {
            nodes.overlay.setAttribute("data-phase", "opening")
            nodes.overlay.removeAttribute("data-scrim")
            void nodes.overlay.offsetWidth
        }
        applyOverlayAttrs()
        zoomInput.measureZoom()
        if (created && !startedOpen) {
            startedOpen = true
            void shell?.startOpen().then(() => {
                if (detached) return
                applyOverlayAttrs()
                if (filmstrip.morph(viewer.snapshot()).live) return
                filmstrip.centerCurrent("instant")
            })
            nodes.overlay.focus({ preventScroll: true })
            startIdle()
        }
        emitVisible()
    }

    function paint(): void {
        if (detached) return
        if (painting) {
            paintQueued = true
            return
        }
        painting = true
        try {
            do {
                paintQueued = false
                paintOpen()
            } while (paintQueued && !detached)
        } finally {
            painting = false
        }
    }

    let unsub = viewer.subscribe(paint)
    paint()

    return (): void => {
        if (detached) return
        detached = true
        unsub()
        tearDownOverlay()
        overlayHandle.clearLinger()
        decodePort.destroy()
        swipe.destroy()
        zoom.destroy()
        ghostFlight.cancel()
    }
}
