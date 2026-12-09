# @yorozu/context-menu

Pointer-menu placement, keyboard, and session.

CSS: `import "@yorozu/context-menu/default.css"` (it imports `./tokens.css`). `@yorozu/context-menu/tokens.css` is the variables only.

Import the root entry unless a section names another export path. Signatures are the published TypeScript surface. A `=` default on a parameter is the default. Defaults applied in the function body are under Defaults.

## Exports

## `.`

```text
type AboveAnchorPlacement = {
    bottom: number
    left: number | undefined
    right: number | undefined
    origin: "bottom left" | "bottom right"
}

function activateMenuItem(
    item: HTMLElement,
    onActivate?: (item: HTMLElement, checked: boolean) => void,
): "close" | "stay"

type AnchorBox = {
    top: number
    left: number
    right: number
}

const ANCHORED_MARGIN_PX: number = 8

const ANCHORED_ORIGIN_INSET_PX: number = 8

type AnchoredAlign = "start" | "center" | "end"

type AnchoredPlacement = {
    top: number
    left: number
    side: AnchoredSide
    originX: number
    origin: string
}

type AnchoredSide = "below" | "above"

type AnchorRect = {
    top: number
    left: number
    right: number
    bottom: number
}

function bindHistoryLayer(opts: { onBack: () => void; state?: Record<string, unknown> }): HistoryLayer

function bindLongPress(node: HTMLElement, opts?: BindLongPressOpts): LongPressBinding

type BindLongPressOpts = {
    enabled?: boolean
    durationMs?: number
    slopPx?: number
    pointerTypes?: LongPressPointerType[]
    onPressStart?: () => void
    onPressCancel?: () => void
}

const COMPOSER_MENU_GAP_PX: number = 8

function createMenuPopover(opts?: MenuPopoverOpts): Popover

function createMenuSession(opts: MenuSessionOpts): MenuSession

function createSubmenuAim(opts?: { slackPx?: number; graceMs?: number }): SubmenuAim

function createSubmenuHover(opts: {
    getRect: () => { right: number; top: number } | undefined
    isOpen: () => boolean
    setOpen: (next: SubmenuAnchor | null) => void
    aim?: SubmenuAim
}): SubmenuHover

function createSubmenuOpenRegistry(): SubmenuOpenRegistry

function handleMenuKey(e: KeyboardEvent, root: HTMLElement, opts?: HandleMenuKeyOpts): boolean

function bindMenuHoverTrigger(trigger: HTMLElement, opts: BindMenuHoverTriggerOpts): MenuHoverTrigger

type BindMenuHoverTriggerOpts = {
    getMenu: () => HTMLElement | null
    isOpen: () => boolean
    onOpen: (source: MenuOpenSource, focus: MenuFocusTarget) => void
    onClose: (reason: HoverTriggerCloseReason) => void
    openDelayMs?: number
    closeGraceMs?: number
    pinnedGraceMs?: number | null
    slackPx?: number
    enabled?: boolean
}

type HoverTriggerCloseReason = "leave" | "toggle"

function inHoverCorridor(
    p: { x: number; y: number },
    trigger: { left: number; top: number; right: number; bottom: number },
    menu: { left: number; top: number; right: number; bottom: number } | null,
    exit: { x: number; y: number } | null,
    slack: number = MENU_HOVER_SLACK_PX,
): boolean

function isMenuItemDisabled(item: HTMLElement): boolean

type MenuFocusTarget = "first" | "last" | "none"

type MenuHoverTrigger = {
    readonly source: MenuOpenSource | null
    readonly inside: boolean
    notifyClosed: () => void
    update: (o: { enabled?: boolean }) => void
    destroy: () => void
}

type MenuOpenSource = "hover" | "click" | "keyboard" | "touch"

const MENU_HOVER_CLOSE_GRACE_MS: number = 300

const MENU_HOVER_OPEN_DELAY_MS: number = 150

const MENU_HOVER_PINNED_GRACE_MS: number = 600

const MENU_HOVER_SLACK_PX: number = 4

const MENU_ITEM_SELECTOR: string = '[role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"]'

type HandleMenuKeyOpts = {
    wrap?: boolean
    focusDisabled?: boolean
    typeahead?: boolean
    onOpenSubmenu?: (item: HTMLElement) => void
    onCloseSubmenu?: () => void
    onActivate?: (item: HTMLElement, checked: boolean) => void
}

type HistoryLayer = {
    release: () => void
}

function isMenuHistoryState(state: unknown, marker?: Record<string, unknown>): boolean

type LongPressBinding = {
    update: (o?: { enabled?: boolean }) => void
    destroy: () => void
}

type LongPressPointerType = "touch" | "pen" | "mouse"

const MENU_FOCUSABLE_SELECTOR: string =
    '[role="menuitem"]:not(.disabled):not([aria-disabled="true"]), [role="menuitemcheckbox"]:not(.disabled):not([aria-disabled="true"]), [role="menuitemradio"]:not(.disabled):not([aria-disabled="true"])'

const MENU_HISTORY_STATE: { yorozuMenu: 1 } = { yorozuMenu: 1 }

const MENU_LONG_PRESS_MS: number = 200

const MENU_LONG_PRESS_SWALLOW_MS: number = 400

const MENU_MAX_HEIGHT_BOTTOM_MARGIN_PX: number = 12

const MENU_POINTER_NUDGE_PX: number = 3

const MENU_POPOVER_CLOSE_EASING: string = "ease-in"

const MENU_POPOVER_CLOSE_MS: number = 200

const MENU_POPOVER_OPEN_EASING: string = "cubic-bezier(0.2, 0, 0.2, 1)"

const MENU_POPOVER_OPEN_MS: number = 150

const MENU_POPOVER_SCALE: number = 0.85

const MENU_SUBMENU_AIM_GRACE_MS: number = 300

const MENU_SUBMENU_AIM_SLACK_PX: number = 4

const MENU_SUBMENU_DELAY_MS: number = 150

const MENU_SUBMENU_OFFSET_PX: number = -6

const MENU_VIEW_MARGIN_PX: number = 16

type MenuAlign = "start" | "end"

type MenuCloseReason = "escape" | "outside" | "select" | "api" | "history"

type MenuPopoverOpts = {
    scale?: number
    level?: () => AnimationLevel
}

type MenuPositionX = "left" | "right"

type MenuPositionY = "top" | "bottom"

type MenuSession = {
    attach: (el: HTMLElement) => void
    placePointer: (anchor: { x: number; y: number }, opts?: PlacePointerOpts) => void
    placeAbove: (placed: AboveAnchorPlacement) => void
    close: (reason?: MenuCloseReason) => void
    destroy: () => void
}

type MenuSessionOpts = {
    onClose: (reason: MenuCloseReason) => void
    getDurationMs?: (kind: "open" | "close") => number
    nested?: boolean
    listenEsc?: boolean
    insideSelector?: string
    historyState?: Record<string, unknown>
    invoker?: HTMLElement | null
    swallowOutsideClick?: boolean
    scale?: number
    level?: () => AnimationLevel
    focusOnOpen?: boolean | (() => boolean)
    history?: boolean
}

function moveMenuFocus(root: HTMLElement, direction: 1 | -1, opts?: { focusDisabled?: boolean }): void

type PanelSize = {
    width: number
    height: number
}

function placeAboveAnchor(
    anchor: AnchorBox,
    align: MenuAlign,
    viewport?: ViewportBox,
    gapPx?: number,
): AboveAnchorPlacement

function placeAnchored(
    anchor: AnchorRect,
    panel: PanelSize,
    options?: PlaceAnchoredOptions,
): AnchoredPlacement

type PlaceAnchoredOptions = {
    side?: AnchoredSide
    align?: AnchoredAlign
    gapPx?: number
    marginPx?: number
    viewport?: ViewportBox
}

function placeFixedMenu(input: PlaceFixedMenuInput): PlaceFixedMenuResult

type PlaceFixedMenuInput = {
    anchorX: number
    anchorY: number
    menuWidth: number
    menuHeight: number
    viewportWidth: number
    viewportHeight: number
    margin?: number
    extraMinWidth?: number
    extraTopSpace?: number
    extraPaddingX?: number
    withMaxHeight?: boolean
}

type PlaceFixedMenuResult = {
    left: number
    top: number
    positionX: MenuPositionX
    positionY: MenuPositionY
    originX: number
    originY: number
    origin: string
    maxHeight: number | undefined
}

type PlacePointerOpts = {
    extraMinWidth?: number
    extraTopSpace?: number
    extraPaddingX?: number
    withMaxHeight?: boolean
    margin?: number
    applyMaxHeightStyle?: boolean
}

function placeSubmenu(input: PlaceSubmenuInput): PlaceSubmenuResult

type PlaceSubmenuInput = {
    item: DOMRect
    parent: DOMRect
    width: number
    height: number
    viewportWidth: number
    viewportHeight: number
    margin?: number
    offset?: number
}

type PlaceSubmenuResult = {
    left: number
    top: number
    side: "right" | "left"
    origin: string
}

type SubmenuAim = {
    track: (x: number, y: number) => void
    shouldDefer: () => boolean
    setSubmenuRect: (r: DOMRect | null) => void
    setSide: (side: "right" | "left") => void
    destroy: () => void
}

type SubmenuAnchor = { x: number; y: number }

type SubmenuHover = {
    open: () => void
    openFromClick: () => void
    close: () => void
    scheduleOpen: () => void
    scheduleClose: () => void
    cancelClose: () => void
    clear: () => void
}

type SubmenuOpenRegistry = {
    registerOpen: (closeFn: () => void) => void
    unregister: (closeFn: () => void) => void
}

type ViewportBox = {
    width: number
    height: number
}

```

