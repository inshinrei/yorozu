import {
    createFade,
    createPopover,
    createStackLayer,
    defaultLevel,
    FADE_MS,
    STACK_LAYER_MS,
    type AnimationLevel,
    type Fade,
    type Popover,
    type StackAxis,
} from "@yorozu/animations"
import { bindToastItem } from "./bind"
import {
    TOAST_ENTER_MS,
    TOAST_EXIT_MS,
    TOAST_SCALE,
    TOAST_STACK_MAX_BEHIND,
    type ToastAnchor,
    type ToastBody,
    type ToastContent,
    type ToastPlacement,
    type ToastRecord,
    type ToastSession,
} from "./session"

export type AttachToastRootOpts = {
    level?: () => AnimationLevel
    prefersReducedMotion?: () => boolean
    /**
     * Render the close "×" button. Default `true`. `false` paints no button and
     * the toast drops the close gutter (`data-no-close`). A function decides per toast.
     */
    closeButton?: boolean | ((record: ToastRecord<ToastContent>) => boolean)
}

const TOAST_ANCHOR_OFFSET: number = 8
const TOAST_ANCHOR_MARGIN: number = 12
const TOAST_REDUCED_MS: number = 150
type LaneKind = "permanent" | "stack"
type Painted = {
    el: HTMLElement
    unbind: () => void
    unmount: (() => void) | undefined
    popover: Popover
    playback: ReturnType<Popover["playOpen"]> | null
    closing: boolean
    hiding: boolean
    lane: LaneKind
    depth: number | undefined
    content: unknown
    fade: Fade | null
    fadeGen: number
    fadeMs: number
    progressEl: HTMLElement | null
    progressAnim: Animation | null
    lastRemaining: number | undefined
    seenDuration: number | undefined
    progressStartedAt: number | undefined
}

function popoverOrigin(placement: ToastPlacement): string {
    return placement.startsWith("top") ? "center top" : "center bottom"
}

function stackAxis(placement: ToastPlacement): StackAxis {
    return placement.startsWith("top") ? "down" : "up"
}

function currentLevel(opts: AttachToastRootOpts | undefined): AnimationLevel {
    if (opts?.level) return opts.level()
    let reduced = opts?.prefersReducedMotion
    if (reduced) return reduced() ? "med" : "high"
    return defaultLevel()
}

function motionMs(opts: AttachToastRootOpts | undefined, fallback: number): number {
    let level = currentLevel(opts)
    if (level === "low") return 0
    if (level === "med") return TOAST_REDUCED_MS
    return fallback
}

function isToastBody(content: unknown): content is ToastBody {
    if (typeof content !== "object" || content == null) return false
    if (!("text" in content)) return false
    return typeof content.text === "string"
}

function resolveAnchorRect(anchor: ToastAnchor): DOMRect | null {
    return typeof anchor.rect === "function" ? anchor.rect() : anchor.rect
}

function clearAnchor(el: HTMLElement): void {
    if (!el.hasAttribute("data-anchored")) return
    el.removeAttribute("data-anchored")
    el.style.removeProperty("position")
    el.style.removeProperty("top")
    el.style.removeProperty("left")
    el.style.removeProperty("right")
    el.style.removeProperty("bottom")
}

function placeAnchored<T>(el: HTMLElement, record: ToastRecord<T>): void {
    let anchor = record.anchor
    if (!anchor) {
        clearAnchor(el)
        return
    }
    let rect = resolveAnchorRect(anchor)
    if (rect == null) {
        clearAnchor(el)
        return
    }
    let tw = el.offsetWidth
    let th = el.offsetHeight
    let offset = anchor.offset ?? TOAST_ANCHOR_OFFSET
    let margin = anchor.margin ?? TOAST_ANCHOR_MARGIN
    let vw = window.innerWidth
    let vh = window.innerHeight
    let aboveTop = rect.top - offset - th
    let belowTop = rect.bottom + offset
    let top: number
    if (anchor.side === "above") top = aboveTop
    else if (anchor.side === "below") top = belowTop
    else top = aboveTop >= 0 ? aboveTop : belowTop
    if (th > 0) top = Math.max(margin, Math.min(top, vh - th - margin))
    let left = rect.left + rect.width / 2 - tw / 2
    if (tw > 0) left = Math.max(margin, Math.min(left, vw - tw - margin))
    el.style.position = "fixed"
    el.style.top = `${top}px`
    el.style.left = `${left}px`
    el.style.right = "auto"
    el.style.bottom = "auto"
    el.setAttribute("data-anchored", "")
}

