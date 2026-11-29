import type { ToastSession } from "./session"

export function bindToastItem<T>(
    el: HTMLElement,
    session: ToastSession<T>,
    id: string,
    opts?: { closeSelector?: string },
): () => void {
    let closeSelector = opts?.closeSelector ?? "[data-yorozu-toast-close]"
    let hover = false
    let focus = false

    function syncPause(): void {
        if (hover || focus) session.pause(id)
        else session.resume(id)
    }

    function onEnter(): void {
        hover = true
        syncPause()
    }

    function onLeave(): void {
        hover = false
        syncPause()
    }

    function onFocusIn(): void {
        focus = true
        syncPause()
    }

    function onFocusOut(event: FocusEvent): void {
        let next = event.relatedTarget
        if (next instanceof Node && el.contains(next)) return
        focus = false
        syncPause()
    }

    function onClick(event: Event): void {
        let target = event.target
        if (!(target instanceof Element)) return
        if (!target.closest(closeSelector)) return
        let record = session.toasts().find((item) => item.id === id)
        if (!record || record.permanent) return
        session.dismiss(id)
    }

    el.addEventListener("pointerenter", onEnter)
    el.addEventListener("pointerleave", onLeave)
    el.addEventListener("focusin", onFocusIn)
    el.addEventListener("focusout", onFocusOut)
    el.addEventListener("click", onClick)
    hover = el.matches(":hover")
    focus = el.matches(":focus-within")
    if (hover || focus) session.pause(id)
    return () => {
        el.removeEventListener("pointerenter", onEnter)
        el.removeEventListener("pointerleave", onLeave)
        el.removeEventListener("focusin", onFocusIn)
        el.removeEventListener("focusout", onFocusOut)
        el.removeEventListener("click", onClick)
    }
}
