# @yorozu/ui

Framework-agnostic interactive UI components.

v1 ships three components. The avatar cropper and scroll area attach to host-owned markup. The date picker ships its own markup under a host node.

Import `@yorozu/ui/tokens.css` for the variables. Import `@yorozu/ui/default.css` when you want the layout rules (it imports `./tokens.css`).

## Avatar cropper

A square stage with a round (or squircle) crop window. Drag to move the image, pinch, wheel or use the slider to zoom. The image always covers the window once you let go.

```html
<div data-yorozu-avatar-crop tabindex="0" role="application" aria-roledescription="avatar crop" aria-label="Crop photo">
    <img data-yorozu-avatar-crop-image alt="" />
    <div data-yorozu-avatar-crop-window></div>
    <div data-yorozu-avatar-crop-slider><input type="range" min="0" max="1000" aria-label="Zoom" /></div>
</div>
```

```ts
import "@yorozu/ui/default.css"
import { createAvatarCropper } from "@yorozu/ui"

let cropper = createAvatarCropper({
    stage,
    image,
    slider,
    inset: 18,
    announce: (percent) => (live.textContent = `Zoom ${percent} %`),
    valueText: (percent) => `Zoom ${percent} %`,
})
image.onload = () => cropper.load()
image.src = URL.createObjectURL(file)

// on Save
let blob = await cropper.toBlob({ size: 512 })
```

Call `load()` after every image decode. It resets to cover-fit, centred. Call `relayout()` when the stage size changes; it keeps the relative zoom. Call `setState(crop)` to restore a saved crop. It stops the gesture and any zoom animation, clamps with `legalizeCrop`, and reports `onChange` reason `"api"`. `destroy()` removes every listener.

### Input

- Drag with one pointer. Pointer capture keeps the drag alive outside the stage.
- Pinch with two pointers. The zoom anchors at the midpoint.
- Wheel zooms at the pointer. Ctrl+wheel (trackpad pinch in Chromium and Firefox) zooms faster.
- Arrow keys move the crop window by 8 px, or 32 px with Shift, only when the stage itself is focused. A focused slider keeps those keys. `+` / `-` zoom by `AVATAR_CROP_ZOOM_STEP` (1.25×). Steps chain: pressing `+` twice while the first step animates lands on 1.25². `0` resets. The same focus rule applies to `+`, `-`, and `0`.
- The slider is log-mapped, so each step looks the same size at any zoom.

### Motion

The session reads an `AnimationLevel` from `level` (default: `defaultLevel` from `@yorozu/animations`).

| Level  | Past the edge while dragging                          | Release, zoom step, reset        |
| ------ | ----------------------------------------------------- | -------------------------------- |
| `high` | Rubber band (`rubberBandOverscroll`), capped at 40 px | Critically damped spring, 300 ms |
| `med`  | Hard clamp                                            | 150 ms linear                    |
| `low`  | Hard clamp                                            | Instant                          |

The slider reveal is CSS and ignores `level`. It fades in over `--yorozu-avatar-crop-slider-reveal-ms` (160 ms) on hover, focus, or drag. Under `prefers-reduced-motion: reduce`, default.css keeps the slider shown with no transition. The spring does not overshoot. A bounce on a crop window reads as the image slipping.

### Focus

No outline. Keyboard focus tints the dim area (`--yorozu-avatar-crop-focus-tint`). The zoom slider bar uses the same fill. The thumb stays `--yorozu-avatar-crop-slider-fill`. Under `forced-colors: active` the window, the stage, and the slider get system outlines.

### Tokens

```css
[data-yorozu-avatar-crop] {
    --yorozu-avatar-crop-size: 184px;
    --yorozu-avatar-crop-radius: 16px;
    --yorozu-avatar-crop-window-radius: 50%; /* 32% for a group squircle */
    --yorozu-avatar-crop-stage-bg: #0d0d0d;
    --yorozu-avatar-crop-dim: rgba(0, 0, 0, 0.55); /* .62 in dark */
    --yorozu-avatar-crop-slider-height: 28px;
    --yorozu-avatar-crop-slider-bg: #1414148c;
    --yorozu-avatar-crop-slider-fill: #ffffff;
    --yorozu-avatar-crop-slider-track: #ffffff47;
    --yorozu-avatar-crop-slider-reveal-ms: 160ms;
    --yorozu-avatar-crop-focus-tint: #ffffff38;
}
```

The session writes `--yorozu-avatar-crop-diameter` on the stage and `--yorozu-avatar-crop-slider-v` on the range input (0%–100% of the log zoom). Pass `valueText` to set `aria-valuetext` from the zoom percent.

`load()` returns `false` when the image has no `naturalWidth` (broken decode, or an SVG with no intrinsic size).

### Double click, Safari pinch, zoom anchor

