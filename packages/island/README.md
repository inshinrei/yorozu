# @yorozu/island

Framework-agnostic anchored expanding island: motion, session, and a11y. You own the DOM. This package ships phase and width helpers, the interruptible session, CSS tokens, and optional default layout.

## Markup

Host these markers. Put `data-yorozu-island-backdrop` as a sibling overlay of `data-yorozu-island`, not inside it.

- `data-yorozu-island`
- `data-yorozu-island-trigger`
- `data-yorozu-island-shell`
- `data-yorozu-island-panel`
- `data-yorozu-island-backdrop`

Import `@yorozu/island/tokens.css`. Import `@yorozu/island/default.css` when you want the layout rules. Shell and panel text is `--yorozu-island-color`. Backdrop, background, text, and shadow follow `prefers-color-scheme`. `[data-theme="dark"]` and `[data-theme="light"]` on the island, the backdrop, or an ancestor win over the OS.

Assign `top` and `left` on the island root so the rest-tile origin sits on the trigger.

If you nest the backdrop under the island root, the root `z-index` creates a stacking context. The dimmer then paints over the shell. Raise the shell above `--yorozu-island-backdrop-z` in that case. Set backdrop token overrides on `[data-yorozu-island-backdrop]` or on a parent both nodes inherit from.

## Dim-only backdrop

By default the backdrop takes pointer events while the island is open, so a click on it closes with reason `"backdrop"`. Pass `backdropPassive: true` to `createIsland` when the backdrop only dims. It then keeps `pointer-events: none`, clicks reach the page, and a press outside the island still closes it with `"outside"` unless `closeOnOutside` is `false`. Use `closeOnOutside: false` too when the page underneath must stay usable with the island open. An `inertTarget` stays inert while the island is open, so clicks do not reach that node.

## Width on the shell

`default.css` sets `width` on the shell. Animating that layout property is a deliberate exception. The node is small (40px rest, 560px max) and isolated with `contain: layout paint`. Do not add a CSS transition on shell `width`, `transform`, or `opacity`.

## Session

Call `createIsland` with the host-owned nodes. The session opens and closes the shell, binds Esc, outside click, the history layer, and focus. You own results, fetching, and the active row.

If you omit `level`, the session uses `defaultLevel` from `@yorozu/animations`. Pass `motion.get` from `createMotionPreference` when you store a user override. `createIsland` always opens with `panelReveal: "clip"`. It does not accept `panelReveal`, `resetOnClose`, or `onSettle`. Call `createAnchoredExpand` when you need the width tween or a settle callback.

```ts
import { createMotionPreference } from "@yorozu/animations"
import { createIsland } from "@yorozu/island"
import "@yorozu/island/tokens.css"

let motion = createMotionPreference()
let island = createIsland({
    root,
    trigger,
    shell,
    input,
    panel,
    backdrop,
    level: motion.get,
})
```

⌘K or Ctrl+K opens. When `event.key` is an ASCII letter, only that letter matches. A Dvorak or AZERTY key that produces a different letter does not open the island. When `event.key` is not an ASCII letter, the shortcut also matches `event.code` (`KeyK`). The physical K key still opens the island on a non-Latin layout. Esc clears a non-empty input then closes. Esc is ignored while an IME is composing. A pointerdown outside the island and trigger closes. Back pops the history entry. Opening again after Back, including a pointer on the shell while the island is still closing, pushes a new history entry. `destroy()` releases that entry. Focus returns to the trigger.

If the root has no `role`, `createIsland` sets `role="dialog"` and `aria-modal="true"`. It does not overwrite a role you set. If the trigger has no `aria-controls` and the root has an id, it sets `aria-controls` to that id.

`label` sets `aria-label` when the root has no `aria-labelledby`. `labelledBy` sets `aria-labelledby` and removes `aria-label`. Omit both when the host already named the dialog.

`close("select")` skips focus restore so you can move focus into the opened result.

`relayout()` retargets width while the island is not closed. Call it from a window `resize` listener.

## Non-modal

Pass `modal: false` to leave the page usable while the island is open. Omit `modal`, or pass `true`, for the modal session.

When the root has no role, the session sets `role="dialog"`. A non-modal session always sets `aria-modal="false"`, including when you already set `aria-modal="true"`. The session does not replace a role you set.

The session does not trap Tab, so focus can leave the island. It does not set `inert` on `inertTarget`. A pointerdown on the backdrop or outside the root does not close the island. `close("backdrop")` and `close("outside")` still close when you call them.

The session does not write `pointer-events` on the backdrop. It does not pass the backdrop to `createAnchoredExpand`, so the backdrop does not dim. The element stays in the DOM as you left it.

Escape runs the clear-then-close or close path only while focus is inside the root. Escape while focus is outside does nothing. Escape during IME composition stays ignored.

On close, focus goes back to the trigger only while focus is still inside the root or on `body`. Focus the user moved to the page stays there.

History, the shortcut, arrow keys, and the open and close timings stay the same.

