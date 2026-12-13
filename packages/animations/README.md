# @yorozu/animations

Framework-agnostic compositor motion primitives for the browser.

## Install

```bash
pnpm add @yorozu/animations
```

Import from the package root:

```ts
import {
    createSharedElement,
    playSharedElement,
    createViewSlide,
    createSlidingIndicator,
    createListReorder,
    prefersReducedMotion,
    canAnimate,
    resolveViewSlideMode,
} from "@yorozu/animations"
```

## What it is

Small, host-driven helpers built on the Web Animations API (WAAPI). Motion stays on compositor-friendly properties — primarily `transform` and `opacity` — so frames stay cheap.

The package is framework-agnostic: factories return plain controllers; you own the DOM, measurement timing, and when to call into the API. No framework effects, no layout thrashing inside the helpers.

## Shared element

Prefer `createSharedElement` for gallery open/close — it owns cancel of the previous flight. `playSharedElement` is a module singleton and is not the gallery path.

```ts
import { createSharedElement, type Rect } from "@yorozu/animations"

const se = createSharedElement()
const from: Rect = thumb.getBoundingClientRect()
const to: Rect = stage.getBoundingClientRect()

const playback = se.play({
    host: document.body,
    from,
    to,
    imageUrl: thumb.src,
    hideTarget: stage,
})
// playback?.done is Promise<boolean> — true if finished, false if cancelled
// se.cancel() aborts an in-flight clone
```

`playSharedElement(opts)` remains exported for one-shot use without a retained controller (still returns `Playback | null`).

One dest-sized clone at a time (`cloneCount()` is 1 in flight, else 0). Pass `image` (`CanvasImageSource`) to paint the clone from a bitmap and skip `imageUrl` decode; without `image`, the clone is `<img src=imageUrl>`.

`playOpen` / `playClose` accept seeds and viewport insets when the host does not already have both rects. Math helpers (`computeFlight`, `computeOpenFlight`, …) are exported for custom layouts.

## Cancel groups

One `createCancelGroup()` per shell. `take(slot, playback)` owns the slot: a new occupant cancels the previous one. Use named slots (`"inbox-layer"`, `"dock"`, …) instead of `element.getAnimations()` as ownership.

```ts
import { createCancelGroup, createFade } from "@yorozu/animations"

const group = createCancelGroup()
const fade = createFade(overlayEl)
group.take("overlay-fade", fade.setVisible(true))
// later: group.cancel("overlay-fade") or group.cancelAll()
// fade.destroy() cancels the in-flight fade without throwing when idle
```

## Loading reveal

`createLoadingReveal` shows a placeholder only when the content is still missing after `delayMs` (200), keeps it for at least `minVisibleMs` (400) once it appeared, then fades the content in over it while the placeholder fades out (opacity only, 200 ms). A load that finishes inside the delay never mounts the placeholder, so nothing flashes. `med` shortens every fade to 150 ms linear, `low` swaps instantly; the delay and the minimum stay.

```ts
import { createLoadingReveal } from "@yorozu/animations"

let reveal = createLoadingReveal({
    content: historyEl,
    mountPlaceholder: () => {
        let el = skeletonEl.cloneNode(true) as HTMLElement
        host.prepend(el)
        return el
    },
})
reveal.start()
let history = await loadHistory()
await reveal.resolve(() => renderHistory(historyEl, history)).done
```

The package draws nothing. The placeholder, its shimmer and its colours are the host's. Call `start` only when there is nothing to show yet; content that is already cached is rendered directly.

## Fade

`createFade` fades opacity. `offset` adds a slide, and only level `high` runs it. A `{ x: 0, y: 0 }` offset does not slide. `med` fades opacity for the resolved duration and leaves `translate` alone. `low` snaps opacity and does not write `translate`, even when `durationMs` is a function that returns a positive number. `offset.x` and `offset.y` are physical pixels. Positive x is right and positive y is down. The package does not mirror `offset` when the document is RTL.

A `durationMs` number is used for both directions. A function runs when the visibility changes, with the current level and `"in"` or `"out"`, so show and hide can differ. Calling `setVisible` again with the same value does not call it. Opacity and the slide share that duration and `easing`. A reverse while a fade is running starts from the computed opacity. When the new run still slides, it also starts from the computed `translate`. The duration is scaled by the absolute opacity distance.

```ts
import { createFade } from "@yorozu/animations"

const backButton = document.createElement("button")
const fade = createFade(backButton, {
    durationMs: (level, direction) => {
        if (level !== "high") return 120
        return direction === "in" ? 160 : 120
    },
    offset: { x: -6, y: 0 },
})
fade.setVisible(true)
```

The slide writes the CSS `translate` property. An inline `translate` that was already there is restored when the playback finishes and on `destroy`. `cancel` leaves the in-flight `translate` until one of those. `transform` is left as the caller set it.

## Crossfade

Swap the visible child of one cell. `active` is the first paint, and that paint is instant. A deep link passes `active: "archive"`.

```ts
import { createCrossfade } from "@yorozu/animations"

const cell = document.querySelector(".title") as HTMLElement
const chats = document.createElement("span")
chats.textContent = "Chats"
const archive = document.createElement("span")
archive.textContent = "Archive"
cell.append(chats, archive)

const titles = createCrossfade({
    cell,
    items: { chats, archive },
    active: "chats",
    widthDelayMs: (from, to) => (from === "archive" && to === "chats" ? 40 : 0),
})

titles.show("archive")
```