function syncLive(el: HTMLElement, content: unknown): void {
    let error = isToastBody(content) && content.state === "error"
    el.setAttribute("role", error ? "alert" : "status")
    if (isToastBody(content) && content.state) el.setAttribute("data-state", content.state)
    else el.removeAttribute("data-state")
}

function dropItem(item: Painted): void {
    item.playback?.cancel()
    item.progressAnim?.cancel()
    item.unbind()
    item.fade?.destroy()
    item.unmount?.()
    item.el.remove()
}

function makeLane(kind: LaneKind): HTMLElement {
    let lane = document.createElement("div")
    lane.setAttribute("data-yorozu-toast-lane", kind)
    return lane
}

function placeChild(parent: HTMLElement, child: HTMLElement, index: number): void {
    let current = parent.children[index]
    if (current === child) return
    parent.insertBefore(child, current ?? null)
}

function syncStackItem(el: HTMLElement, depth: number): void {
    el.setAttribute("data-stack-depth", String(depth))
    let close = el.querySelector("[data-yorozu-toast-close]")
    if (close instanceof HTMLElement) {
        if (depth === 0) close.removeAttribute("tabindex")
        else close.setAttribute("tabindex", "-1")
    }
    if (depth === 0) el.removeAttribute("aria-hidden")
    else el.setAttribute("aria-hidden", "true")
}

function clearStackItem(el: HTMLElement): void {
    el.removeAttribute("data-stack-depth")
    el.removeAttribute("aria-hidden")
    let close = el.querySelector("[data-yorozu-toast-close]")
    if (close instanceof HTMLElement) close.removeAttribute("tabindex")
}

function syncPermanent(el: HTMLElement, permanent: boolean): void {
    let close = el.querySelector("[data-yorozu-toast-close]")
    if (permanent) {
        el.setAttribute("data-permanent", "")
        if (close instanceof HTMLElement) {
            close.setAttribute("tabindex", "-1")
            close.setAttribute("aria-hidden", "true")
        }
        return
    }
    el.removeAttribute("data-permanent")
    if (!(close instanceof HTMLElement)) return
    close.removeAttribute("aria-hidden")
    let depth = el.getAttribute("data-stack-depth")
    if (depth != null && depth !== "0") close.setAttribute("tabindex", "-1")
    else close.removeAttribute("tabindex")
}

function syncSize<T>(el: HTMLElement, record: ToastRecord<T>): void {
    if (record.width != null) el.style.width = `${record.width}px`
    if (record.height != null) el.style.height = `${record.height}px`
}

function bindProgressHover(el: HTMLElement, getAnim: () => Animation | null): () => void {
    let hover = false
    let focus = false
    function sync(): void {
        let anim = getAnim()
        if (!anim) return
        if (hover || focus) anim.pause()
        else anim.play()
    }
    function onEnter(): void {
        hover = true
        sync()
    }
    function onLeave(): void {
        hover = false
        sync()
    }
    function onFocusIn(): void {
        focus = true
        sync()
    }
    function onFocusOut(event: FocusEvent): void {
        let next = event.relatedTarget
        if (next instanceof Node && el.contains(next)) return
        focus = false
        sync()
    }
    el.addEventListener("pointerenter", onEnter)
    el.addEventListener("pointerleave", onLeave)
    el.addEventListener("focusin", onFocusIn)
    el.addEventListener("focusout", onFocusOut)
    hover = el.matches(":hover")
    focus = el.matches(":focus-within")
    if (hover || focus) getAnim()?.pause()
    return () => {
        el.removeEventListener("pointerenter", onEnter)
        el.removeEventListener("pointerleave", onLeave)
        el.removeEventListener("focusin", onFocusIn)
        el.removeEventListener("focusout", onFocusOut)
    }
}

