# @yorozu/confirm-tooltip

Pointer-anchored confirm session.

CSS: `import "@yorozu/confirm-tooltip/default.css"` (it imports `./tokens.css`). `@yorozu/confirm-tooltip/tokens.css` is the variables only.

Import the root entry unless a section names another export path. Signatures are the published TypeScript surface. A `=` default on a parameter is the default. Defaults applied in the function body are under Defaults.

## Exports

## `.`

```text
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
    level?: () => AnimationLevel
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

- `createConfirmTooltipSession` requires `onClose`. `insideSelector` defaults to `CONFIRM_TOOLTIP_INSIDE_SELECTOR` (`"[data-yorozu-confirm]"`). `historyState` defaults to `CONFIRM_TOOLTIP_HISTORY_STATE` (`{ yorozuConfirm: 1 }`). `canClose` defaults to true. `listenEsc` is off unless `true`. When it is true, Escape is handled on capture: a composing or already-prevented Escape is ignored; otherwise the handler calls `preventDefault` and closes when `canClose` allows it.
- `level` is optional. Omit it and `createMenuPopover` uses `defaultLevel` from `@yorozu/animations`, which reads `setLevelSource` first. This package depends on `@yorozu/animations` for that level.
- `:focus-visible` on `[data-yorozu-confirm-danger]` uses `--yorozu-confirm-danger-focus-bg` (default `color-mix(in srgb, var(--yorozu-confirm-danger-bg) 80%, black)`) and `--yorozu-confirm-danger-focus-color` (default `var(--yorozu-confirm-danger-color)`). `--yorozu-confirm-danger-focus-outline` defaults to `none`. Set it to opt into a ring. Default styles draw no focus outline. Focus shows as that fill and does not transition. `forced-colors: active` keeps `outline: 2px solid CanvasText`.
- `getDurationMs` overrides open/close duration only when it returns a number `> 0`, or `0` to skip. Otherwise open is `CONFIRM_TOOLTIP_OPEN_MS` (150) and close is `CONFIRM_TOOLTIP_CLOSE_MS` (200).
- `placeConfirmTooltip` margin defaults to `CONFIRM_TOOLTIP_VIEW_MARGIN_PX`.
- `bindConfirmPointer()` listens on `document` when `target` is omitted. `resolveConfirmAnchor()` with no input returns `lastConfirmAnchor()`. A passed `{ x, y }` uses those coordinates. A `MouseEvent` with `detail` greater than 0 uses `clientX` / `clientY`. Any other `Event` uses the center of `currentTarget` when that is an element, including a keyboard click (`detail` 0). An event with no element `currentTarget` returns `lastConfirmAnchor()`.

## Reduced motion

Omitting `level` uses `defaultLevel` from `@yorozu/animations`. That reads `setLevelSource` first. With no source, a null return, or any other non-level return, `prefers-reduced-motion: reduce` selects `"med"`: opacity uses the open/close duration, transform duration is 0. `"low"` zeros both. A passed `level` replaces that default. This package does not call `matchMedia` itself.

## Rules

- Do call `attach` before `place`. `place` positions the attached element.
- Do call `destroy()` so the history layer and listeners drop.

## Examples

```ts
import { bindConfirmPointer, createConfirmTooltipSession, resolveConfirmAnchor } from "@yorozu/confirm-tooltip"

bindConfirmPointer()
let el = document.createElement("div")
let session = createConfirmTooltipSession({ onClose: () => {} })
session.attach(el)
session.place(resolveConfirmAnchor())
```

`--yorozu-confirm-actions-margin`: a single length, default `0.75rem` (12 px), applied as `margin-block-start` on `[data-yorozu-confirm-actions]`. Do not set a shorthand. `e2e/tests/host-hooks.spec.ts` checks the computed 12 px gap.
