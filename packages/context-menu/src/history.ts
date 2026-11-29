export const MENU_HISTORY_STATE: { yorozuMenu: 1 } = { yorozuMenu: 1 }

export function isMenuHistoryState(state: unknown, marker?: Record<string, unknown>): boolean {
    if (state == null || typeof state !== "object") return false
    let expected: Record<string, unknown> = marker ?? MENU_HISTORY_STATE
    let record = state as Record<string, unknown>
    for (let key of Object.keys(expected)) {
        if (record[key] !== expected[key]) return false
    }
    return true
}

export type HistoryLayer = {
    release: () => void
}

type HistoryEntry = {
    marker: Record<string, unknown>
    onBack: () => void
    released: boolean
}

let stack: HistoryEntry[] = []
let pendingSelfBack = 0
let listening = false

function ensureListening(): void {
    if (listening) return
    window.addEventListener("popstate", onPopState)
    listening = true
}

function stopListening(): void {
    if (!listening) return
    if (stack.length > 0 || pendingSelfBack > 0) return
    window.removeEventListener("popstate", onPopState)
    listening = false
}

function restoreTop(): void {
    let top = stack[stack.length - 1]
    if (top == null || top.released) return
    if (isMenuHistoryState(history.state, top.marker)) return
    history.pushState(top.marker, "")
}

function popReleasedTail(): void {
    let top = stack[stack.length - 1]
    if (top == null || !top.released) return
    if (!isMenuHistoryState(history.state, top.marker)) return
    let count = 0
    while (stack.length > 0 && stack[stack.length - 1].released) {
        stack.pop()
        count += 1
    }
    if (count === 0) return
    pendingSelfBack += 1
    history.go(-count)
}

function onPopState(): void {
    if (pendingSelfBack > 0) {
        pendingSelfBack -= 1
        restoreTop()
        stopListening()
        return
    }
    let top = stack.pop()
    if (top == null) {
        stopListening()
        return
    }
    if (top.released) {
        popReleasedTail()
        stopListening()
        return
    }
    top.released = true
    popReleasedTail()
    top.onBack()
    stopListening()
}

export function bindHistoryLayer(opts: { onBack: () => void; state?: Record<string, unknown> }): HistoryLayer {
    let marker = opts.state ?? MENU_HISTORY_STATE
    let entry: HistoryEntry = {
        marker,
        onBack: opts.onBack,
        released: false,
    }
    history.pushState(marker, "")
    stack.push(entry)
    ensureListening()

    return {
        release(): void {
            if (entry.released) return
            entry.released = true
            let index = stack.indexOf(entry)
            if (index < 0) return
            for (let i = stack.length - 1; i > index; i--) {
                if (!stack[i].released) return
            }
            let bottom = index
            while (bottom > 0 && stack[bottom - 1].released) bottom -= 1
            let top = stack[stack.length - 1]
            let count = stack.length - bottom
            stack.splice(bottom)
            if (top != null && isMenuHistoryState(history.state, top.marker)) {
                pendingSelfBack += 1
                history.go(-count)
            }
            stopListening()
        },
    }
}

export function resetHistoryStack(): void {
    stack = []
    pendingSelfBack = 0
    if (!listening) return
    window.removeEventListener("popstate", onPopState)
    listening = false
}