function bindPainted<T>(
    el: HTMLElement,
    session: ToastSession<T>,
    id: string,
    getAnim: () => Animation | null,
): () => void {
    let unbindItem = bindToastItem(el, session, id)
    let unprogress = bindProgressHover(el, getAnim)
    return () => {
        unbindItem()
        unprogress()
    }
}

function syncProgress<T>(item: Painted, record: ToastRecord<T>, remainingMs: number): void {
    if (!record.progress) {
        item.progressAnim?.cancel()
        item.progressAnim = null
        item.progressEl?.remove()
        item.progressEl = null
        item.lastRemaining = undefined
        item.seenDuration = undefined
        item.progressStartedAt = undefined
        return
    }
    if (!item.progressEl) {
        let bar = document.createElement("div")
        bar.setAttribute("data-yorozu-toast-progress", "")
        bar.setAttribute("aria-hidden", "true")
        item.el.append(bar)
        item.progressEl = bar
    }
    if (record.exiting) {
        item.progressAnim?.cancel()
        item.progressAnim = null
        item.progressEl.style.transform = record.permanent ? "scaleX(1)" : "scaleX(0)"
        item.lastRemaining = 0
        item.seenDuration = record.duration
        item.progressStartedAt = undefined
        return
    }
    if (record.permanent) {
        item.progressAnim?.cancel()
        item.progressAnim = null
        item.progressEl.style.transform = "scaleX(1)"
        item.lastRemaining = 0
        item.seenDuration = record.duration
        item.progressStartedAt = undefined
        return
    }
    let rem = remainingMs
    let running = item.progressAnim != null
    let remainingDecreasedOrHeld = running && item.lastRemaining != null && rem <= item.lastRemaining
    let durationSame = item.seenDuration === record.duration
    let remainingResetToDuration =
        rem === record.duration && item.progressStartedAt != null && Date.now() > item.progressStartedAt
    if (remainingDecreasedOrHeld && durationSame && !remainingResetToDuration) {
        item.lastRemaining = rem
        return
    }
    item.progressAnim?.cancel()
    let ratio = record.duration > 0 ? rem / record.duration : 1
    item.progressEl.style.removeProperty("transform")
    let anim = item.progressEl.animate([{ transform: `scaleX(${ratio})` }, { transform: "scaleX(0)" }], {
        duration: rem,
        easing: "linear",
        fill: "forwards",
    })
    void anim.finished.catch(() => {})
    item.progressAnim = anim
    item.lastRemaining = rem
    item.seenDuration = record.duration
    item.progressStartedAt = Date.now()
    if (item.el.matches(":hover") || item.el.matches(":focus-within")) anim?.pause()
}

function paintBody<T>(contentEl: HTMLElement, body: ToastBody, session: ToastSession<T>, id: string): () => void {
    if (body.icon) {
        let icon = document.createElement("span")
        icon.setAttribute("data-yorozu-toast-icon", "")
        icon.textContent = body.icon
        contentEl.append(icon)
    }
    let text = document.createElement("span")
    text.setAttribute("data-yorozu-toast-text", "")
    text.textContent = body.text
    contentEl.append(text)
    let remove: (() => void)[] = []
    for (let action of body.actions ?? []) {
        let btn = document.createElement("button")
        btn.type = "button"
        btn.setAttribute("data-yorozu-toast-action", "")
        btn.textContent = action.label
        let onClick = (): void => {
            void action.run()
            if (action.dismiss !== false) session.dismiss(id)
        }
        btn.addEventListener("click", onClick)
        contentEl.append(btn)
        remove.push(() => btn.removeEventListener("click", onClick))
    }
    return () => {
        for (let fn of remove) fn()
    }
}

function paintContent<T extends ToastContent>(
    contentEl: HTMLElement,
    content: T,
    session: ToastSession<T>,
    id: string,
): (() => void) | undefined {
    contentEl.replaceChildren()
    if (typeof content === "string") {
        contentEl.textContent = content
        return undefined
    }
    if (typeof content === "function") {
        let cleanup = content(contentEl)
        return typeof cleanup === "function" ? cleanup : undefined
    }
    return paintBody(contentEl, content, session, id)
}