The cell becomes an `inline-grid` with `position: relative` and `overflow: hidden`. Each item gets `grid-area: 1 / 1`, `justify-self: start`, and `min-inline-size: 0`. The active item stays in flow at opacity `1`. The others are `position: absolute`, opacity `0`, `aria-hidden="true"`, and `inert`.

`show` reads `level` each call. Omit `level` to use `defaultLevel` / `setLevelSource`.

| Level  | What runs                                                                                                                                                                                                                                                |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `high` | Outgoing opacity 100ms `MOTION_EASE`. Incoming opacity 180ms `MOTION_EASE`, delayed 40ms when it starts from opacity at or below 0.01. Cell width 220ms `MOTION_SPRING_EASE` after `widthDelayMs` (default 0), when the width changes by more than 1px, then the inline width is removed. |
| `med`  | Opacity crossfade 120ms `linear`. Width snaps.                                                                                                                                                                                                           |
| `low`  | Instant swap.                                                                                                                                                                                                                                            |

`widthDelayMs` is a number or `(from, to) => number`, default 0. `from` is the active key. `to` is the key passed to `show`. The function runs on a `show` that changes the key while `width` is enabled. `show` takes no per-call options. `med` snaps the width and `low` is instant, so both ignore the delay.

`durationMs` changes the incoming fade at `high`. The outgoing fade stays 100ms. `show` of the active key starts no new run. While a run is in flight it returns that playback. When the key is already showing and nothing is running, `done` is `true`. A key that is not in `items` also resolves `true` and leaves the active item. A `show` during a transition resolves the previous playback `false` and continues from the current opacity and the cell's used width. The 40ms incoming delay applies only when that item's opacity is at or below 0.01. `destroy` cancels the run (`done` is `false`) and cancels only the crossfade's own tracks: `width` on the cell and `opacity` on the items. A host animation on another property of the cell keeps running. A host animation on the cell's `width`, or on an item's `opacity`, is cancelled by a `show` that changes the key and by `destroy`. `destroy` then removes the styles and attributes the primitive added on the cell and on every item, including opacity. Hidden items are not left at opacity `0`. A later `show` resolves `false`.

At `high`, with `width` left on, the from width is `parseFloat(getComputedStyle(cell).width)`. A running width animation is committed and cancelled before that read, so the next tween continues from that used width. The target puts the incoming item in flow, sets the cell to `width: max-content` and `flex-shrink: 0` only for that read, and reads the same property. The number is the cell's own used width. `box-sizing` decides whether that width includes the cell's padding and border. The previous inline width and `flex-shrink` are restored before the tween. A scaled ancestor does not change that computed width. When the computed width is `auto` or not a number, the measure uses `getBoundingClientRect().width`. After a finished `"high"` run the inline width is cleared, and the active item is back in flow, so a later font load reflows the cell. For a single-line title, set `white-space: nowrap` on the items. Pass `width: false` to fade opacity, skip the width tween, and clear an inline width. `med` and `low` also clear an inline width instead of tweening it.

If the cell has `max-inline-size`, an item ellipsis needs `max-inline-size: 100%`, `overflow: hidden`, and `text-overflow: ellipsis` on the item. Without `max-inline-size: 100%` the text hard-clips.

In a fixed-size grid track, set `max-inline-size: 100%` on the cell, or size the track `auto` / `max-content`.

A shrinkable flex cell dips on the first frame. Set `flex-shrink: 0` on a flex cell. Do not stretch a flex cell.

## Property track

Tween one CSS camelCase property (`width`, `opacity`, `transform`, `clipPath`) from the current computed value. The inline style holds the rest value, so a later `to` on the same property starts from the live visual.

```ts
import { animateFrom, createPropertyTrack } from "@yorozu/animations"

const track = createPropertyTrack(shell)
track.to("width", "400px", { durationMs: 360 })
track.to("width", "40px", { durationMs: 240 })
```

`animateFrom` is the one-shot form. Defaults are `easing = MOTION_EASE`, `delayMs = 0`, and `from = getComputedStyle(el)[prop]`. Pass `from` to start from a known rest pose. `fill: "backwards"` holds `from` during a delay.

Duration 0, or a detached element with empty computed and no `from`, writes rest and skips WAAPI. `cancel()` commits the current visual with `commitStyles` when present, so the element does not jump to rest. `clip-path: none` does not interpolate. Pass an explicit `from` inset.

The track reads computed, then cancels the previous animation on that property, then writes rest.

## Springs

`springEasing` samples a damped spring into CSS `linear()`. WAAPI plays the curve. There is no JS per frame. Gesture velocity is out of scope.

```ts
import { animateFrom, SPRING_SMOOTH, springEasing } from "@yorozu/animations"

animateFrom(shell, "width", "400px", {
    durationMs: SPRING_SMOOTH.durationMs,
    easing: SPRING_SMOOTH.easing,
})

const open = springEasing({ response: 0.42, dampingFraction: 0.8 }, { durationMs: 360 })
animateFrom(shell, "width", "400px", { durationMs: open.durationMs, easing: open.easing })
```

