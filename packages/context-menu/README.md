# @yorozu/context-menu

Pointer-menu placement, keyboard, and session. Import `@yorozu/context-menu/default.css` for the layout. Tokens are set on `[data-yorozu-menu]`. Colours follow `prefers-color-scheme`. `[data-theme="dark"]` and `[data-theme="light"]` on the menu or an ancestor win over the OS.

## Keyboard focus

Hover paints `--yorozu-menu-item-hover`. `:focus-visible` paints `--yorozu-menu-item-focus` and sets the text to `--yorozu-menu-item-focus-color`. It also sets `--yorozu-menu-icon-color` to `--yorozu-menu-icon-focus-color` (`#bbb` light, `#444` dark). A `.destructive` focus sets the icon to `--yorozu-menu-destructive-focus-color`. A `.disabled` or `aria-disabled="true"` focus sets `--yorozu-menu-icon-color` to `inherit`. Leave the item tokens unset and the fill follows `--yorozu-menu-item-hover` and the text follows `--yorozu-menu-color`.

```css
[data-yorozu-menu] {
    --yorozu-menu-item-hover: #00000014;
    --yorozu-menu-item-focus: #1a73e8;
    --yorozu-menu-item-focus-color: #ffffff;
    --yorozu-menu-item-focus-outline: 2px solid CanvasText;
}
```

The press scale token is `--yorozu-menu-item-active-scale` (0.98). Under `prefers-reduced-motion: reduce` the press transform is `scale(1)`. Hover and focus fills do not transition. Default styles draw no focus outline. Focus shows as that fill. `--yorozu-menu-item-focus-outline` is not declared in `tokens.css`. The `:focus-visible` rule is `outline: var(--yorozu-menu-item-focus-outline, none)`. Set it on `[data-yorozu-menu]` to opt into a ring. Destructive items use that same outline. Under `forced-colors: active`, a `:focus-visible` item keeps a 2px `CanvasText` outline.

A `.destructive` item paints `--yorozu-menu-destructive-hover` on hover. On `:focus-visible` it paints `--yorozu-menu-destructive-focus` and sets the text to `--yorozu-menu-destructive-focus-color`. Leave them unset and the hover fill follows `--yorozu-menu-item-hover`, the focus fill follows `--yorozu-menu-item-focus`, and the text stays `--yorozu-menu-destructive`.

```css
[data-yorozu-menu] {
    --yorozu-menu-destructive-hover: #fdecea;
    --yorozu-menu-destructive-focus: #c62828;
    --yorozu-menu-destructive-focus-color: #ffffff;
}
```

## Hover menu button

`bindMenuHoverTrigger(trigger, opts)` adds hover intent to a menu button, such as an attach button above a composer. The host renders the menu and owns focus.

```ts
import {
    bindMenuHoverTrigger,
    createMenuSession,
    handleMenuKey,
    moveMenuFocus,
    placeAboveAnchor,
} from "@yorozu/context-menu"

let menuEl: HTMLElement | null = null
let session = createMenuSession({
    onClose: () => {
        menuEl?.remove()
        menuEl = null
        hover.notifyClosed()
    },
    focusOnOpen: () => hover.source === "keyboard",
    history: false,
    insideSelector: "[data-yorozu-menu], #attach",
    invoker: plus,
})
let hover = bindMenuHoverTrigger(plus, {
    getMenu: () => menuEl,
    isOpen: () => menuEl != null,
    onOpen: (source, focus) => {
        if (menuEl == null) {
            menuEl = render()
            menuEl.addEventListener("keydown", (e) => handleMenuKey(e, menuEl!, { focusDisabled: true }))
            session.attach(menuEl)
            session.placeAbove(placeAboveAnchor(plus.getBoundingClientRect(), "start"))
        }
        if (focus !== "none") moveMenuFocus(menuEl, focus === "first" ? 1 : -1, { focusDisabled: true })
    },
    onClose: () => session.close("api"),
})
```

