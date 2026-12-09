import "@yorozu/context-menu/default.css"
import {
    COMPOSER_MENU_GAP_PX,
    bindMenuHoverTrigger,
    createMenuSession,
    handleMenuKey,
    moveMenuFocus,
    placeAboveAnchor,
    type MenuFocusTarget,
    type MenuSession,
} from "@yorozu/context-menu"

const plus = document.getElementById("plus") as HTMLButtonElement
let session: MenuSession | undefined
let menuEl: HTMLElement | undefined

const close = (): void => {
    session?.close("api")
}

const open = (focus: MenuFocusTarget): void => {
    if (session != null) return
    const el = document.createElement("div")
    el.setAttribute("data-yorozu-menu", "")
    el.setAttribute("role", "menu")
    el.innerHTML = [
        '<div role="menuitem" tabindex="-1" id="item-media">Photo or video</div>',
        '<div role="menuitem" tabindex="-1" id="item-file">File</div>',
        '<div role="menuitem" tabindex="-1" id="item-poll" aria-disabled="true">Poll</div>',
    ].join("")
    el.addEventListener("keydown", (e) => {
        handleMenuKey(e, el, { focusDisabled: true })
    })
    document.body.append(el)
    menuEl = el
    session = createMenuSession({
        onClose: () => {
            el.remove()
            menuEl = undefined
            session?.destroy()
            session = undefined
            plus.setAttribute("aria-expanded", "false")
            trigger.notifyClosed()
        },
        getDurationMs: () => 0,
        focusOnOpen: () => focus !== "none",
        history: false,
        insideSelector: "[data-yorozu-menu], #plus",
        invoker: plus,
    })
    session.attach(el)
    const a = plus.getBoundingClientRect()
    session.placeAbove(
        placeAboveAnchor(
            { left: a.left, top: a.top, right: a.right },
            "start",
            { width: innerWidth, height: innerHeight },
            COMPOSER_MENU_GAP_PX,
        ),
    )
    plus.setAttribute("aria-expanded", "true")
    if (focus === "first") moveMenuFocus(el, 1, { focusDisabled: true })
    if (focus === "last") moveMenuFocus(el, -1, { focusDisabled: true })
}

const trigger = bindMenuHoverTrigger(plus, {
    getMenu: () => menuEl ?? null,
    isOpen: () => session != null,
    onOpen: (_source, focus) => {
        open(focus)
    },
    onClose: () => {
        close()
    },
})