`SPRING_SMOOTH`, `SPRING_SNAPPY`, and `SPRING_BOUNCY` match iOS 17 (duration 0.5s, bounce 0 / 0.15 / 0.3). Pass `durationMs` to truncate the sample window and pin the last point to 1. When `CSS.supports("animation-timing-function", "linear(0, 1)")` is false, `easing` is `MOTION_EASE` and `durationMs` is still the settle or truncated time.

`clampLinearOvershoot(easing)` sets every point from the first one at or above 1 to 1, so the spring stops at its target and never passes it. `normalizeLinearEnd(easing)` divides every point by the second-to-last one and pins the last to 1, which removes the final jump of a spring cut off before it settles. Both return any other easing string (such as the `MOTION_EASE` fallback) unchanged. `normalizeLinearEnd` is meant for critically damped or overdamped springs. On an underdamped spring it rescales by a ringing sample.

## Stagger

Cap delays for entering rows. Items past `max` share the last delay. Hidden nodes (`offsetParent === null`) skip and do not consume a step.

```ts
import { playStagger, staggerDelays } from "@yorozu/animations"

staggerDelays(8, { stepMs: 28, max: 6, startMs: 150 })
// [150, 178, 206, 234, 262, 290, 318, 318]

playStagger(
    rows,
    [
        { opacity: "0", transform: "translateY(6px)" },
        { opacity: "1", transform: "translateY(0)" },
    ],
    { durationMs: 200, level: motion.get },
)
```

Defaults are `stepMs` 28, `max` 6, `startMs` 0. `med` plays one shared opacity fade with delay 0. `low` writes the last keyframe and skips WAAPI. `done` settles when the last item finishes. `cancel` cancels every item. `fill: "both"` holds the first keyframe during the delay.

By default a finished stagger leaves one finished animation on every row (`fill: "both"` keeps the last frame). Pass `cleanup: true` for lists that live on: the fill becomes `"backwards"` (the first frame still holds during the delay) and every animation is cancelled when the last one finishes, so the row returns to its stylesheet state and nothing is left on the element. Use it when the final keyframe equals the resting CSS. Cancel before the end, and the usual `cancel()` path applies.

## Shake

`playShake(el, options?)` is the error cue for an input or a code row. At `"high"` it moves the element sideways along 0, -8, 8, -6, 6, -2.8, 0 px over 360 ms (linear, the decay is in the offsets) with the individual `translate` property, so a `transform` on the element stays as it is. At `"med"` it does not move: the element dips to 0.55 opacity and back over 150 ms. At `"low"` it does nothing and `done` resolves `true`. The element returns to its resting state (`fill: "none"`). `cancel()` stops it and `done` resolves `false`.

```ts
import { playShake } from "@yorozu/animations"

playShake(codeRow)
playShake(field, { axis: "y", offsets: [0, 4, 0], durationMs: 200, reducedMs: 150 })
```

Options: `offsets`, `durationMs` (360), `axis` (`"x"`), `easing` (`"linear"`), `reducedMs` (150), `reducedOpacity` (0.55), `reducedCue` (`"dip"`), `level`. Pair it with an error message in text. Motion is never the only signal.

`reducedCue: "none"` skips the `"med"` dip and resolves `done` `true` at once. Use it when the host already has a non-motion cue, for example the error tint of an auth field that transitions on its own. A dip on top of that tint reads as a flash.

## Scroll to anchor

`playScrollToAnchor(scroller, options)` jumps a chat history to a message that may not be loaded. When `find()` returns the element, `"high"` snaps to one viewport short of it when it is more than `snapViewports` (3) viewports away, then tweens with `playScrollTween`; `"med"` and `"low"` jump. When `find()` returns null, it calls `load()` (the host fetches the window around the target, renders it and shows its skeleton meanwhile), then places the target instantly, so the new content never scrolls past the reader. `align` is `"start"` (default), `"end"` or `"center"` against `insetStart` / `insetEnd` (header glass and sticky pill / composer). A rejected `load()` resolves `done` `false` with `phase` `"error"` and leaves the scroll as it was; show the error inline and call again for Retry. `cancel()` stops the tween or drops the pending placement.

```ts
import { playScrollToAnchor } from "@yorozu/animations"

const jump = playScrollToAnchor(history, {
    find: () => col.querySelector(".unread-sep"),
    load: () => fetchAround(firstUnread).then(render),
    insetStart: 104,
    level: motion.get,
    durationMs: 420,
    onPhase: (p) => (p === "load" ? skeleton.start() : undefined),
})
```

`anchorScrollTop` and `snapStart` are the pure helpers behind it.

## Sticky pill

`createStickyPill(options)` drives a chat's date pills. In `"sticky"` mode (default) every section header is `position: sticky` in your CSS; the controller marks the stuck one with `data-stuck` (style it with a fill change only) and reports the section under the top edge through `onActive`. In `"float"` mode one `overlay` pill under the top edge shows the label of that section while the user scrolls, hides when the section's own header reaches the edge (the inline pill takes over) and after `idleMs` (1400) without scrolling. A label change rolls up over `rollMs` (220) at `"high"`, cross-fades over `reducedMs` (150) at `"med"`, and is instant at `"low"`. `insetTop` is the header clearance plus the gap.