## Defaults

- `createMenuSession` requires `onClose`. `insideSelector` defaults to `"[data-yorozu-menu]"`. `listenEsc` is on unless `false`. `swallowOutsideClick` is on unless `false`. `nested: true` or `history: false` skips the history layer. `focusOnOpen` defaults to `true`; `false` (or a function returning `false`) places the menu without focusing it, and the invoker is restored on close only if focus had moved into the menu. Otherwise `bindHistoryLayer` runs with `historyState` (optional). Open duration `MENU_POPOVER_OPEN_MS` (150), close `MENU_POPOVER_CLOSE_MS` (200), unless `getDurationMs` returns `0` or a number `> 0`.
- `createMenuPopover`: `scale` defaults to `MENU_POPOVER_SCALE` (0.85). `level` defaults to `defaultLevel` from `@yorozu/animations`. Open easing `MENU_POPOVER_OPEN_EASING`, close easing `MENU_POPOVER_CLOSE_EASING`.
- `createSubmenuAim`: `slackPx` `MENU_SUBMENU_AIM_SLACK_PX`, `graceMs` `MENU_SUBMENU_AIM_GRACE_MS`.
- `bindMenuHoverTrigger`: `openDelayMs` `MENU_HOVER_OPEN_DELAY_MS` (150), `closeGraceMs` `MENU_HOVER_CLOSE_GRACE_MS` (300), `pinnedGraceMs` `MENU_HOVER_PINNED_GRACE_MS` (600; `null` never closes a click-opened menu on leave), `slackPx` `MENU_HOVER_SLACK_PX` (4), `enabled` true. Keyboard and touch opens never close on pointer leave.
- `handleMenuKey` / `moveMenuFocus`: `focusDisabled` defaults to `false` (disabled items are skipped).
- `bindLongPress`: `ms` defaults to `MENU_LONG_PRESS_MS`. Pointer types default to mouse, pen, and touch.
- `placeAboveAnchor` gap defaults to `COMPOSER_MENU_GAP_PX`. `placeFixedMenu` margin defaults to `MENU_VIEW_MARGIN_PX`.
- `placeAnchored` side defaults to `"below"`, align to `"center"`, gap to `COMPOSER_MENU_GAP_PX` (8), and margin to `ANCHORED_MARGIN_PX` (8). Omitted `viewport` reads `window.innerWidth` and `window.innerHeight`. `"start"` is `anchor.left` and `"end"` is `anchor.right` minus the panel width. Both are physical edges, as in `placeAboveAnchor`.

