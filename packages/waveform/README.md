# @yorozu/waveform

Framework-agnostic voice waveform. You own the element. The package paints bars into it.

Import `@yorozu/waveform/tokens.css`. Import `@yorozu/waveform/default.css` when you want the bar layout. Bar colours follow `prefers-color-scheme`. `[data-theme="dark"]` and `[data-theme="light"]` win over the OS.

## Install

```bash
pnpm add @yorozu/waveform
```

```ts
import { createWaveformBars } from "@yorozu/waveform"

let el = document.createElement("div")
let bars = createWaveformBars({
    el,
    bars: [0.2, 0.8, 0.4],
    durationMs: 14_000,
})
bars.setPosition(0.25)
```

## Colors

Dark `--yorozu-waveform-rest` is `#999999`. The outgoing focus fill mixes 18% of `--yorozu-waveform-out-played` over `--yorozu-waveform-accent`. With no accent set, it is `--yorozu-waveform-out-played` at 18% alpha over the bubble, which looks the same on an opaque bubble. Set `--yorozu-waveform-accent` to the outgoing bubble color when the bubble is translucent, so the fill stays opaque.

The outgoing focus fill is declared on `.yorozu-waveform[data-variant="out"]`, so a `--yorozu-waveform-focus-fill` set on `:root` does not reach outgoing bars. Theme it on that selector.

## Peaks and storage

`computePeaks` writes 0..1 units. Silence is 0. `encodeWaveform` quantizes those units to 5-bit samples. `decodeWaveform` returns integers 0..31. A round trip stays within 1/31.

`fitBars` resamples a stored source. Shrinking keeps the max in each span. Growing interpolates. Pass the stored source on every fit. Fitting a previous fit drops peaks when the width changes.

## Live bars

`createLiveBars` reads `source()` at `hz` (default 30), not at the display frame rate. Catch-up is at most 4 steps per frame. An omitted `meter` still uses attack and release. `snapshot()` is the bars on screen, oldest first.

## Playback bars

`createWaveformBars` is a slider. It writes `--yorozu-waveform-p` for the played clip. Arrow keys step by `seekStepMs` (default 5000). Home goes to the start and End goes to the end. A resize refits from the stored source.

The slider writes `aria-valuetext` as `0:05 of 0:14`. Pass `valueText(ms, durationMs)` to localize it. Ctrl, Alt and Meta arrows are left to the browser. In an RTL box ArrowLeft steps forward. The host sets `data-playing` on the element while audio plays, which turns the seek transition off. Calls after `destroy()` do nothing. `createLiveBars` paints with the played color; the bars are not interactive.

## Level

Pass `level` from the host store. `level` is a getter. Omitted `level` calls `defaultLevel()` from `@yorozu/animations` after that module loads, so a host `setLevelSource` applies. Until the import settles, the bars set `data-reduced`. They do not assume `"high"`. When the level is not `"high"`, the bars set `data-reduced` and the 120ms seek transition is off. Live bars still scroll.

`@yorozu/animations` still exports `decodeWaveform` and `fitWaveform` until 1.3. Those are deprecated. Use this package, and use `fitBars` instead of `fitWaveform`.