```ts
const pill = createStickyPill({
    scroller: history,
    sections: () => [...col.querySelectorAll(".day-sec")],
    header: (s) => s.querySelector(".dpill-row"),
    mode: "float",
    overlay,
    overlayLabel,
    insetTop: 72,
    level: motion.get,
})
```

`update()` re-measures after you render; `destroy()` removes the scroll listener and clears `data-stuck` and the overlay's `data-visible`.

## Anchored expand

Grow a host-owned shell from a rest tile, unfold an optional panel, dim a backdrop, then stagger content. Reverse reads the live computed style, so an in-flight open can close without jumping to rest.

```ts
import { createAnchoredExpand } from "@yorozu/animations"

const expand = createAnchoredExpand({
    shell,
    panel,
    backdrop,
    content: () => [input, clearBtn],
    panelContent: () => [...panel.querySelectorAll("button")],
    getTargetWidth: () => 560,
    level: motion.get,
    lock,
})
void expand.open().done
expand.close()
expand.retarget()
```

A fresh open, when phase is `closed` and the shell is idle, uses rest `from` values and the timing delays. Reverse from `closing` to `opening` or `opening` to `closing` uses delay 0 and no rest `from`. A generation counter drops stale completions. A superseded `done` is `false`. Only the latest `done(true)` sets phase to `open` or `closed`.

`med` snaps geometry and crossfades shell, panel, and backdrop opacity over `reducedMs` (150) linear, with no stagger. `low` writes the end pose and settles `opening` then `open` in the same call. `retarget()` while `open` or `opening` tweens width with `SPRING_SMOOTH`. Pass `lock` to acquire `"anchored-expand"` at level `"any"` for a timed shape run. Duration 0 does not take the lock. `destroy()` cancels tracks and clears inline `width`, `transform`, `opacity`, and `clip-path`.

Default rest is 40px at scale 0.85. Open shape is 360ms. Close shape is 240ms after a 30ms delay. Pass `timing` with any subset of the fields to override the defaults. `expand.timing` is that merge, frozen (`open`: shape, panel delay and duration, dim, content delay and duration, stagger; `close`: content, shape delay and duration, panel, dim; `reducedMs`), so a host can line up its own tracks with the shape without copying constants.

`panelReveal` sets how the panel shows. `"clip"` (default since 1.2.3) writes the target width at the start and reveals the box through the tile clip, so the clip is measured against the width the panel actually has. `"width"` keeps the 1.2.2 width tween: the panel width tweens from `restWidth` and the tile is measured for `restWidth`, so the visible panel follows the box. With the default springs the box overshoots, and so does the visible panel, by about 5 px on a 380 px target (1.2.2 showed about 2 px, because its clip hid the rest). In 1.2.2 the tile was measured for the target width while the width tweened, so the panel stayed 0 px wide until 124 ms on Search and 120 ms on Pins (desktop 1440×900, full motion, seeked every 4 ms).

`resetOnClose: true` cancels the tracks and clears the inline `width`, `transform`, `opacity` and `clip-path` on the shell, panel and backdrop once a close settles, so host CSS (hover, responsive widths) applies again. `onSettle(phase)` runs after that for `"open"` and `"closed"`. A superseded run does not call it.

The host places the shell and the panel. For `align: "end"`, put both on their right edge, for example with `right`. The panel width tween grows the box from the edge it is positioned by. A panel placed with `left` and a fixed width grows away from the anchor. The rest tile is `restWidth` wide at `restScale` (0.85), so it shows as `restWidth * 0.85` wide, centered on the origin. Pass the control's width divided by `restScale` when the tile has to match a control exactly.

`align` defaults to `"start"`. The shell still grows from a 40px tile at the top-left. `"end"` keeps that tile on the right-hand end. `restWidth` is a number or a function. A fresh open starts the width tween at that width, and close returns the shell width to the same value. When `restWidth` is omitted or not a finite number, the tween uses `restPx`.

`overshoot` defaults to `true`. When `overshoot` is omitted or `true`, shell width, shell scale, and panel clip keep their spring easing strings. When it is `false`, those properties use the clamped open curves and the normalized close curve. `expand.easing` exposes the raw springs and those curves. The panel width tween follows the shell width curve, so a panel placed by its far edge never passes its final width either. Panel `translateY` keeps the raw spring (a peak under 0.1px).

## Layout size writer

Scheduled `readPx` / `writePx` under the heavy lock; not a height WAAPI helper. Prefer compositor substitutes (`scaleY` / clip) for chrome; do not height-tween a scrolling column.

```ts
import { createHeavyAnimationLock, createLayoutSizeTween } from "@yorozu/animations"

const lock = createHeavyAnimationLock()
const size = createLayoutSizeTween({
    readPx: () => readPanelSize(),
    writePx: (px) => writePanelSize(px),
    applyRest: () => clearPanelSize(),
    lock,
})
size.play(240, 200)
```

`snap()` applies rest immediately and cancels an in-flight play — call it to interrupt, not on the next line after `play`.

## Layout grow

FLIP-invert one chrome node’s block size (composer, shelf). Auto `ResizeObserver` unless `observe: false`. `play(toPx)` inverts from the last snapshot (or the initial size) then tweens. Inner clock is `createLayoutSizeTween` (`easeOutCubic`, `LAYOUT_GROW_MS`). Omitting `isEnabled` tweens only while `defaultLevel()` is `"high"`. `"med"` and `"low"` snap the play and the observer. Pass `isEnabled` to replace that check, including `() => canAnimateFull(level)` when a stored level should win.