## Reduced motion

`createMenuPopover` uses `opts.level` or `defaultLevel`. `defaultLevel` reads `setLevelSource` first. A null source, a null return, or any other non-level return follows the OS: `reduce` selects `"med"` (opacity animates, transform duration is 0). `"low"` sets both durations to 0. `createMenuSession` forwards `opts.level` into that popover. A passed `level` replaces the default.

`:focus-visible` on a menuitem uses `--yorozu-menu-item-focus` (default `#111`, `#f2f2f2` in dark) and `--yorozu-menu-item-focus-color` (default `#fff`, `#0d0d0d` in dark). It also sets `--yorozu-menu-icon-color` to `--yorozu-menu-icon-focus-color` (default `#bbb`, `#444` in dark). A `.destructive` focus sets `--yorozu-menu-icon-color` to `--yorozu-menu-destructive-focus-color`. Hover stays `--yorozu-menu-item-hover`. A `.destructive` item uses `--yorozu-menu-destructive-hover` on hover (default `var(--yorozu-menu-item-hover)`). On `:focus-visible` it uses `--yorozu-menu-destructive-focus` (default `var(--yorozu-menu-destructive)`) and `--yorozu-menu-destructive-focus-color` (default `#fff`, `#0d0d0d` in dark). A `.disabled` or `aria-disabled="true"` item keeps a transparent background on hover. On `:focus-visible` (reachable with `focusDisabled`) it paints `--yorozu-menu-item-disabled-focus` (default `color-mix(in oklab, var(--yorozu-menu-item-focus) 12%, transparent)`), sets `opacity: 1`, uses `--yorozu-menu-item-disabled-focus-color` (default `var(--yorozu-menu-color)`), and sets `--yorozu-menu-icon-color` to `inherit`. Under `prefers-reduced-motion: reduce` the press transform is `scale(1)`. `--yorozu-menu-item-active-scale` stays 0.98. Default styles draw no focus outline. Focus shows as that fill. `--yorozu-menu-item-focus-outline` is not declared in `tokens.css`. The `:focus-visible` rule is `outline: var(--yorozu-menu-item-focus-outline, none)`. Set it on `[data-yorozu-menu]` to opt into a ring. Destructive items use that same outline. Under `forced-colors: active`, a `:focus-visible` item keeps `outline: 2px solid CanvasText`.

