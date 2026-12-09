import {
    SCROLL_AREA_IDLE_MS,
    SCROLL_AREA_INSET_PX,
    SCROLL_AREA_RAIL_PX,
    SCROLL_AREA_THUMB_MIN_PX,
    defaultScrollAreaMode,
    parseCssMs,
    parseCssPx,
    scrollDragK,
    scrollGeom,
    type ScrollAreaMode,
    type ScrollMetrics,
} from "./geometry"

/** A press on one of these inside the scroller belongs to the element, not to the rail strip over it. */
export const SCROLL_AREA_INTERACTIVE_SELECTOR: string =
    "button:not(:disabled):not([aria-disabled='true']), a[href]:not([aria-disabled='true']), input:not(:disabled):not([aria-disabled='true']), select:not(:disabled):not([aria-disabled='true']), textarea:not(:disabled):not([aria-disabled='true']), label:not([aria-disabled='true']), summary:not([aria-disabled='true']), [role=button]:not([aria-disabled='true']), [role=link]:not([aria-disabled='true']), [role=option]:not([aria-disabled='true']), [role=menuitem]:not([aria-disabled='true']), [role=tab]:not([aria-disabled='true']), [tabindex]:not([tabindex='-1']):not([aria-disabled='true']), [contenteditable='true']:not([aria-disabled='true'])"

export type ScrollAreaConfig = {
    scroller: HTMLElement
    mode?: ScrollAreaMode
    insetTop?: number | (() => number)
    insetBottom?: number | (() => number)
    reducedMotion?: () => boolean
    theme?: "auto" | "light" | "dark"
}

export type ScrollArea = {
    readonly rail: HTMLElement
    mode(): ScrollAreaMode
    setMode(mode: ScrollAreaMode): void
    update(): void
    show(): void
    destroy(): void
}

function resolveInset(value: number | (() => number) | undefined): number {
    if (typeof value === "function") return value()
    return value ?? 0
}

function setFlag(el: HTMLElement, name: string, on: boolean): void {
    if (on) el.setAttribute(name, "")
    else el.removeAttribute(name)
}

function zFor(el: HTMLElement): number {
    let n: HTMLElement | null = el
    let z = 0
    while (n && n !== document.body) {
        let cs = getComputedStyle(n)
        if (cs.position !== "static" && cs.zIndex !== "auto") {
            let v = Number(cs.zIndex)
            if (Number.isFinite(v)) z = Math.max(z, v)
        }
        n = n.parentElement
    }
    return z + 1
}

