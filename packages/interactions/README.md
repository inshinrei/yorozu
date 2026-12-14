# @yorozu/interactions

Framework-agnostic edge auto-scroll. You pass a viewport and a pointer. The loop writes `scrollTop` and `scrollLeft`.

## Install

```bash
pnpm add @yorozu/interactions
```

```ts
import { createEdgeAutoScroll } from "@yorozu/interactions"

let viewport = document.createElement("div")
let scroll = createEdgeAutoScroll()

viewport.addEventListener("pointerdown", (event) => {
    scroll.start(viewport)
    scroll.update({ x: event.clientX, y: event.clientY })
})

viewport.addEventListener("pointermove", (event) => {
    scroll.update({ x: event.clientX, y: event.clientY })
})

function end(): void {
    scroll.stop()
}

viewport.addEventListener("pointerup", end)
viewport.addEventListener("pointercancel", end)
viewport.addEventListener("lostpointercapture", end)
window.addEventListener("blur", end)
```

## Auto-scroll

`createEdgeAutoScroll` runs on `requestAnimationFrame`. Each frame adds `maxSpeed` pixels per second times that frame's duration. The same pointer held for one second moves the same distance at 60fps and at 120fps. That product is the full step. Inside `zone`, `"linear"` scales it by closeness to the edge. `"quadratic"` scales it by closeness squared.

Defaults are axis `"y"`, zone 56, maxSpeed 840, ramp `"quadratic"`, overshoot `"clamp"`, freezeMax true, reducedFactor 1, and maxDtMs 50.

`axis` `"y"` writes `scrollTop`. `"x"` writes `scrollLeft`. `"both"` writes both. `maxDtMs` caps the gap between two frames. The first frame is one 60fps frame.

Set `overshoot` to `"clamp"` and the pointer past a visible edge scrolls at full speed. Set it to `"stop"` and a pointer outside the range does not scroll.

`freezeMax` true keeps the scroll max captured in `start`. `freezeMax` false reads `scrollHeight - clientHeight` and `scrollWidth - clientWidth` on every frame.

`insets()` shrinks the viewport rect. An omitted edge is 0. When `isActive` returns false, that frame writes nothing and the loop stays scheduled. The next frame that writes uses one 60fps step. `onScroll` receives the pixels written on that frame and the viewport.

Pass `level`. `"low"` or `"med"` multiplies the step by `reducedFactor` (default 1). `"high"`, and an omitted `level`, leave the step alone.

`edgeDelta1d` is the quadratic curve on one axis. It takes the pointer, a `{ start, end }` range, the zone, a magnitude, and `"clamp"` or `"stop"`. Sortable calls it with overshoot `"stop"`.

At a boundary the loop keeps polling while the pointer stays in a start zone, and in an end zone when `freezeMax` is false, so history that loads mid-gesture scrolls without a pointer move. It never pulls `scrollTop` back to a frozen max that the host moved past. When the loop restarts after idling, the first frame counts as one 60fps frame. `active` is true while a frame is scheduled, including while the loop polls at a boundary. `delta` is the scroll applied since `start`.

The loop adds no listeners. Call `stop()` on `pointerup`, `pointercancel`, `lostpointercapture` and window `blur`. `destroy()` ends the loop. A later `start` does nothing.