- Hover opens after `openDelayMs` (`MENU_HOVER_OPEN_DELAY_MS`, 150). A pass over the button shorter than that opens nothing. Hover never moves focus.
- A mouse click opens at once. A click on a hover-opened menu pins it. A click on a pinned menu closes it.
- Enter, Space and ArrowDown open it with `"first"` focus, ArrowUp with `"last"`. Enter and Space swallow the click they fire so the menu stays open. Arrow keys do not. A programmatic or assistive-technology click on a closed trigger opens with first-item focus even after a touch tap.
- Touch never opens on hover. A tap toggles.
- Leaving closes after `closeGraceMs` (`MENU_HOVER_CLOSE_GRACE_MS`, 300) for a hover open and `pinnedGraceMs` (`MENU_HOVER_PINNED_GRACE_MS`, 600; `null` never) for a click open. The pointer counts as inside on the trigger, the menu (`slackPx`, 4), the gap between them, and the safe triangle from where it left the trigger to the menu's near edge (`inHoverCorridor`, pure). Keyboard and touch opens never close on pointer leave.
- Call `notifyClosed()` when the menu closes by Esc, an outside click or a selection.

`createMenuSession` options for hover menus: `focusOnOpen: false` (or a function) places the menu without focusing it. The invoker gets focus back on close only if focus had moved into the menu. `history: false` skips the history layer, so a hover does not push a history entry.

## Anchored panel

`placeAnchored(anchor, panel, options?)` returns `top`, `left`, `side`, `originX`, and `origin` for a panel next to an anchor. It does not write styles. Pass `getBoundingClientRect()` for the anchor and the panel's width and height.

Side defaults to `"below"`. Align defaults to `"center"`. `"start"` is the anchor's left edge and `"end"` is its right edge, the same physical edges `placeAboveAnchor` uses. Gap defaults to `COMPOSER_MENU_GAP_PX` (8). Margin defaults to `ANCHORED_MARGIN_PX` (8). Omit `viewport` and the function reads `window.innerWidth` and `window.innerHeight`. It flips only when the side you asked for does not fit and the other side does. When neither side fits, it keeps the requested side and leaves `top` unclamped. `originX` tracks the anchor center. A panel at least 16px wide keeps that point 8px inside the panel. A narrower panel uses no inset. Below, `origin` is the top edge. Above, it is the bottom edge.

```ts
import { placeAnchored } from "@yorozu/context-menu"

let placed = placeAnchored(trigger.getBoundingClientRect(), {
    width: panel.offsetWidth,
    height: panel.offsetHeight,
})
panel.style.top = `${placed.top}px`
panel.style.left = `${placed.left}px`
panel.style.transformOrigin = placed.origin
```

## Resting opacity

The menu rests at `opacity: 0` (`--yorozu-menu-rest-opacity`, default `0`) until `createMenuSession` plays `playOpen`, which animates to 1 and commits it. A host that opens the menu itself (its own animation, or none) sets `--yorozu-menu-rest-opacity: 1` so the menu is visible without the session:

```css
[data-yorozu-menu] {
    --yorozu-menu-rest-opacity: 1;
}
```

The token is not inherited by the open animation: the session still animates from 0 to 1 and the committed value wins while it runs.

## Disabled items

`handleMenuKey(e, root, { focusDisabled: true })` and `moveMenuFocus(root, dir, { focusDisabled: true })` let the arrows, Home, End and typeahead land on `aria-disabled` and `.disabled` items (`MENU_ITEM_SELECTOR`), as in the WAI-ARIA menu pattern. Enter and Space on a disabled item are prevented and do nothing. A focused disabled item paints `--yorozu-menu-item-disabled-focus` (default: a 12% fill) and `--yorozu-menu-item-disabled-focus-color` (default: `--yorozu-menu-color`) at `opacity: 1`. Hover on a disabled item stays transparent. `isMenuItemDisabled(item)` reads both markers.

## Reduced motion in CSS

The reduced rules in `default.css` apply under `@media (prefers-reduced-motion: reduce)` and under `[data-reduced]`. Put `data-reduced` on the component or on any ancestor (`<html data-reduced>`) to follow an in-app Reduce motion toggle without reloading. Remove it to go back to the OS setting. Pair it with `setLevelSource(() => "med")` from `@yorozu/animations` for the scripted animations.
