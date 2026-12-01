import { toTargetIndex } from "./geometry"

type SortableAnnounceText = {
    pickedUp?: (position: number, total: number, key: string | number) => string
    moved?: (position: number, total: number, key: string | number) => string
    dropped?: (position: number, total: number, key: string | number) => string
    cancelled?: (position: number, total: number, key: string | number) => string
}

export type SortableAnnounce =
    | false
    | (SortableAnnounceText & {
          speak?: (text: string) => void
      })

type AnnounceKind = "pickedUp" | "moved" | "dropped" | "cancelled"

function defaultAnnounce(kind: AnnounceKind, position: number, total: number): string {
    if (kind === "pickedUp") return `Picked up, position ${position} of ${total}`
    if (kind === "moved") return `Moved to position ${position} of ${total}`
    if (kind === "dropped") return `Dropped, position ${position} of ${total}`
    return "Cancelled"
}

export function isTypingField(target: EventTarget | null): boolean {
    if (!(target instanceof Element)) return false
    return target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])') != null
}

export function destinationToInsertIndex(srcIdx: number, dest: number): number {
    if (dest <= srcIdx) return dest
    return dest + 1
}

export function stepDestination(srcIdx: number, insertIndex: number, delta: number, length: number): number {
    if (length <= 0) return 0
    let dest = toTargetIndex(srcIdx, insertIndex)
    return Math.max(0, Math.min(length - 1, dest + delta))
}

export type SortableKeyboardSession = {
    itemEls: Map<string | number, HTMLElement>
    getPending(): boolean
    getDraggingKey(): string | number | null
    getKeyboardGrab(): boolean
    canDragKey(key: string | number): boolean
    grab(key: string | number): void
    moveTo(dest: number): void
    drop(): void
    cancel(): void
    srcAndInsert(): { srcIdx: number; insertIndex: number; length: number; key: string | number } | null
    handleSelector?: string
    announce?: SortableAnnounce
    escapeOnly?: boolean
}

export function attachSortableKeyboard(session: SortableKeyboardSession): {
    onRegister(): void
    onUnregister(): void
} {
    let keydownBound = false
    let focusoutBound = false
    let live: HTMLElement | null = null

    function positionOf(kind: AnnounceKind, info: { srcIdx: number; insertIndex: number; length: number }): number {
        if (kind === "moved" || kind === "dropped") return toTargetIndex(info.srcIdx, info.insertIndex) + 1
        return info.srcIdx + 1
    }

    function mountLiveRegion(): void {
        if (session.announce === false) return
        if (session.announce?.speak) return
        if (typeof document === "undefined") return
        if (live != null && live.isConnected) return
        live = document.createElement("div")
        live.setAttribute("aria-live", "polite")
        live.setAttribute("aria-atomic", "true")
        live.style.cssText =
            "position:fixed;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0"
        document.body.append(live)
    }

    function say(
        kind: AnnounceKind,
        info: { srcIdx: number; insertIndex: number; length: number; key: string | number } | null,
    ): void {
        if (session.announce === false || info == null) return
        let position = positionOf(kind, info)
        let custom = session.announce
        let text = defaultAnnounce(kind, position, info.length)
        if (custom != null) {
            let written = custom[kind]?.(position, info.length, info.key)
            if (written != null) text = written
        }
        if (custom != null && custom.speak) {
            custom.speak(text)
            return
        }
        mountLiveRegion()
        if (live == null) return
        live.textContent = text
    }

    function syncFocusout(): void {
        if (typeof document === "undefined") return
        let want = session.getKeyboardGrab()
        if (want && !focusoutBound) {
            document.addEventListener("focusout", onFocusOut)
            focusoutBound = true
        } else if (!want && focusoutBound) {
            document.removeEventListener("focusout", onFocusOut)
            focusoutBound = false
        }
    }

    function onKeyDown(event: Event): void {
        if (!(event instanceof KeyboardEvent)) return
        let key = event.key
        if (key === "Escape" && (session.getPending() || session.getDraggingKey() != null)) {
            let grabbed = session.getKeyboardGrab()
            let info = grabbed ? session.srcAndInsert() : null
            event.preventDefault()
            event.stopPropagation()
            session.cancel()
            syncFocusout()
            if (grabbed) say("cancelled", info)
            return
        }
        if (session.escapeOnly) return
        if (event.ctrlKey || event.metaKey || event.altKey) return
        if (isTypingField(event.target)) return
        if (session.getPending() || (session.getDraggingKey() != null && !session.getKeyboardGrab())) {
            return
        }
        if (session.getKeyboardGrab()) {
            let delta = 0
            if (key === "ArrowUp" || key === "ArrowLeft") delta = -1
            else if (key === "ArrowDown" || key === "ArrowRight") delta = 1
            else if (key === " " || key === "Enter") {
                let info = session.srcAndInsert()
                event.preventDefault()
                session.drop()
                syncFocusout()
                say("dropped", info)
                return
            } else return
            let info = session.srcAndInsert()
            if (info == null) return
            event.preventDefault()
            session.moveTo(stepDestination(info.srcIdx, info.insertIndex, delta, info.length))
            say("moved", session.srcAndInsert())
            return
        }
        if (key !== " " && key !== "Enter") return
        if (event.defaultPrevented) return
        let active = document.activeElement
        let found: string | number | null = null
        if (active instanceof Element) {
            for (let [itemKey, node] of session.itemEls) {
                if (active === node) {
                    found = itemKey
                    break
                }
                let selector = session.handleSelector
                if (selector == null || selector === "") continue
                let handle = active.closest(selector)
                if (handle != null && node.contains(handle)) {
                    found = itemKey
                    break
                }
            }
        }
        if (found == null || !session.canDragKey(found)) return
        event.preventDefault()
        session.grab(found)
        syncFocusout()
        say("pickedUp", session.srcAndInsert())
    }

    function onFocusOut(event: Event): void {
        if (!session.getKeyboardGrab()) return
        let dragging = session.getDraggingKey()
        if (dragging == null) return
        let node = session.itemEls.get(dragging)
        let related = (event as FocusEvent).relatedTarget
        if (node && related instanceof Node && node.contains(related)) return
        let info = session.srcAndInsert()
        session.cancel()
        syncFocusout()
        say("cancelled", info)
    }

    function detachAll(): void {
        if (typeof document === "undefined") return
        if (keydownBound) {
            document.removeEventListener("keydown", onKeyDown)
            keydownBound = false
        }
        if (focusoutBound) {
            document.removeEventListener("focusout", onFocusOut)
            focusoutBound = false
        }
        live?.remove()
        live = null
    }

    return {
        onRegister(): void {
            if (typeof document === "undefined") return
            if (session.itemEls.size >= 1 && !keydownBound) {
                document.addEventListener("keydown", onKeyDown)
                keydownBound = true
                if (!session.escapeOnly) mountLiveRegion()
            }
        },
        onUnregister(): void {
            if (session.itemEls.size > 0) return
            if (session.getKeyboardGrab() || session.getDraggingKey() != null) {
                session.cancel()
            }
            detachAll()
        },
    }
}