```ts
import { canAnimateFull, createLayoutGrow, createHeavyAnimationLock } from "@yorozu/animations"

const lock = createHeavyAnimationLock()
const grow = createLayoutGrow({
    el: composerEl,
    lock,
    isEnabled: () => canAnimateFull(level),
    onDelta: (deltaPx) => {
        if (pinned) scroller.scrollTop += deltaPx
    },
})
// destroy() on teardown
```

Do not attach this to a scrolling column of rows — use list shift.

## Anchored grow

`run(mutate)` reads the border box, calls `mutate`, and eases that box to the size after the mutation. One grow runs at a time. A second `run` cancels the open playback and starts from the live border box. The default axis is `"both"`, so a collapse also eases the width to 0. Pass `"block"` for a height-only collapse. `"inline"` leaves height alone. `to: "zero"` eases the size to 0. When the axis includes block, that collapse also eases vertical margin and padding to 0. `from: "zero"` eases them in from 0 the same way. The run then restores the inline values the host had, so the natural size shows. After a `to: "zero"` collapse the element is back at full size when `done` resolves, so remove it in the `done` callback, not a frame later. The tween writes border-box sizes and sets `box-sizing: border-box` inline while it runs, so content-box elements do not jump. Both size channels of the axis are written for the whole tween, even one that does not change, so a width tween that re-wraps text cannot change the height.

The default duration is 260ms (`ANCHORED_GROW_MS`). The default easing is `ANCHORED_GROW_EASING` (`cubic-bezier(0.2, 0, 0, 1)`).

`pin` writes `scrollTop` in one of three modes:

- `"end-if-at-end"` (default) keeps the scroller at the end when the distance to the end was less than `endThresholdPx` (default 6) before `mutate`. Otherwise it keeps the anchor stable.
- `"stable"` keeps the anchor's viewport top, minus the scroller's viewport top, at the value measured before `mutate` (after it, when the anchor was not connected yet). When you pass no `anchor` and `el` sits entirely above the viewport, it holds `el`'s bottom edge instead, so the rows the user reads do not move.
- `"none"` does not write `scrollTop`.

`"high"` tweens and holds the heavy lock with reason `"anchored-grow"`. `"med"` changes the size immediately and calls `reducedFade` once if you passed it. `"low"`, and `isEnabled` returning false, change the size immediately and do not call `reducedFade`.

`onFrame` receives linear progress. `delayMs` holds the from size. `clip` defaults to true and sets `overflow: hidden` for the tween. `anchor` defaults to the element. A detached element resolves false and leaves no inline styles. An easing that is not `cubic-bezier(...)` falls back to `ANCHORED_GROW_EASING`. Border widths are not eased.

Use this when a mutation changes an element's border box inside a scroller. `createLayoutGrow` is one axis and does not pin a scroller.

```ts
import { createAnchoredGrow, createHeavyAnimationLock } from "@yorozu/animations"

const lock = createHeavyAnimationLock()
const grow = createAnchoredGrow({
    el,
    scroller,
    lock,
    reducedFade: (node) => fade(node),
})
grow.run(() => {
    el.replaceChildren(next)
})
```

`finish()` clears the inline size and resolves the open playback true. `destroy()` cancels that playback.

## List shift

Variable-height FLIP for transcript rows. Geometry is `getBoundingClientRect` relative to `root`. Idle `root` scroll rebases stored tops without playing; `snapshot()` holds them until `play()` so stick-to-bottom still inverts. Insert/delete: `snapshot()` before mutate, `register` / `destroy` the row, then `play()`. Edit/reaction size changes can auto-play via row `ResizeObserver`. Omitting `isEnabled` follows `defaultLevel` the same way as layout grow: `"high"` FLIPs, `"med"` and `"low"` rebase. Duration 0 or `isEnabled` false also rebases. A passed `isEnabled` replaces the default.

```ts
import { canAnimateFull, createListShift } from "@yorozu/animations"

const shift = createListShift({
    root: scrollerEl,
    isEnabled: () => canAnimateFull(level),
    lock,
})
const handle = shift.register(rowEl, rowId)
// insert:
shift.snapshot()
scrollerEl.append(newRow)
shift.register(newRow, newId)
shift.play()
```

Do not use `createListReorder` for variable-height chat rows.

## Send flight

Own send composes `playSendFlight` with `createListShift`; incoming is list shift only. Dest `opacity: 0` until `playback.done`.

## Element flight

`playElementFlight` moves a glyph, or a clone of a node, from a rect onto an element. `host` is required. `"high"` arcs over 420ms. `"med"` fades the target opacity over 150ms. `"low"` settles and writes nothing. `done` resolves when the flight ends, before the land pulse ends. The target rectangle is read once, when the flight starts. The ghost is `position: fixed` on `host`. A transformed host offsets the landing, as it does for `playSendFlight`. A later call for the same target cancels the flight already running, including a `low` call, which otherwise writes nothing.

```ts
import { playElementFlight } from "@yorozu/animations"

let chip = document.createElement("span")
playElementFlight({
    host: document.body,
    from: { top: 0, left: 0, width: 32, height: 32 },
    to: chip,
    content: "❤",
})
```

