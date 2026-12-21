# @yorozu/floating-panel

A non-modal panel that places, snaps, resizes, and minimizes. You own the DOM, including the pill.

## Mount

Import the tokens. Import `default.css` when you want the layout rules.

```ts
import { createFloatingPanel } from "@yorozu/floating-panel"
import "@yorozu/floating-panel/tokens.css"
import "@yorozu/floating-panel/default.css"

let panel = createFloatingPanel({
    el,
    handle,
    label: "Notes",
})

panel.open()
```

`el` is the panel. `handle` is the drag handle. `label` sets `aria-label` when the element has no name. The session sets `role="dialog"` and `aria-modal="false"` when you have not set them.

`default.css` sets `position: fixed`, a column flex layout, and `overflow: hidden`. The background is a `color-mix` of `--yorozu-floating-panel-bg` at 88% with a blur and saturate backdrop filter. `prefers-reduced-transparency: reduce` and a missing `backdrop-filter` use the solid background. `[data-theme="dark"]` and `[data-theme="light"]` on the panel or an ancestor win over the OS scheme. Focus is a fill, no outline: buttons and links take `--yorozu-floating-panel-focus-bg` with `--yorozu-floating-panel-focus-color` (#111111 on #ffffff text in light, #f2f2f2 with #0d0d0d text in dark). Fields take `--yorozu-floating-panel-field-focus-bg`. These control rules sit in `:where()`, so any class you put on your own buttons and fields wins. Under `forced-colors: active` the panel gets a 1px `CanvasText` border and focus a 2px `Highlight` outline. The tokens set `color-scheme` to match the theme.

## Defaults

The dock is `"top-right"`. The inset is top 76 and right 24. The size is 400 by 640. The margin is 16. Snap edges are on, and the threshold is 48. `minSize` defaults to `{ w: 360, h: 420 }`. The right inset is 8px inside the snap margin, so the first drag release toward that edge travels the last 8px.

When `container().width` is below 900, `narrowBox` places a bottom panel. Its height is `0.72` of the container height. The handle does not drag in that layout. Alt+arrows still resize. The stored box stays the free box. Widening the window restores it.

Arrow keys on the handle move by `keyboard.moveStep` (default 24). Shift uses `keyboard.fastStep` (default 96). Alt+arrows resize from the bottom-right when `keyboard.resizeWithAlt` (default true) and `resizable` is not `false`. `ArrowLeft` decreases `x`, including in RTL. Keys clamp but do not snap, so a step smaller than the snap threshold can leave an edge. `data-snap` still lists the edges the box touches. The package does not announce that change. Use `onSnap` when the host should. Arrow keys in a field inside the handle (`input`, `textarea`, `select`, contenteditable), or ones a handler already prevented, are left alone. A pointerdown on a button inside the handle does not drag, unless the button has `data-yorozu-floating-panel-grip`: use that for a grip button that both drags and takes arrow keys.

The session marks the handle with `data-yorozu-floating-panel-handle` and sets `touch-action: none` on it and on `resizeHandle`, so a touch drag is not taken over by page panning. `destroy` restores the previous value. `default.css` gives the handle `cursor: grab` and `user-select: none` in the free layout.

Escape closes only while focus is inside the panel and no handler inside called `preventDefault`. A pointerdown outside does not close unless `closeOn.outside` is `true`, and then the reason is `"outside"`. Tab is not trapped.

Pass `focusCycle` to move focus with F6. From inside the panel, F6 focuses the first connected target. Shift+F6 focuses the last. From outside, F6 focuses `initialFocus()`, else the first focusable inside the panel, else the handle. Open and restore use the same order.

## Session

`open` reads `memory.key` from `sessionStorage` when the value is a finite `{ x, y, w, h }`. Otherwise it uses the dock. Pass `from` and `open` runs `growFromRect`. With no `from`, the panel fades in.

`close` runs `shrinkToRect` when you pass `to`. Otherwise it fades out. When the close settles, `onClose` is called with `"escape"`, `"outside"`, `"api"`, or `"history"`. When focus is inside at close, it moves to `returnFocus()`, else to `to` when it is an element, else to the first `focusCycle` target. Focus outside the panel is left alone.

Omit `level` to use `defaultLevel` from `@yorozu/animations` (`"med"` under `prefers-reduced-motion: reduce` when no level source is set). `"med"` fades open, close, minimize, and restore for 150ms, and a snap writes the box with no animation. `"low"` paints the end state immediately.

While closed, and once a minimize shrink settles, the panel gets `inert` and `visibility: hidden`, so the invisible box does not take clicks or focus. It is `inert` from the start of a close or minimize. `open` and `restore` reveal it.

`open` pushes a history entry so Back closes the panel. Pass `history: false` to skip it.

`minimize({ pill })` sets `pill.restore`, calls `onMinimize`, and shrinks to the pill. `pill.restore` calls `restore` and then deletes itself. `restore`, `close`, and `destroy` also delete `pill.restore`. You own the pill element. The package does not paint the pill or animate it. Minimize only shrinks the panel to the pill's rect.

`moveTo`, `snap`, and `clamp` write the box onto the element. `box` reads it back. `destroy` removes the listeners and releases the history entry.

In RTL, the default dock mirrors to `"top-left"` and the right inset applies on the left. An explicit `initial.dock` stays as you set it.

## Place

`initialBox`, `clampBox`, `snapBox`, `moveBox`, `resizeBox`, `narrowBox`, `edgesAt`, and `parsePanelBox` are pure. `snapBox` returns the box and the edges within the threshold. `edgesAt(box, container, margin)` reports the edges the box already touches, within half a pixel, and does not move it. `parsePanelBox(raw)` returns `{ x, y, w, h }` when `raw` is JSON of four finite numbers, and null otherwise. The session calls them. You can call them without a DOM.

## Install

```bash
pnpm add @yorozu/floating-panel
```