function makePainted<T extends ToastContent>(
    created: { el: HTMLElement; unmount: (() => void) | undefined },
    session: ToastSession<T>,
    record: ToastRecord<T>,
    lane: LaneKind,
    depth: number | undefined,
    closing: boolean,
    getLevel: () => AnimationLevel,
): Painted {
    let painted: Painted
    painted = {
        el: created.el,
        unbind: bindPainted(created.el, session, record.id, () => painted.progressAnim),
        unmount: created.unmount,
        popover: createPopover({
            scale: TOAST_SCALE,
            level: getLevel,
        }),
        playback: null,
        closing,
        hiding: false,
        lane,
        depth,
        content: record.content,
        fade: null,
        fadeGen: 0,
        fadeMs: 0,
        progressEl: null,
        progressAnim: null,
        lastRemaining: undefined,
        seenDuration: undefined,
        progressStartedAt: undefined,
    }
    return painted
}

function swapContent<T extends ToastContent>(
    item: Painted,
    record: ToastRecord<T>,
    session: ToastSession<T>,
    fadeMs: number,
    alive: () => boolean,
): void {
    if (Object.is(item.content, record.content)) return
    let contentEl = item.el.querySelector("[data-yorozu-toast-content]")
    if (!(contentEl instanceof HTMLElement)) return
    item.fadeGen += 1
    let gen = item.fadeGen
    let next = record.content
    item.content = next
    syncLive(item.el, next)
    if (item.fade && item.fadeMs !== fadeMs) {
        item.fade.destroy()
        item.fade = null
    }
    if (!item.fade) {
        item.fade = createFade(contentEl, { durationMs: fadeMs })
        item.fadeMs = fadeMs
    }
    void item.fade.setVisible(false).done.then(() => {
        if (!alive() || !item.el.isConnected || item.fadeGen !== gen) return
        item.unmount?.()
        item.unmount = paintContent(contentEl, next, session, record.id)
        item.fade?.setVisible(true)
    })
}

function wantsCloseButton<T>(opts: AttachToastRootOpts | undefined, record: ToastRecord<T>): boolean {
    let flag = opts?.closeButton
    if (flag === undefined) return true
    if (typeof flag === "function") return flag(record as ToastRecord<ToastContent>)
    return flag
}

function createToastShell<T>(
    record: ToastRecord<T>,
    opts?: AttachToastRootOpts,
): { el: HTMLElement; contentEl: HTMLElement } {
    let el = document.createElement("div")
    el.setAttribute("data-yorozu-toast", "")
    syncSize(el, record)
    syncLive(el, record.content)
    if (record.exiting) el.classList.add("exiting")

    let contentEl = document.createElement("div")
    contentEl.setAttribute("data-yorozu-toast-content", "")
    el.append(contentEl)

    if (wantsCloseButton(opts, record)) {
        let close = document.createElement("button")
        close.type = "button"
        close.setAttribute("data-yorozu-toast-close", "")
        close.setAttribute("aria-label", "Close")
        close.textContent = "×"
        el.append(close)
    } else {
        el.setAttribute("data-no-close", "")
    }
    syncPermanent(el, record.permanent)
    return { el, contentEl }
}

function mountToast<T extends ToastContent>(
    shell: { el: HTMLElement; contentEl: HTMLElement },
    record: ToastRecord<T>,
    session: ToastSession<T>,
    parent: HTMLElement,
    index: number,
    lane: LaneKind,
    depth: number | undefined,
    closing: boolean,
    getLevel: () => AnimationLevel,
): Painted {
    placeChild(parent, shell.el, index)
    let unmount = paintContent(shell.contentEl, record.content, session, record.id)
    return makePainted({ el: shell.el, unmount }, session, record, lane, depth, closing, getLevel)
}

function timedVisible<T>(records: readonly ToastRecord<T>[]): ToastRecord<T>[] {
    let timed = records.filter((record) => !record.permanent)
    return timed.slice(-(TOAST_STACK_MAX_BEHIND + 1))
}