## Point-anchored placement

`placeActionIsland` is a pure helper. You pass a point, the design width and height, and the viewport. It returns `left`, `width`, `height`, and either `top` in `"below"` mode or `bottom` in `"docked"` mode. It never flips above the point.

Placement chooses `"below"` or `"docked"` from the height after the `minHeight` and `maxHeight` clamps. A short island padded to 280px docks when that padded box would overflow the bottom margin.

Once `"docked"`, it stays docked until you close it. Pass `prevMode: "docked"` on resize so a taller viewport does not jump it back to `"below"`. Height is locked at that call. Call it again on window resize with the same design height. Pass a lower `minHeight` when a short island should not be padded to 280px.

`growFromRect` and `shrinkToRect` animate a node that you already laid out. Open translates and clips from a source rect. Close shrinks to a rect you pass. Both measure the island with `translate` set to `none`, then restore it. An in-flight offset is not part of the tile. If you omit `level`, they use `defaultLevel` from `@yorozu/animations`, the same way `createIsland` does. You own the DOM.

Both take `durationMs` (shape duration; default 360 on open, 240 on close), `easing` (replaces the spring curve) and `reducedMs` (the fade at the reduced level; default 150). A custom `durationMs` re-solves the spring so the overshoot lands inside it. On close the fade delay and fade duration scale with it, so the fade still ends with the shape. `"low"` ignores all three and snaps.

```ts
growFromRect(el, { from, radiusTo: 22, durationMs: 560, reducedMs: 240 })
shrinkToRect(el, { to: from, durationMs: 560, reducedMs: 240 })
```

`shrinkToRect` takes `mode`. `"clip"` (default) keeps the 1.2.2 close: the island clips down to the rect. `"scale"` (1.2.3) moves and scales the whole island into the rect with `translate` and `scale` from the top-left corner, counter-scales `border-radius` so the corners land on `radiusTo`, and fades over `fadeFor` (share of the shape time, default 90/240 ≈ 0.375) starting at `fadeAt` (default 190/240 ≈ 0.79, the same fade as the clip close; both are fractions of the shape duration counted from the call, so `fadeAt` includes the 30 ms shape delay). Use it when the content has to stay visible while it shrinks, for example a hand-off into a button. The next `growFromRect` or `shrinkToRect` on that node clears the inline `scale` and restores the `border-radius` and `transform-origin` from before the scale close. `"med"` is the same 150 ms fade for both modes.

```ts
shrinkToRect(sheet, { to: buttonRect, mode: "scale", radiusTo: 12, durationMs: 420 })
```

`createActionIsland` opens a host-owned `position: fixed` node. You render the content. The session places the node, grows and shrinks it, traps Tab, and binds Esc, a catcher, and history. Focus returns to `invoker` unless the close reason is `submit`. If you omit `invoker`, the session uses the focused element when that element is outside the island. If the host already set a role, the session does not overwrite it.

`reopen()` grows the island again while it is closing, or after it has closed. A close that is still running reverses from the current motion. `level: "low"` snaps. A new `createActionIsland` on the same element destroys the previous session first. The old session does not restore focus or call `onClose`. The new session keeps the previous `invoker` when the focused element is inside the island, and Back closes the new island.

`label` sets `aria-label` when the element has no `aria-labelledby`. `labelledBy` sets `aria-labelledby` and removes `aria-label`. Omit both when the host already named the dialog.

If `isDirty()` is true, Esc and outside click call `onDiscardPrompt` and stay open. Pass `{ force: true }` to close anyway. The catcher swallows the outside click so the element below is not activated.

Content changes do not move or resize the island. `relayout()` and window resize re-place from the same point and `height()`. Once docked, it stays docked until close. A below-to-docked relayout animates for 360ms. Reduced motion snaps.

If you omit `level`, the session uses `defaultLevel` from `@yorozu/animations`.

```ts
import { createActionIsland } from "@yorozu/island"

let island = createActionIsland({
    el,
    point,
    width: 320,
    height: () => 200,
    minHeight: 80,
    label: "Confirm",
    invoker,
    isDirty: () => dirty,
    onDiscardPrompt: showDiscard,
})
```

## Fit row

`fitRow` is a pure helper. You pass item widths, the available row width, an optional gap, and the overflow tile width. It returns how many items stay visible, how many hide, and the px used.

When everything fits, there is no overflow tile. Otherwise it reserves the "+N" tile and drops items from the end until items, gaps, and the tile fit. The tile width can depend on the hidden count. `minVisible` keeps at least that many items even if the tile then overflows. You measure and render.

```ts
import { fitRow } from "@yorozu/island"

fitRow({ widths: [64, 64, 176, 64], available: 360, gap: 6, overflow: 64 })
// { visible, hidden, used }

fitRow({
    widths,
    available,
    overflow: (hidden) => (hidden >= 10 ? 52 : 44),
    minVisible: 1,
})
```

## Install

```bash
pnpm add @yorozu/island
```