- A double click or double tap zooms to 2x the cover scale at the pointer, and resets to fit when already zoomed (`doubleClick: false` turns it off, `doubleClickZoom` sets the factor; `onChange` reason `"double"`). A tap is a press that moves under 4 px; two taps within 350 ms and 24 px make a double.
- Safari's `gesture*` events (trackpad and iOS pinch) zoom around the gesture point. Chrome and Firefox pinch through the pointer path and the ctrl-wheel, so nothing is applied twice.
- `zoomBy(factor, anchor?)` keeps `anchor` fixed on screen. Pass `{ x, y }` in px from the crop centre or `{ clientX, clientY }`. Without it the crop centre stays fixed.

Reduced motion: at `"med"` the zoom runs 150 ms linear, at `"low"` it is instant. The double-click and gesture paths follow the same `level`.

### Export

`drawTo(canvas, opts)` paints the crop into a canvas you own, synchronously, and returns `false` when it cannot. Use it for live previews or several sizes. `rect()` returns the square crop in natural image pixels. `toBlob()` draws it to a canvas (default 512 px JPEG, quality 0.9). JPEG gets a white fill so transparent corners stay light. Pass `background` to override. The canvas is not larger than the crop unless `upscale: true`. A cross-origin image without CORS taints the canvas and `toBlob()` resolves `null`; use `rect()` and crop on the server, or load the file through `URL.createObjectURL`.

## Date picker

`createDatePicker(host, config)` appends `[data-yorozu-date-picker]` under `host`. You do not supply the grid markup.

```ts
import "@yorozu/ui/default.css"
import { createDatePicker } from "@yorozu/ui"

let picker = createDatePicker(host, {
    value: new Date(2026, 10, 30, 9, 0),
    min: new Date(),
    weekStartsOn: 1,
    locale: "en-GB",
    time: { step: 15, quick: ["09:00", "13:00", "18:00"], initial: "09:00" },
    theme: "auto",
    size: "compact",
})
picker.value()
picker.error()
picker.setValue(d)
picker.setBounds(min, max)
picker.showMonth(year, month)
picker.view()
picker.setView("months")
picker.focus()
picker.destroy()
```

`theme` is `"auto"`, `"light"`, or `"dark"`. `"auto"` follows `prefers-color-scheme` and a `[data-theme]` ancestor. `size` is `"compact"` (40px cells) or `"touch"` (44px cells). Override copy through `labels`. `defaultDatePickerLabels(locale)` supplies Intl month, weekday, and day names.

`views` picks the zoom levels, `["days", "months", "years"]` by default. `"years"` needs `"months"`. `["days"]` keeps a static title. `["days", "months"]` has a month grid and no year grid. `initialView` is `"days"` by default. `onViewChange(view)` fires on every user or `setView()` change. `showMonth()` and `setValue()` return to the day view.

`onChange(value, reason)` fires for `"day"`, `"time"`, `"quick"`, and `"set"`. `onCommit(value)` runs for a valid value: Enter or Space on the day grid when `time` is off, and Enter on a time spinbutton when `time` is on. A day click does not commit.

`createCalendar` is headless. It returns `weeks()`, `weekdays()`, `key()`, and `clear()`. The date picker keeps that session on `picker.calendar`.

### Month and year views

The title is a button with `aria-expanded`. It zooms out: days, then months (the year in the title, a 4 by 3 grid), then years (12 per page, `2022 – 2033`). Choosing a year returns to its month grid. Choosing a month returns to the days of that month. The previous and next buttons step by the current unit: a month, a year, or 12 years. Months and years outside `min` and `max` are disabled.

Both grids use the same frame as the day grid and do not change its size. Today gets bold text and a dot. The selected month or year gets the accent tint. Focus is a fill.

Month grid keys: Left and Right move one month and wrap into the next or previous year. Up and Down move three months. Home and End go to the row start and end. Home and End with Ctrl or Meta go to January and December. PageUp and PageDown move one year. Enter or Space shows that month.

Year grid keys: Left and Right move one year. Up and Down move three. Home and End go to the row start and end. Home and End with Ctrl or Meta go to the first and last year of the page. PageUp and PageDown move a page of 12 years. Enter or Space returns to the month grid. ArrowRight is +1 on both grids, matching the day grid, in every writing direction.

Escape steps up one view, to the years, then months, then days, and puts focus on the title button. It calls `stopPropagation()` only when it acted, so a host popover closes on the next Escape.

Under full motion the new view scales in from the cell you used (0.92, 220 ms) and the old view scales away over 60% of that time. Under reduced motion the views crossfade over `--yorozu-date-picker-view-reduced-ms` (150 ms, no transform). Set it to `0ms` for an instant swap.

### Keyboard