## Intensity

Three playback levels. A stored pick owns playback. With no stored pick, `get()` uses `defaultLevel()`. Pass one `motion.get` into island and motion factories.

| Level  | Meaning                      |
| ------ | ---------------------------- |
| `low`  | no motion (instant switches) |
| `med`  | softer transitions           |
| `high` | full transitions             |

```ts
import { createMotionPreference, canAnimate, resolveViewSlideMode } from "@yorozu/animations"

let motion = createMotionPreference({ stored })
let level = motion.get()
// no stored pick follows defaultLevel()
// motion.set("low") stores a pick; later OS changes do not change get()
// motion.set(null) forgets the pick and follows defaultLevel() again

resolveViewSlideMode(level, "stack") // none | crossfade | push
resolveViewSlideMode(level, "layer") // none | crossfade | cover
canAnimate(level) // false only for low
canAnimateFull(level) // true only for high. Layout grow, list shift, and send morph.
```

`pickAnimationLevelFromRatio` / `stepAnimationLevel` / `cycleAnimationLevel` drive a three-stop slider. `watchReducedMotion` is the raw OS subscription. `prefersReducedMotion()` stays an honest media-query probe. When you omit `level`, the primitive uses `defaultLevel`. `defaultLevel` calls the `setLevelSource` callback first. `"high"`, `"med"`, or `"low"` from that callback is the level. A `null` return follows `prefers-reduced-motion`. No source does the same. The OS reduce query selects `"med"`. Otherwise the level is `"high"`.

```ts
import { createMotionPreference, setLevelSource } from "@yorozu/animations"

let motion = createMotionPreference({ stored })

setLevelSource(() => motion.get())
setLevelSource(() => motion.stored)
setLevelSource(() => "med")
setLevelSource(null)
```

`setLevelSource(() => motion.get())` and `setLevelSource(() => motion.stored)` can both be the source. `get()` returns the stored level when one is set, and the OS level when nothing is stored. `stored` is that level, or `null` when nothing is stored. If the source calls `defaultLevel` again, that inner call returns the OS level.

`"high"` is full motion. `"med"` fades only. Layout grow, list shift, and bounce do not run, and the overscroll duration is 0. A passed `level`, `isReduced`, `isEnabled`, `prefersReducedMotion`, or `getDurationMs` replaces that default. `createListReorder`, `createLayoutGrow`, `createListShift`, `createOffsetDrag`, and `createOverscrollBounce` have no `level` argument. Omitting their motion option follows `defaultLevel` the same way.

## View slide

Panel stack transitions driven by an active key. Built-in modes: `push` (full-width), `crossfade` (±1.5rem + opacity), `cover` (translate + opacity leave + 200% enter; pass `coverMotion: "scale"` only when the host snapshots the leaving pane), `peek` (~20% back + dim), `lift` (vertical ±100%), `zoom` (scale 1.1 / 0.95), `reveal` (`clip-path` inset wipe), `none`.

```ts
import { createViewSlide, slideDirectionByIndex, resolveViewSlideMode } from "@yorozu/animations"

const items = [{ id: "a" }, { id: "b" }, { id: "c" }]
const slide = createViewSlide({
    getMode: () => resolveViewSlideMode(level, "stack"),
    getDirection: (from, to) => slideDirectionByIndex(from, to, items),
    mountPolicy: "active-plus-leaving", // or "keep-visited"
    onChange: () => {
        // re-render from slide.mountedKeys / slide.animating / slide.leavingKey
    },
})

// Render only keys in slide.mountedKeys, then:
const handle = slide.attach(panelEl, key)
slide.setActive(nextKey)
// handle.update(newKey) / handle.destroy() when the node unmounts
```

`setActive` starts the pair animation when both panels are attached. `mountedKeys`, `role`, and `isVisible` drive host rendering. Optional `onChange` fires on animation start, finish (including mode `"none"` instant settle), and whenever `mountedKeys` / `animating` / `leavingKey` flip — including `cancel` / `destroy` when state actually changed. Drive host state from the callback, not a poller. Call `cancel` / `destroy` on teardown.

## Dock

Edge panel open/close with an optional backdrop fade.

```ts
import { createDock } from "@yorozu/animations"

const dock = createDock({
    getMode: () => "slide",
    onChange: () => {
        // re-render from dock.mounted / dock.leaving / dock.animating
    },
})

dock.attach(panelEl)
dock.attachBackdrop(backdropEl)
dock.setOpen(true)
```

Optional `onChange` fires on animation start, finish (including mode `"none"` instant settle), and whenever `mounted` / `animating` / `leaving` flip — including playback `cancel` / `destroy` when state actually changed. Drive host state from the callback, not a poller.

## Sliding indicator

Track an underline (or similar) under the active control. Size snaps; only position is tweened.

```ts
import { createSlidingIndicator } from "@yorozu/animations"

const indicator = createSlidingIndicator({
    getTrack: () => trackEl,
    getIndicator: () => indicatorEl,
    getActive: () => activeTabEl,
    enabled: () => !prefersReducedMotion(),
})

// After the active item changes (and layout has updated):
indicator.measure()
// ResizeObserver on the track also remeasures
// indicator.destroy() on teardown
```

## List reorder