export function createScrollArea(config: ScrollAreaConfig): ScrollArea {
    let scroller = config.scroller
    let mode: ScrollAreaMode = config.mode ?? defaultScrollAreaMode()
    let alive = true
    let seenConnected = scroller.isConnected
    let hideT = 0
    let hover = false
    let overRail = false
    let dragging: { y: number } | null = null
    let ro: ResizeObserver | null = null
    let mo: MutationObserver | null = null
    let parentMo: MutationObserver | null = null
    let reducedMotion =
        config.reducedMotion ??
        ((): boolean =>
            typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches === true)

    let rail = document.createElement("div")
    rail.setAttribute("data-yorozu-scroll-rail", "")
    rail.setAttribute("aria-hidden", "true")
    rail.style.position = "fixed"
    let thumb = document.createElement("div")
    thumb.setAttribute("data-yorozu-scroll-thumb", "")
    thumb.setAttribute("aria-hidden", "true")
    rail.append(thumb)
    if (config.theme && config.theme !== "auto") rail.setAttribute("data-theme", config.theme)
    document.body.append(rail)

    function cssPx(name: string, fallback: number): number {
        return parseCssPx(getComputedStyle(rail).getPropertyValue(name), fallback)
    }

    function idleMs(): number {
        return parseCssMs(getComputedStyle(rail).getPropertyValue("--yorozu-scroll-idle"), SCROLL_AREA_IDLE_MS)
    }

    function stamp(): void {
        scroller.setAttribute("data-yorozu-scroll-area", "")
        scroller.setAttribute("data-yorozu-scroll-mode", mode)
    }

    function metrics(): ScrollMetrics {
        let r = scroller.getBoundingClientRect()
        return {
            boxTop: r.top,
            boxRight: r.right,
            boxHeight: r.height,
            boxWidth: r.width,
            clientHeight: scroller.clientHeight,
            scrollHeight: scroller.scrollHeight,
            scrollTop: scroller.scrollTop,
            insetTop: resolveInset(config.insetTop),
            insetBottom: resolveInset(config.insetBottom),
            pad: cssPx("--yorozu-scroll-inset", SCROLL_AREA_INSET_PX),
            rail: cssPx("--yorozu-scroll-rail", SCROLL_AREA_RAIL_PX),
            thumbMin: cssPx("--yorozu-scroll-thumb-min", SCROLL_AREA_THUMB_MIN_PX),
        }
    }

    function canPaint(overflow: boolean): boolean {
        return (
            mode === "overlay" &&
            scroller.isConnected &&
            overflow &&
            !scroller.closest("[inert]") &&
            getComputedStyle(scroller).visibility !== "hidden"
        )
    }

    function occludedAt(x: number, y: number): boolean {
        let stack = typeof document.elementsFromPoint === "function" ? document.elementsFromPoint(x, y) : []
        for (let el of stack) {
            if (el === rail || rail.contains(el)) continue
            if (
                el.closest(
                    "[data-yorozu-menu], [data-yorozu-confirm], [data-yorozu-date-picker], [popover]:popover-open, [role=menu], [role=dialog]",
                )
            ) {
                return true
            }
            return el !== scroller && !scroller.contains(el)
        }
        return false
    }

    function update(): void {
        if (!alive) return
        if (seenConnected && !scroller.isConnected) {
            destroy()
            return
        }
        if (scroller.isConnected) seenConnected = true
        let g = scrollGeom(metrics())
        let on = canPaint(g.overflow)
        setFlag(rail, "data-off", !on)
        if (!on) return
        rail.style.top = `${g.top}px`
        rail.style.height = `${g.len}px`
        rail.style.left = `${g.left}px`
        rail.style.zIndex = String(zFor(scroller))
        thumb.style.height = `${g.thumbLen}px`
        thumb.style.transform = `translateY(${g.thumbOffset}px)`
    }

    function show(): void {
        if (!alive) return
        update()
        setFlag(rail, "data-show", true)
        window.clearTimeout(hideT)
        if (!hover && !overRail && !dragging) {
            hideT = window.setTimeout((): void => {
                setFlag(rail, "data-show", false)
            }, idleMs())
        }
    }

    function onScroll(): void {
        show()
    }

    function onEnter(): void {
        hover = true
        show()
    }

    function onLeave(): void {
        hover = false
        show()
    }

    function onRailEnter(): void {
        overRail = true
        setFlag(rail, "data-hot", true)
        show()
    }

    function onRailLeave(): void {
        overRail = false
        if (!dragging) setFlag(rail, "data-hot", false)
        show()
    }

    function onThumbDown(e: PointerEvent): void {
        if (e.button !== 0) return
        e.preventDefault()
        e.stopPropagation()
        dragging = { y: e.clientY }
        thumb.setPointerCapture(e.pointerId)
        setFlag(rail, "data-dragging", true)
        setFlag(rail, "data-hot", true)
        setFlag(rail, "data-show", true)
        setFlag(rail, "data-pass", false)
    }

    function onThumbMove(e: PointerEvent): void {
        if (!dragging) return
        let dy = e.clientY - dragging.y
        dragging.y = e.clientY
        if (dy === 0) return
        scroller.scrollTop += dy * scrollDragK(scrollGeom(metrics()))
    }

    function onThumbStop(): void {
        if (!dragging) return
        dragging = null
        setFlag(rail, "data-dragging", false)
        if (!overRail) setFlag(rail, "data-hot", false)
        show()
    }

    function onRailWheel(e: WheelEvent): void {
        if (e.ctrlKey) return
        if (occludedAt(e.clientX, e.clientY)) return
        e.preventDefault()
        let unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? scroller.clientHeight : 1
        scroller.scrollTop += e.deltaY * unit
    }

    function setMode(next: ScrollAreaMode): void {
        if (!alive) return
        mode = next
        stamp()
        update()
    }

    function onWinScroll(e: Event): void {
        let t = e.target
        if (t === scroller) return
        if (t instanceof Node) {
            if (t === document || t === document.documentElement || t === document.body || t.contains(scroller)) {
                update()
            }
            return
        }
        update()
    }

    function inRail(e: MouseEvent): boolean {
        let r = rail.getBoundingClientRect()
        return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom
    }

    function pageToward(clientY: number): void {
        let g = scrollGeom(metrics())
        let dir = clientY < g.top + g.thumbOffset ? -1 : 1
        scroller.scrollBy({
            top: dir * scroller.clientHeight * 0.9,
            behavior: reducedMotion() ? "auto" : "smooth",
        })
        show()
    }

    function onPassMove(e: MouseEvent): void {
        if (!alive || dragging) return
        if (!rail.hasAttribute("data-show") || rail.hasAttribute("data-off")) {
            setFlag(rail, "data-pass", false)
            return
        }
        if (!inRail(e)) {
            setFlag(rail, "data-pass", false)
            if (overRail) {
                overRail = false
                setFlag(rail, "data-hot", false)
                show()
            }
            return
        }
        let pass = occludedAt(e.clientX, e.clientY) || interactiveAt(e.clientX, e.clientY)
        setFlag(rail, "data-pass", pass)
        if (pass) {
            if (overRail) {
                overRail = false
                setFlag(rail, "data-hot", false)
                show()
            }
            return
        }
        overRail = true
        setFlag(rail, "data-hot", true)
        show()
    }

    function interactiveAt(x: number, y: number): boolean {
        let t = thumb.getBoundingClientRect()
        if (x >= t.left && x <= t.right && y >= t.top && y <= t.bottom) return false
        let stack = typeof document.elementsFromPoint === "function" ? document.elementsFromPoint(x, y) : []
        for (let el of stack) {
            if (el === rail || rail.contains(el)) continue
            if (!scroller.contains(el)) return false
            let hit = el.closest(SCROLL_AREA_INTERACTIVE_SELECTOR)
            if (hit === null || hit === scroller || !scroller.contains(hit)) return false
            return hit.getBoundingClientRect().height < scroller.clientHeight
        }
        return false
    }

    function onPassDown(e: PointerEvent): void {
        if (!alive || dragging) return
        onPassMove(e)
        if (e.button !== 0) return
        if (rail.hasAttribute("data-pass")) return
        if (!rail.hasAttribute("data-show") || rail.hasAttribute("data-off")) return
        if (!inRail(e)) return
        if (e.target === thumb || (e.target instanceof Node && thumb.contains(e.target))) return
        if (occludedAt(e.clientX, e.clientY)) return
        e.preventDefault()
        e.stopPropagation()
        pageToward(e.clientY)
    }

    function destroy(): void {
        if (!alive) return
        alive = false
        window.clearTimeout(hideT)
        dragging = null
        ro?.disconnect()
        mo?.disconnect()
        parentMo?.disconnect()
        window.removeEventListener("resize", update)
        window.removeEventListener("scroll", onWinScroll, true)
        window.removeEventListener("pointermove", onPassMove, true)
        window.removeEventListener("pointerover", onPassMove, true)
        window.removeEventListener("pointerdown", onPassDown, true)
        scroller.removeEventListener("scroll", onScroll)
        scroller.removeEventListener("pointerenter", onEnter)
        scroller.removeEventListener("pointerleave", onLeave)
        rail.removeEventListener("pointerenter", onRailEnter)
        rail.removeEventListener("pointerleave", onRailLeave)
        rail.removeEventListener("wheel", onRailWheel)
        thumb.removeEventListener("pointerdown", onThumbDown)
        thumb.removeEventListener("pointermove", onThumbMove)
        thumb.removeEventListener("pointerup", onThumbStop)
        thumb.removeEventListener("lostpointercapture", onThumbStop)
        rail.remove()
        scroller.removeAttribute("data-yorozu-scroll-area")
        scroller.removeAttribute("data-yorozu-scroll-mode")
    }

    stamp()
    scroller.addEventListener("scroll", onScroll, { passive: true })
    scroller.addEventListener("pointerenter", onEnter)
    scroller.addEventListener("pointerleave", onLeave)
    rail.addEventListener("pointerenter", onRailEnter)
    rail.addEventListener("pointerleave", onRailLeave)
    rail.addEventListener("wheel", onRailWheel, { passive: false })
    thumb.addEventListener("pointerdown", onThumbDown)
    thumb.addEventListener("pointermove", onThumbMove)
    thumb.addEventListener("pointerup", onThumbStop)
    thumb.addEventListener("lostpointercapture", onThumbStop)
    window.addEventListener("resize", update)
    window.addEventListener("scroll", onWinScroll, true)
    window.addEventListener("pointermove", onPassMove, true)
    window.addEventListener("pointerover", onPassMove, true)
    window.addEventListener("pointerdown", onPassDown, true)

    if (typeof ResizeObserver === "function") {
        ro = new ResizeObserver((): void => {
            update()
        })
        ro.observe(scroller)
        if (scroller.firstElementChild) ro.observe(scroller.firstElementChild)
    }

    if (typeof MutationObserver === "function") {
        mo = new MutationObserver((): void => {
            update()
        })
        mo.observe(scroller, { childList: true })
        if (scroller.parentNode) {
            parentMo = new MutationObserver((): void => {
                if (!scroller.isConnected) destroy()
            })
            parentMo.observe(scroller.parentNode, { childList: true })
        }
    }

    update()

    return {
        rail,
        mode(): ScrollAreaMode {
            return mode
        },
        setMode,
        update,
        show,
        destroy,
    }
}