export function attachToastRoot<T extends ToastContent>(
    session: ToastSession<T>,
    root: HTMLElement,
    opts?: AttachToastRootOpts,
): () => void {
    root.setAttribute("data-yorozu-toast-root", "")
    let items = new Map<string, Painted>()
    let stack = createStackLayer()
    let alive = true
    let anchorWatch = false
    let anchorFrame: number | null = null
    let getLevel = (): AnimationLevel => currentLevel(opts)
    let permanentLane = makeLane("permanent")
    let stackLane = makeLane("stack")
    root.append(permanentLane, stackLane)

    function placeLiveAnchors(): void {
        anchorFrame = null
        if (!alive) return
        for (let record of session.toasts()) {
            if (!record.anchor) continue
            let item = items.get(record.id)
            if (!item) continue
            placeAnchored(item.el, record)
        }
    }

    function scheduleAnchorPlace(): void {
        if (!alive || anchorFrame != null) return
        anchorFrame = requestAnimationFrame(placeLiveAnchors)
    }

    function cancelAnchorFrame(): void {
        if (anchorFrame == null) return
        cancelAnimationFrame(anchorFrame)
        anchorFrame = null
    }

    function unwatchAnchors(): void {
        cancelAnchorFrame()
        if (!anchorWatch) return
        window.removeEventListener("resize", scheduleAnchorPlace)
        window.removeEventListener("scroll", scheduleAnchorPlace, true)
        anchorWatch = false
    }

    function syncAnchorWatch(): void {
        let want = false
        for (let record of session.toasts()) {
            if (record.anchor && !record.exiting && items.has(record.id)) {
                want = true
                break
            }
        }
        if (want && !anchorWatch) {
            window.addEventListener("resize", scheduleAnchorPlace)
            window.addEventListener("scroll", scheduleAnchorPlace, true)
            anchorWatch = true
            return
        }
        if (!want) unwatchAnchors()
    }

    function forgetStacked(item: Painted): void {
        if (item.lane === "stack") stack.forget(item.el)
    }

    function dropHidden(id: string, item: Painted): void {
        if (!alive) return
        if (items.get(id) !== item) return
        if (!item.hiding) return
        let current = session.toasts()
        if (current.some((record) => record.id === id)) {
            if (timedVisible(current).some((record) => record.id === id)) return
        }
        forgetStacked(item)
        dropItem(item)
        items.delete(id)
    }

    function hideStacked(id: string, item: Painted, axis: StackAxis, layerMs: number): void {
        let hideDepth = TOAST_STACK_MAX_BEHIND + 1
        syncStackItem(item.el, hideDepth)
        item.depth = hideDepth
        if (item.hiding) return
        item.hiding = true
        item.playback?.cancel()
        item.playback = null
        let playback = stack.set(item.el, hideDepth, { axis, durationMs: layerMs })
        void playback.done.then(() => dropHidden(id, item))
    }

    function restack(item: Painted, depth: number, axis: StackAxis, durationMs: number): void {
        item.playback?.cancel()
        item.playback = null
        item.depth = depth
        syncStackItem(item.el, depth)
        stack.set(item.el, depth, { axis, durationMs })
    }

    function paint(): void {
        if (!alive) return
        let placement = session.placement()
        root.setAttribute("data-placement", placement)
        let origin = popoverOrigin(placement)
        let axis = stackAxis(placement)
        let layerMs = motionMs(opts, STACK_LAYER_MS)
        let openMs = motionMs(opts, TOAST_ENTER_MS)
        let closeMs = motionMs(opts, TOAST_EXIT_MS)
        let records = session.toasts()
        let permanents = records.filter((record) => record.permanent)
        let visible = timedVisible(records)
        let seen = new Set<string>()

        for (let index = 0; index < permanents.length; index++) {
            let record = permanents[index]!
            seen.add(record.id)
            let existing = items.get(record.id)
            if (existing) {
                if (existing.lane === "stack") {
                    stack.forget(existing.el)
                    clearStackItem(existing.el)
                }
                existing.lane = "permanent"
                existing.depth = undefined
                existing.hiding = false
                existing.el.classList.toggle("exiting", record.exiting)
                placeChild(permanentLane, existing.el, index)
                syncPermanent(existing.el, record.permanent)
                syncSize(existing.el, record)
                swapContent(existing, record, session, motionMs(opts, FADE_MS), () => alive)
                placeAnchored(existing.el, record)
                syncProgress(existing, record, session.remaining(record.id))
                if (record.exiting && !existing.closing) {
                    existing.closing = true
                    existing.playback?.cancel()
                    existing.playback = existing.popover.playClose(existing.el, { origin, durationMs: closeMs })
                }
                continue
            }
            let shell = createToastShell(record, opts)
            let painted = mountToast(
                shell,
                record,
                session,
                permanentLane,
                index,
                "permanent",
                undefined,
                record.exiting,
                getLevel,
            )
            items.set(record.id, painted)
            placeAnchored(painted.el, record)
            painted.playback = record.exiting
                ? painted.popover.playClose(painted.el, { origin, durationMs: closeMs })
                : painted.popover.playOpen(painted.el, { origin, durationMs: openMs })
            syncProgress(painted, record, session.remaining(record.id))
        }

        for (let index = 0; index < visible.length; index++) {
            let record = visible[index]!
            let depth = visible.length - 1 - index
            let existing = items.get(record.id)
            if (record.exiting && depth > 0) {
                if (!existing) {
                    let shell = createToastShell(record, opts)
                    syncStackItem(shell.el, depth)
                    existing = mountToast(shell, record, session, stackLane, index, "stack", depth, true, getLevel)
                    items.set(record.id, existing)
                    placeAnchored(existing.el, record)
                }
                existing.el.classList.add("exiting")
                syncProgress(existing, record, session.remaining(record.id))
                continue
            }
            seen.add(record.id)
            if (existing) {
                let firstStackInsert = existing.lane === "permanent" || existing.depth == null
                existing.hiding = false
                existing.lane = "stack"
                existing.el.classList.toggle("exiting", record.exiting)
                syncStackItem(existing.el, depth)
                placeChild(stackLane, existing.el, index)
                syncPermanent(existing.el, record.permanent)
                syncSize(existing.el, record)
                swapContent(existing, record, session, motionMs(opts, FADE_MS), () => alive)
                placeAnchored(existing.el, record)
                syncProgress(existing, record, session.remaining(record.id))
                if (record.exiting && !existing.closing) {
                    existing.closing = true
                    existing.playback?.cancel()
                    if (existing.depth !== 0) stack.set(existing.el, 0, { axis, durationMs: 0 })
                    existing.playback = existing.popover.playClose(existing.el, { origin, durationMs: closeMs })
                    existing.depth = 0
                } else if (!record.exiting && existing.depth !== depth) {
                    restack(existing, depth, axis, firstStackInsert ? 0 : layerMs)
                }
                continue
            }
            let shell = createToastShell(record, opts)
            syncStackItem(shell.el, depth)
            let painted = mountToast(shell, record, session, stackLane, index, "stack", depth, record.exiting, getLevel)
            items.set(record.id, painted)
            placeAnchored(painted.el, record)
            if (record.exiting) {
                painted.playback = painted.popover.playClose(painted.el, { origin, durationMs: closeMs })
            } else if (depth === 0) {
                painted.playback = painted.popover.playOpen(painted.el, { origin, durationMs: openMs })
                stack.set(painted.el, 0, { axis, durationMs: 0 })
            } else {
                stack.set(painted.el, depth, { axis, durationMs: layerMs })
            }
            syncProgress(painted, record, session.remaining(record.id))
        }

        for (let [id, item] of [...items]) {
            if (seen.has(id)) continue
            let stillInSession = records.some((record) => record.id === id)
            if (!stillInSession) {
                forgetStacked(item)
                dropItem(item)
                items.delete(id)
                continue
            }
            hideStacked(id, item, axis, layerMs)
        }

        syncAnchorWatch()
    }

    let unsub = session.subscribe(paint)
    paint()
    return () => {
        alive = false
        unsub()
        unwatchAnchors()
        stack.destroy()
        for (let item of items.values()) dropItem(item)
        items.clear()
        permanentLane.remove()
        stackLane.remove()
    }
}