Index-based FLIP for fixed-height lists. Geometry is `delta = -orderDiff * itemHeight` — no `getBoundingClientRect`. Omitting `isReduced` is true when `defaultLevel()` is not `"high"`, which drops the order baseline. `"med"` and `"low"` both skip the FLIP. Pass `isReduced` to replace that.

```ts
import { createListReorder } from "@yorozu/animations"

const reorder = createListReorder<Item>({
    getItemHeight: () => 48,
    getKey: (item) => item.id,
    isEnabled: () => true,
    isSuppressed: () => isDragging,
    // Optional: FLIP a key from a host-supplied overlay translateY (skips classify).
    getFromTranslateY: (key) => overlayByKey.get(key),
})

// Per mounted row:
const handle = reorder.register(rowEl, item.id)
// After the order changes:
reorder.sync(items)
// One-shot map wins for that sync over getFromTranslateY for keys it has:
reorder.sync(items, { fromTranslateY: new Map([[droppedKey, px]]) })
// handle.destroy() when the row leaves the window
```

Host computes `px`; the package does not measure layout. `px` is CSS `translateY` — positive is down from the post-layout slot. Override plays only when `|px| > LIST_REORDER_EPSILON_PX`. Use `isSuppressed` during an active drag so baseline advances without FLIP.

Classifier helpers `buildOrderDiff` and `classifyReorderAnim` are public if the host needs the same majority/minority rules outside the controller.

## Motion catalog

| Name              | API                                         | Notes                                                                                                          |
| ----------------- | ------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Shake             | `playShake`                                 | high: damped translate; med: opacity dip (or none); low: none                                                   |
| Scroll to anchor  | `playScrollToAnchor`                        | high: snap-then-tween to a loaded target; not loaded: `load()` then place; med/low: instant                    |
| Sticky pill       | `createStickyPill`                          | sticky date headers (`data-stuck`), or one float pill: label roll (high), fade (med), idle hide               |
| Intensity         | `createMotionPreference` / `AnimationLevel` | host store; null stored uses `defaultLevel`                                                                    |
| Stack slide       | `createViewSlide` `push`                    | Full-width 100% translate                                                                                      |
| Soft slide        | `createViewSlide` `crossfade`               | ±1.5rem + opacity                                                                                              |
| Cover slide       | `createViewSlide` `cover`                   | Default translate + opacity (no scale); `coverMotion: "scale"` when host snapshots leave                       |
| Peek slide        | `createViewSlide` `peek`                    | Incoming full-width; outgoing ~20% back + dim                                                                  |
| Lift              | `createViewSlide` `lift`                    | Vertical `translateY` ±100%                                                                                    |
| Zoom              | `createViewSlide` `zoom`                    | Scale 1.1 / 0.95 + short opacity                                                                               |
| Reveal            | `createViewSlide` `reveal`                  | `clip-path` inset wipe                                                                                         |
| Shared element    | `createSharedElement`                       | Thumb ↔ stage flight                                                                                           |
| Sliding indicator | `createSlidingIndicator`                    | Size snap, position tween                                                                                      |
| List reorder      | `createListReorder`                         | Index FLIP, fixed height                                                                                       |
| Layout grow       | `createLayoutGrow`                          | Chrome block-size FLIP invert; observer; onDelta                                                               |
| Anchored grow     | `createAnchoredGrow`                        | Border box after `run(mutate)`. Pins the scroller. 260ms `cubic-bezier(0.2, 0, 0, 1)`.                         |
| List shift        | `createListShift`                           | Variable-height translateY FLIP                                                                                |
| Dock              | `createDock`                                | Edge open/close + backdrop fade                                                                                |
| Fade              | `createFade`                                | Opacity show/hide. Optional physical px offset at high.                                                       |
| Loading reveal    | `createLoadingReveal`                       | Placeholder after a delay, held a minimum time, content crossfades over it. Opacity only.                     |
| Crossfade         | `createCrossfade`                           | Stacked children in one cell. Opacity crossfade, optional inline-size spring, `aria-hidden` on the rest.       |
| Property track    | `animateFrom` / `createPropertyTrack`       | Per-prop tween from computed; inline rest; retarget                                                            |
| Springs           | `springEasing` / `SPRING_*`                 | Damped spring sampled into CSS `linear()`; no JS per frame                                                     |
| Popover           | `createPopover`                             | Scale + fade from an origin                                                                                    |
| Digit flip        | `buildDigitSlots` / `playDigitFlip`         | Right-aligned slots + `rotateX`; budget resets per shared frame; skip when heavy lock held                     |
| Presence pop      | `shouldPresencePop` / `playPresencePop`     | On 0 → N. Scale and fade at high, opacity only at med, snap at low. `direction?: "in" \| "out"` (`in` default) |
| Send flight       | `playSendFlight`                            | Own send composes with `createListShift`; incoming is list shift only; dest `opacity: 0` until `playback.done` |
| Element flight    | `playElementFlight`                         | Glyph or cloned node. Arc at high, 150ms fade at med, settle at low. `done` resolves before the land pulse ends. |
| Surface morph     | `playSurfaceMorph`                          | High moves one ghost for 420ms. Med and low fade opacity for 150ms. Low does not snap.                        |
| Swipe reveal      | `createSwipeReveal`                         | Pointer rubber + release tween                                                                                 |
| Scroll tween      | `playScrollTween`                           | Animate `scrollLeft` / `scrollTop`                                                                             |
| Overscroll bounce | `createOverscrollBounce`                    | Edge rubber on a native overflow scroller (AppKit-stiff wheel, iOS curve on touch).                            |
| Ripple            | `playRipple`                                | Touch ink at pointer                                                                                           |
| Pinch zoom        | `createPinchZoom`                           | Clamp / origin zoom; pan when scale > 1                                                                        |
| Waveform          | `decodeWaveform` / `fitWaveform`            | Deprecated. Use `@yorozu/waveform` and `fitBars`. Removed in 1.3.                                              |
| Spoiler           | `createSpoiler`                             | Dot-field overlay; reveal fades it out                                                                         |