Left and Right move one day. Up and Down move one week. Home and End jump to the week start or end. PageUp and PageDown move one month. Shift+PageUp and Shift+PageDown move one year. Enter or Space selects the focused day and, when there is no time row, commits it.

On the time spinbuttons, Up and Down step hours by 1 and minutes by `step`. PageUp and PageDown step 6 hours or 15 minutes. Home, End, and two-digit typing work. Enter commits.

### Tokens

Custom properties `--yorozu-date-picker-*`: `bg`, `fg`, `fg-secondary`, `fg-weekday`, `fg-disabled`, `accent`, `accent-on`, `today-fg`, `selected-bg`, `selected-fg`, `hover-bg`, `pressed-bg`, `focus-bg`, `focus-fg`, `field-bg`, `chip-bg`, `danger`, `radius`, `padding`, `cell`, `cell-gap`, `cell-radius`, `month-ms`, `press-scale`, `font`, `view-gap`, `view-cell-radius`, `view-ms`, `view-reduced-ms`, `view-scale`. The views reuse the existing colour properties.

Set `--yorozu-date-picker-accent` on `[data-yorozu-date-picker]`. A parent rule does not apply. The token recolours selected, today, and focus through `color-mix`. Focus is a fill using `focus-bg` and `focus-fg`. Outlines appear only under `forced-colors: active`.

A page change on the day, month, or year grid slides 14 px and fades over `--yorozu-date-picker-month-ms` (220 ms, `DATE_PICKER_MONTH_MS`). Reduced motion is instant.

## Scroll area

`createScrollArea({ scroller })` paints a fixed overlay rail on `document.body`. You own the overflow element. The overlay is vertical and LTR only. `defaultScrollAreaMode()` reads `navigator.userAgentData.platform`, then `navigator.platform`, then `navigator.userAgent`, and returns `"native"` on Mac, iPhone, iPod, iPad, and iOS, else `"overlay"`. Pass `mode` to force either.

```html
<div id="list" style="height: 240px; overflow: auto">
    <div></div>
</div>
```

```ts
import "@yorozu/ui/default.css"
import { createScrollArea } from "@yorozu/ui"

let sa = createScrollArea({ scroller: list, mode: "overlay" })
sa.update()
sa.destroy()
```

Svelte and React wrap the same factory. Call it in `onMount` or `useEffect`, and call `destroy()` on unmount. If a connected scroller leaves the document, the session destroys itself. Recreate it after you re-insert the scroller.

Overlay mode hides the native scrollbar on `[data-yorozu-scroll-area][data-yorozu-scroll-mode="overlay"]` only. The rail takes no layout space. It shows on scroll and on pointer enter, then fades after `--yorozu-scroll-idle` (900 ms) unless the pointer is over the scroller, over the rail, or dragging. The whole shown rail is the hover and click target: hovering the empty track grows the thumb from 4 px to 8 px and shows the track fill; a track click pages toward the click. The rail paint is `pointer-events: none` except the thumb, so a tap on an overlay in that strip reaches the overlay with no prior move. Pointer geometry over the rail still heats the track and pages. While a menu, confirm, date picker, open popover, `role="menu"`, `role="dialog"`, or any overlay outside the scroller occupies that point, the rail sets `data-pass` and also yields the thumb. A control inside the scroller that matches `SCROLL_AREA_INTERACTIVE_SELECTOR` does the same, except over the thumb, on the scroller itself, or on a match as tall as the viewport. A disabled button, input, select, or textarea, or any match with `aria-disabled="true"`, is not in that selector, so the press pages. Thumb drag steps `scrollTop` from pointer movement; growing content mid-drag leaves `scrollTop` still. `reducedMotion` defaults to `matchMedia("(prefers-reduced-motion: reduce)").matches`. When it is true the click jumps instead of gliding. The fades and the thumb grow are CSS: they drop under that media query, and under `data-reduced` on the rail or an ancestor of the rail. A wrapper around the scroller is not an ancestor of the rail. Wheel over the rail scrolls the scroller once (the default scroll is cancelled). The rail sits on `document.body`, so a `data-theme` on a wrapper does not reach it: pass `theme: "light" | "dark"` or set `data-theme` on `<html>`. Appending or removing children of the scroller re-measures the thumb.

`insetTop` and `insetBottom` are numbers or getters, for a sticky header or composer that covers the scroller. Geometry is `scrollGeom`. Tokens live on `[data-yorozu-scroll-rail]` because the rail is not inside the scroller.

## Reduced motion in CSS

The reduced rules in `default.css` apply under `@media (prefers-reduced-motion: reduce)` and under `[data-reduced]`. Put `data-reduced` on the component or on any ancestor (`<html data-reduced>`) to follow an in-app Reduce motion toggle without reloading. Remove it to go back to the OS setting. Pair it with `setLevelSource(() => "med")` from `@yorozu/animations` for the scripted animations.