## Rules

- Do put `data-yorozu-menu` on the menu root, or pass `insideSelector`. Outside-pointer closing uses that selector.
- Do call `destroy()` on the session.
- Do call `notifyClosed()` on a `bindMenuHoverTrigger` handle when the menu closes by Esc, outside click or selection. Don't move focus in `onOpen` for `"hover"`, `"click"` or `"touch"`.
- Don't stack a non-nested menu without letting the session own history. Pass `nested: true` for a submenu that shares the parent history entry.

## Examples

### session

```ts
import { createMenuSession } from "@yorozu/context-menu"

let menu = document.createElement("div")
let session = createMenuSession({ onClose: () => {} })
session.attach(menu)
session.placePointer({ x: 10, y: 10 })
```

### placement

```ts
import { placeAnchored, placeFixedMenu } from "@yorozu/context-menu"

placeFixedMenu({
    anchorX: 10,
    anchorY: 12,
    menuWidth: 180,
    menuHeight: 120,
    viewportWidth: 800,
    viewportHeight: 600,
})

placeAnchored({ top: 40, left: 180, right: 220, bottom: 80 }, { width: 120, height: 80 })
```

### popover

```ts
import { createMenuPopover } from "@yorozu/context-menu"

let pop = createMenuPopover()
pop.playOpen(document.createElement("div"))
```
