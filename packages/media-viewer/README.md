# @yorozu/media-viewer

Framework-agnostic media gallery overlay: session, gestures, zoom, ghost flight, and chrome slots. You own chrome DOM; this package paints the stage and drives pointers. A click on the stage hides header, footer, overlay chrome, and the filmstrip over `--yorozu-media-chrome-hide-ms` (320ms). A second click shows them over `--yorozu-media-chrome-ms` (150ms).

## Install

```bash
pnpm add @yorozu/media-viewer
```

## Swipe

Unzoomed pointer drag and two-finger trackpad pan (`wheel`) live-follow while the gesture is in contact. On pointerup, or after 140ms with no wheel events (or the first inertial/momentum tick), the viewer commits: horizontal past 50px goes older/newer; swipe down past 50px closes; under 50px bounces; a later trackpad contact tick before that bounce rests continues from the painted offset. Swipe up does not move the strip. Trackpad leftover ticks after a committed older/newer/close are ignored until cooldown. `createMediaViewer({ swipeParallax: false })` turns off intra-image pan during album swipes. Default is on. Reduced motion settles a committed nav or bounce in 0ms.

## Zoom

Chrome reads `percentLabel()` / `scale()` and subscribes with `onZoomChange`. Do not run a perpetual overlay `requestAnimationFrame` to poll zoom. `formatZoomPercent` is the percent formatter.

```ts
return chromeApi.onZoomChange(() => {
    label.textContent = chromeApi.percentLabel()
})
```

Idle 100% view does not hold an animation-frame pump. Settle lerps through `@yorozu/animations` `onAnimationFrame` and unsubscribes at rest.

## Gif

`kind: "gif"` paints an `<img data-yorozu-media-stage>` (not `<video>`). It is not zoom-as-photo: pinch, wheel-zoom, and chrome `zoomIn` apply only to `"image"`. Swipe still navigates. Reduced motion uses `poster` when set, otherwise `src`. Motion on uses `src` (the browser loops the GIF). When `decode` is set, the active gif uses the same port path as an image (`role: "active"`). Neighbor peeks use `src` / decode like images.

## Decode

Omit `decode` to keep today's `<img src>` / poster path. Attach does not call the port.

When `decode` is set, neighbor peeks, the active image, and painted thumbs wait on a budgeted abortable port (`createMediaDecodePort`) and then `applyCanvasImageSource`. `applyCanvasImageSource` clones a returned `HTMLImageElement` when it is already in the document (`isConnected`); disconnected imgs still move into the pane. Hosts must not reuse one node for active + peek. Video active panes still use `<video src>`. The package does not decode the full album on open — only the active image, neighbor peeks, and painted thumbs. A failed `decode()` (rejected or `null`) clears the pane — no spinner and no broken image. Compat `<img src>` peeks, active images, and thumbs clear on `error` the same way.

Default budget: 1 active, 2 peeks (older and newer share), 4 thumbs. The host supplies `decode` (for example a `createBitmapWorkQueue` wrapper).

While a swipe is gesturing, settling, or dismissing, attach calls `pausePeeksAndThumbs` so new peek and thumb jobs do not start. Active-pane decode may continue. After settle, attach `resume()`s and requests the landed peek neighbors. Zoom drag is not a gesture.

Hosts that warm their own bitmaps should `pause()` that work while `viewer.isGesturing()` is true (chrome `api.isGesturing()` reads the same flag). `setGesturing` does not notify session `subscribe`.

## Visible

`onVisible` is a host port. The package does not warm bitmaps and does not call `decode` from it.

Attach emits `{ stage, peeks, thumbs }` after overlay paint: open, index change, neighbor change, virtualized strip window shift, and swipe settle. Close / overlay teardown emits `{ stage: "", peeks: [], thumbs: [] }`. Session `open` / `next` / `setNeighbors` / `setItems` do not fire it. Identical structs are coalesced. Hosts can abort warm on the empty set.

- `stage` — current item id, or `""` if none
- `peeks` — older then newer neighbor ids that exist
- `thumbs` — painted filmstrip ids (`list.viewportIds()` when virtualized, all item ids when the strip is on, else `[]`)

Map `stage` to `pri: "visible"` and peeks/thumbs to `"preload"`. Abort ids that left the set.

## Ghost

Ghost flight keeps one dest-sized clone (`cloneCount()` is 1 in flight, else 0). Attach passes the active pane's `[data-yorozu-media-stage]` image or canvas (or an img/canvas in that pane) as `bitmap` so the flight skips the origin URL. Neighbor peeks are not used. Do not `cloneNode` the live stage.

Pass `prefersReducedMotion` on `createMediaViewer`. Attach reads `viewer.reducedMotion()`. Reduced motion skips ghost even when `snapshot().ghost` is true, and sets `data-reduced` so chrome transitions are `none`.

## Filmstrip

`filmstrip: false` turns the package strip off. `true` or omit paints today's full in-flow strip. `{ virtualize: true }` windows thumbs with `@yorozu/virtual-list` using absolute `left` (not a `translateX` window).

Current and neighbors share `--yorozu-media-filmstrip-thumb-h`. Current width follows the item aspect at that height, capped by `--yorozu-media-filmstrip-current-w` (`10rem`) and floored at neighbor width. Extra `--yorozu-media-filmstrip-current-gap` (`8px`) sits beside current; neighbors use `2px`. Album swipe morphs the current thumb and the incoming neighbor with the pager; the strip follows that pair. Overflowing albums inset the strip so first/last rest on the clip center, and fade `2rem` at each clip edge (`--yorozu-media-filmstrip-clip-fade`). Fitting albums keep first/last thumb half-fade. `@media (max-width: 40rem)` makes the clip 100% wide and sets `--yorozu-media-pad-x: 0`; stage-gap is kept. Selection motion is 0.2s (nav) / 0.4s (tap) with hero ease.

