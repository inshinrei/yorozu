# @yorozu/confirm-tooltip

Pointer-anchored confirm session.

CSS: `import "@yorozu/confirm-tooltip/default.css"` (it imports `./tokens.css`). `@yorozu/confirm-tooltip/tokens.css` is the variables only.

Import the root entry unless a section names another export path. Signatures are the published TypeScript surface. A `=` default on a parameter is the default. Defaults applied in the function body are under Defaults.

## Exports

## `.`

```text
function __resetConfirmAnchorForTests(): void

function bindConfirmPointer(target?: EventTarget): () => void

function bindHistoryWhenIdle(opts: {
    onBack: () => void
    state: Record<string, unknown>
    pendingKeys?: readonly string[]
}): HistoryLayer

const CONFIRM_TOOLTIP_CLOSE_MS: number = MENU_POPOVER_CLOSE_MS

const CONFIRM_TOOLTIP_HISTORY_STATE: { yorozuConfirm: 1 } = { yorozuConfirm: 1 }

const CONFIRM_TOOLTIP_INSIDE_SELECTOR: string = "[data-yorozu-confirm]"

const CONFIRM_TOOLTIP_OPEN_MS: number = MENU_POPOVER_OPEN_MS

const CONFIRM_TOOLTIP_PENDING_HISTORY_KEYS: readonly string[] = ["yorozuMenu", "yorozuConfirm"]

const CONFIRM_TOOLTIP_POINTER_NUDGE_PX: number = MENU_POINTER_NUDGE_PX

const CONFIRM_TOOLTIP_SCALE: number = MENU_POPOVER_SCALE

const CONFIRM_TOOLTIP_VIEW_MARGIN_PX: number = MENU_VIEW_MARGIN_PX

type ConfirmAnchor = { x: number; y: number }

type ConfirmTooltipSession = {
    attach: (el: HTMLElement) => void
    place: (anchor: ConfirmAnchor) => void
    close: () => void
    destroy: () => void
}

type ConfirmTooltipSessionOpts = {
    onClose: () => void
    getDurationMs?: (kind: "open" | "close") => number
    listenEsc?: boolean
    insideSelector?: string
    historyState?: Record<string, unknown>
    pendingHistoryKeys?: readonly string[]
    canClose?: () => boolean
}

function createConfirmTooltipSession(opts: ConfirmTooltipSessionOpts): ConfirmTooltipSession

function isPendingOverlayHistory(state: unknown, keys?: readonly string[]): boolean

function lastConfirmAnchor(): ConfirmAnchor

function placeConfirmTooltip(input: PlaceConfirmTooltipInput): PlaceConfirmTooltipResult

type PlaceConfirmTooltipInput = {
    anchorX: number
    anchorY: number
    width: number
    height: number
    viewportWidth: number
    viewportHeight: number
    margin?: number
}

type PlaceConfirmTooltipResult = {
    left: number
    top: number
    originX: number
    originY: number
    origin: string
}

function resolveConfirmAnchor(input?: ConfirmAnchor | Event | null): ConfirmAnchor

function setLastConfirmAnchor(anchor: ConfirmAnchor): void

```


## Defaults

- `createConfirmTooltipSession` requires `onClose`. `insideSelector` defaults to `CONFIRM_TOOLTIP_INSIDE_SELECTOR` (`"[data-yorozu-confirm]"`). `historyState` defaults to `CONFIRM_TOOLTIP_HISTORY_STATE` (`{ yorozuConfirm: 1 }`). `canClose` defaults to true. `listenEsc` is off unless `true`.
- `getDurationMs` overrides open/close duration only when it returns a number `> 0`, or `0` to skip. Otherwise open is `CONFIRM_TOOLTIP_OPEN_MS` (150) and close is `CONFIRM_TOOLTIP_CLOSE_MS` (200).
- `placeConfirmTooltip` margin defaults to `CONFIRM_TOOLTIP_VIEW_MARGIN_PX`.
- `bindConfirmPointer()` listens on `window` when `target` is omitted. `resolveConfirmAnchor()` with no input returns `lastConfirmAnchor()`.
- `__resetConfirmAnchorForTests` clears that anchor. It is a public export.

## Reduced motion

The session calls `createMenuPopover()` with no `level`, so the level is `defaultAnimationLevel(prefersReducedMotion())`. Under `prefers-reduced-motion: reduce` that is `"med"`: opacity uses the open/close duration, transform duration is 0. `"low"` (only if you pass a level through a custom popover; this session does not) would zero both. This package does not read the media query itself.

## Rules

- Do call `attach` before `place`. `place` positions the attached element.
- Do call `destroy()` so the history layer and listeners drop.
- Don't import `__resetConfirmAnchorForTests` from application code.

## Examples

```ts
import { bindConfirmPointer, createConfirmTooltipSession, resolveConfirmAnchor } from "@yorozu/confirm-tooltip"

bindConfirmPointer()
let el = document.createElement("div")
let session = createConfirmTooltipSession({ onClose: () => {} })
session.attach(el)
session.place(resolveConfirmAnchor())
```