## Reduced motion

Respect user preference and host suppressors:

- **`setLevelSource`** — app-wide level for every omitted motion option. Return `"high"`, `"med"`, `"low"`, or `null`. `null` and `setLevelSource(null)` follow the OS query. The callback runs on each `defaultLevel()` call and does not need `window`. `() => motion.get()` and `() => motion.stored` can both be the source. `get()` returns the stored level when one is set, and the OS level when nothing is stored. If the source calls `defaultLevel` again, that inner call returns the OS level.
- **`prefersReducedMotion()`** — reads `(prefers-reduced-motion: reduce)`. Use it only to **seed** `defaultAnimationLevel` when no source level is set. Stored `low` / `med` / `high` owns playback after that.
- **`canAnimate(level)`** — false only for `low`.
- **`canAnimateFull(level)`** — true only for `high`. Layout grow, list shift, and send morph snap at `med` and `low`. Presence pop fades at `med` and snaps at `low`. Element flight arcs at `high`, fades 150ms at `med`, and settles at `low`.
- **`playSurfaceMorph`** — high moves one ghost for 420ms. Med and low fade opacity for 150ms. Low does not snap. An omitted `level` uses `defaultLevel()`. At `"high"`, a `fromContent` inside `from` is cloned into the ghost and fades there; one outside `from` fades in place. At `"med"` and `"low"` both fade in place. When `done` resolves the primitive has cancelled every animation and restored every style it set, so hide or remove `from` yourself. A second morph on the same `from` or `to` cancels the first.
- **`createCrossfade`** — omitted `level` is `defaultLevel()`, read on each `show`. `"med"` crossfades opacity over `reducedMs` (120) with `linear`, snaps the width, and ignores `widthDelayMs`. `"low"` swaps immediately and ignores `widthDelayMs`. `"high"` runs the fade and the inline-size spring after `widthDelayMs` (default 0).
- **View slide `mode: "none"`** — skips animation; active key still updates and mount policy still applies.
- **List reorder `isReduced`** — clears the order baseline (no FLIP). Omitted, this is true when `defaultLevel()` is not `"high"`.
- **Layout grow and list shift `isEnabled`** — omitted, true only while `defaultLevel()` is `"high"`. `"med"` and `"low"` snap or rebase.
- **Offset drag** — omitted `prefersReducedMotion` settles in 0ms when `defaultLevel()` is not `"high"`. A passed callback replaces that.
- **Overscroll bounce** — omitted `getDurationMs` is 0 unless `defaultLevel()` is `"high"` (`OVERSCROLL_SPRING_MAX_MS`, 500). A passed callback replaces that. A cap of 0 paints rest immediately.
- **List reorder `isSuppressed`** — updates the baseline without animating (useful during drag).
- **Sliding indicator `enabled`** — when false, snaps transform without WAAPI.

Wire `getMode`, `isReduced`, and `enabled` from the stored intensity so every primitive stays consistent.

## Performance notes

- **Compositor-only:** prefer `transform` / `opacity`; avoid animating layout properties.
- **Index FLIP:** list reorder uses order indices × fixed height, not layout measurement, so it stays safe for virtualized windows.
- **Cancel before retarget:** controllers cancel in-flight WAAPI before starting a new run; call `cancel` / `destroy` when unmounting hosts to avoid leaked animations and clones.
- **`dualRaf`:** exported for hosts that need two animation frames before measuring or starting motion after a paint.
- **Shared frame pump:** `onAnimationFrame` is one rAF for JS ticks; `dualRaf` still waits two frames; hosts no-op non-motion subscribers while a blocking lock is held.
- **Measure / mutate:** `queueMeasure` then `queueMutate` on one frame; `dualRaf` still means wait two frames; `queueMeasureAfterMutate` is the rare second read.
- **First layout is a baseline:** first indicator measure and first reorder `sync` establish state without animating.
- **Heavy-motion lock:** the host holds one `createHeavyAnimationLock` instance and `acquire`s around slides / docks / list-reorder / layout-size work. Layout-grow acquires `any` via layout-size. Level `any` pauses observers/decode; `blocking` also defers store fan-out. This is not list-reorder `isSuppressed`, and it does not read an OS reduced-motion media query.
- **Layout size writer:** scheduled `readPx` / `writePx` under the heavy lock; not a height WAAPI helper; prefer compositor substitutes (`scaleY` / clip) for chrome; do not height-tween a scrolling column.
- **Digit-flip budget:** `scheduleDigitFlip` caps at 10 per shared animation frame (`onAnimationFrame`); skips (no budget consumed) while an optional heavy lock is held.