Virtualize mixed default uses those pitches: the current cell from aspect at `thumb-h` (capped by `--yorozu-media-filmstrip-current-w`), neighbors `--yorozu-media-filmstrip-thumb-w`, plus the current/neighbor gaps (CSS `gap` does not apply to absolute thumbs). Pass a number for `itemSizePx` for a uniform pitch, or `{ neighbor, current }` for explicit pitches. `itemSizePx` stays an explicit-pitch override.

Host either virtualizes the package strip **or** keeps `filmstrip: false` and virtualizes its own strip — not both.

`filmstripThumbSrc` defaults to `poster ?? src`.

A keyboard-focused thumb shows focus as `--yorozu-media-thumb-focus` over the image. Default styles draw no focus outline. Set `--yorozu-media-thumb-focus-outline` to opt into a ring. The `:focus-visible` rule reads that token with no second fallback. The wash does not transition. Under `forced-colors: active` the thumb keeps a 2px `CanvasText` outline.

```css
[data-yorozu-media-viewer] {
    --yorozu-media-thumb-focus: rgba(0, 0, 0, 0.35);
    --yorozu-media-thumb-focus-outline: 2px solid CanvasText;
}
```

`--yorozu-media-thumb-focus` defaults to `rgba(255, 255, 255, 0.42)`. `--yorozu-media-thumb-focus-outline` defaults to `none`.

Each thumb `aria-label` uses `item.alt` when set. Otherwise it is `Photo 3 of 10`, `Video 3 of 10`, or `GIF 3 of 10`.

## Album layout

`calculateAlbumLayoutByRatios` and `albumRatiosFromSizes` are exported from the package. They pack item ratios into absolute cells. One item fills `maxWidth`. Two or more use the multi-row packer. You paint the cells. `albumRatiosFromSizes` turns a missing or non-positive size into ratio 1.

Pass `columns: true` to also try a column for 3 or 4 items whose first item is narrow (ratio under 0.8). The first item takes the left column at full height and the rest stack on the right. The column is kept only when it crops less than the rows (summed over cells, by at least 0.05). Off by default, so existing layouts do not change.

### Fitting media in a cell

`fitMediaInCell(cellWidth, cellHeight, mediaWidth, mediaHeight, { minVisible, maxUpscale })` says whether to crop. It returns `mode: "cover"` when a crop keeps at least `minVisible` of the media (default `DEFAULT_MEDIA_MIN_VISIBLE`, 0.9) without upscaling past `maxUpscale` (default none), and also for a non-positive size. Otherwise it returns `mode: "contain"` with the centred `inner` rect and `fill` (`"x"`, `"y"`, or `"both"`) for the empty edges, unless rounding already fills the cell, which stays `cover`. You paint those edges: a blurred copy of the media, a colour, or nothing.

`calculateSingleMediaBox({ width, height }, { maxWidth, maxHeight, minWidth, minHeight, captionWidth, maxUpscale, minVisible })` sizes one media in a message. Width follows the media, or a wider `captionWidth`, clamped to `minWidth`…`maxWidth`. Height is at least `minHeight`. When a caption widens the box, the box first grows taller toward `maxHeight` so less is cropped. `by` says what set the width (`"media"`, `"caption"` or `"min"`), and `fit` is `fitMediaInCell` for the box.

## Chrome

Pass `chromeAutoHideMs` on `createMediaViewer` to hide header, footer, overlay chrome, and the filmstrip after idle. `0` or omit leaves auto-hide off. `MEDIA_CHROME_IDLE_MS` is 2600. A stage click still toggles chrome.

Mouse or pen movement shows chrome and restarts the timer. Hovering a chrome slot or the filmstrip pins it. Keyboard input pins until the next pointer input. Touch movement does not re-show hidden chrome.

```ts
import { createMediaViewer, MEDIA_CHROME_IDLE_MS } from "@yorozu/media-viewer"

let viewer = createMediaViewer({ chromeAutoHideMs: MEDIA_CHROME_IDLE_MS })
```

In a chrome slot, `api.pinChrome(reason)` keeps chrome shown. `unpinChrome` restarts the timer. `setChromeHidden`, `chromeHidden`, and `onChromeChange` read and write visibility.

## Attach

`attachMediaViewer(viewer, root, opts)` paints the overlay. `nativeVideoControls: false` hides native `<video>` controls so you can render your own bar. Default is true. `onPaneState` reports `{ id, state }` for the active pane. `state` is `"loading"`, `"ready"`, or `"error"`. On error the pane keeps `[data-yorozu-media-error]` until `setItems` or a later `open` rebuilds it. `setCanNav`, `setFilmstrip`, and a swipe settle leave that pane in place.

## Reduced motion in CSS

Chrome, the backdrop, and the filmstrip clip use `transition: none` under `@media (prefers-reduced-motion: reduce)`, and when `data-reduced` is on `[data-yorozu-media-viewer]` itself. An ancestor `data-reduced` only stops the strip switch animation. Attach sets `data-reduced` on the viewer when `reducedMotion()` is true. Pair that callback with `setLevelSource(() => "med")` from `@yorozu/animations` for the scripted animations.
