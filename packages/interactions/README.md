# @yorozu/interactions

Framework-agnostic edge auto-scroll. You pass a viewport and a pointer. The loop writes `scrollTop` and `scrollLeft`.

## Auto-scroll

`createEdgeAutoScroll` runs on `requestAnimationFrame`. Each frame adds `maxSpeed` pixels per second times that frame's duration. The same pointer held for one second moves the same distance at 60fps and at 120fps.

Defaults are axis `"y"`, zone 56, maxSpeed 840, ramp `"quadratic"`, overshoot `"clamp"`, freezeMax true, reducedFactor 1, and maxDtMs 50.

Set `overshoot` to `"clamp"` and the pointer past a visible edge scrolls at full speed. Set it to `"stop"` and a pointer outside the range does not scroll.

`freezeMax` true keeps the scroll max captured in `start`. `freezeMax` false reads `scrollHeight - clientHeight` and `scrollWidth - clientWidth` on every frame.

`edgeDelta1d` is the curve on one axis. Sortable calls it with overshoot `"stop"`.

At a boundary the loop keeps polling while the pointer stays in a start zone, and in an end zone when `freezeMax` is false, so history that loads mid-gesture scrolls without a pointer move. It never pulls `scrollTop` back to a frozen max that the host moved past. When the loop restarts after idling, the first frame counts as one 60fps frame. `active` is true while a frame is scheduled, including while the loop polls at a boundary.

The loop adds no listeners. Call `stop()` on `pointerup`, `pointercancel`, `lostpointercapture` and window `blur`.
