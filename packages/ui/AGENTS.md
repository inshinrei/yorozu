# @yorozu/ui

Framework-agnostic interactive UI components. v1: avatar cropper, date picker, and scroll area.

CSS: `import "@yorozu/ui/default.css"` (it imports `./tokens.css`). `@yorozu/ui/tokens.css` is the variables only.

Import the root entry unless a section names another export path. Signatures are the published TypeScript surface. A `=` default on a parameter is the default. Defaults applied in the function body are under Defaults.

## Exports

## `.`

```text
const AVATAR_CROP_MAX_ZOOM: number = 4

const AVATAR_CROP_RUBBER_MAX_PX: number = 40

const AVATAR_CROP_SLIDER_REVEAL_MS: number = 160

const AVATAR_CROP_SPRING_BACK_MS: number = 300

const AVATAR_CROP_ZOOM_STEP: number = 1.25

const AVATAR_CROP_DOUBLE_CLICK_ZOOM: number = 2

const AVATAR_CROP_DOUBLE_TAP_MS: number = 350

const AVATAR_CROP_DOUBLE_TAP_SLOP_PX: number = 24

const AVATAR_CROP_TAP_SLOP_PX: number = 4

const AVATAR_CROP_ZOOM_STEP_MS: number = 160

type AvatarCropChangeReason = "load" | "drag" | "pinch" | "wheel" | "slider" | "key" | "settle" | "api" | "double"

type AvatarCropAnchor = CropPoint | { clientX: number; clientY: number }

type AvatarCropper = {
    readonly state: CropState
    load(): boolean
    relayout(): void
    zoomBy(factor: number, anchor?: AvatarCropAnchor): Playback
    reset(): Playback
    setState(next: CropState): CropState
    rect(): CropRect
    drawTo(canvas: HTMLCanvasElement, opts?: AvatarCropDrawOpts): boolean
    toBlob(opts?: AvatarCropToBlobOpts): Promise<Blob | null>
    destroy(): void
}

type AvatarCropDrawOpts = {
    size?: number
    type?: string
    background?: string
    upscale?: boolean
}

type AvatarCropToBlobOpts = AvatarCropDrawOpts & { quality?: number }

type AvatarCropperConfig = {
    stage: HTMLElement
    image: HTMLImageElement
    inset?: number
    slider?: HTMLInputElement
    maxZoom?: number
    level?: () => AnimationLevel
    onChange?: (state: CropState, reason: AvatarCropChangeReason) => void
    announce?: (percent: number) => void
    valueText?: (percent: number) => string
    doubleClick?: boolean
    doubleClickZoom?: number
}

type CropFrame = { imageWidth: number; imageHeight: number; diameter: number; maxZoom?: number }

type CropPoint = { x: number; y: number }

type CropRect = { x: number; y: number; size: number }

type CropState = { scale: number; x: number; y: number }

function createAvatarCropper(config: AvatarCropperConfig): AvatarCropper

function cropBounds(frame: CropFrame, scale: number): CropPoint

function cropRect(frame: CropFrame, state: CropState): CropRect

function legalizeCrop(frame: CropFrame, state: CropState): CropState

function minCropScale(frame: CropFrame): number

function scaleToSlider(frame: CropFrame, scale: number): number

function sliderToScale(frame: CropFrame, v: number): number

function softCrop(frame: CropFrame, raw: CropState, opts: { rubber: boolean; maxPx?: number }): CropState

function springBackProgress(t: number): number

function zoomCropAt(state: CropState, scale: number, point: CropPoint = { x: 0, y: 0 }): CropState

function addDays(d: Date, n: number): Date

function addMonths(d: Date, n: number): Date

type Calendar = {
    state(): CalendarState
    weeks(): CalendarDay[][]
    weekdays(): number[]
    isDisabled(date: Date): boolean
    select(date: Date): boolean
    clear(): void
    focus(date: Date): void
    key(key: CalendarKey): boolean
    showMonth(year: number, month: number): void
    nextMonth(): void
    prevMonth(): void
    setBounds(min: Date | null, max: Date | null): void
    destroy(): void
}

type CalendarConfig = {
    value?: Date | null
    min?: Date | null
    max?: Date | null
    weekStartsOn?: CalendarWeekStart
    now?: () => Date
    onChange?: (state: CalendarState) => void
}

type CalendarDay = {
    date: Date
    key: string
    day: number
    inMonth: boolean
    today: boolean
    selected: boolean
    focused: boolean
    disabled: boolean
}

type CalendarKey =
    | "ArrowLeft"
    | "ArrowRight"
    | "ArrowUp"
    | "ArrowDown"
    | "Home"
    | "End"
    | "PageUp"
    | "PageDown"
    | "Shift+PageUp"
    | "Shift+PageDown"
    | "Enter"
    | " "

type CalendarState = {
    year: number
    month: number
    focused: Date
    selected: Date | null
}

type CalendarWeekStart = 0 | 1 | 2 | 3 | 4 | 5 | 6

function createCalendar(config?: CalendarConfig): Calendar

function createDatePicker(host: HTMLElement, config?: DatePickerConfig): DatePicker

const DATE_PICKER_MONTH_MS: number = 220

const DATE_PICKER_VIEW_MS: number = 220

const DATE_PICKER_VIEW_REDUCED_MS: number = 150

const DATE_PICKER_VIEW_SCALE: number = 0.92

type DatePicker = {
    root: HTMLElement
    calendar: Calendar
    value(): Date | null
    error(): string | null
    setValue(value: Date | null): void
    setBounds(min: Date | null, max: Date | null): void
    showMonth(year: number, month: number): void
    view(): DatePickerView
    setView(view: DatePickerView): void
    focus(): void
    destroy(): void
}

type DatePickerChangeReason = "day" | "time" | "quick" | "set"

type DatePickerConfig = {
    value?: Date | null
    min?: Date | null
    max?: Date | null
    weekStartsOn?: CalendarWeekStart
    now?: () => Date
    locale?: string
    time?: boolean | DatePickerTimeOpts
    labels?: Partial<DatePickerLabels>
    theme?: "auto" | "light" | "dark"
    size?: "compact" | "touch"
    reducedMotion?: () => boolean
    ariaLabel?: string
    views?: readonly DatePickerView[]
    initialView?: DatePickerView
    onViewChange?: (view: DatePickerView) => void
    onChange?: (value: Date | null, reason: DatePickerChangeReason) => void
    onCommit?: (value: Date) => void
}

type DatePickerLabels = {
    prevMonth: string
    nextMonth: string
    time: string
    hours: string
    minutes: string
    quickTimes: string
    month: (year: number, month: number) => string
    weekday: (day: number) => { short: string; long: string }
    day: (date: Date, flags: { today: boolean }) => string
    summary: (value: Date | null, withTime: boolean) => string
    beforeMin: (min: Date, withTime: boolean) => string
    afterMax: (max: Date, withTime: boolean) => string
    prevYear: string
    nextYear: string
    prevYears: string
    nextYears: string
    year: (year: number) => string
    yearRange: (from: number, to: number) => string
    monthName: (month: number) => { short: string; long: string }
    chooseMonth: (year: number, month: number) => string
    chooseYear: (year: number) => string
    backToMonths: (from: number, to: number) => string
    backToDays: (year: number) => string
    monthsOf: (year: number) => string
    yearsFrom: (from: number, to: number) => string
    monthCell: (year: number, month: number, flags: { today: boolean }) => string
    yearCell: (year: number, flags: { today: boolean }) => string
}

type DatePickerTimeOpts = {
    step?: number
    quick?: readonly string[]
    initial?: string
}

function dayKey(d: Date): string

type DatePickerView = "days" | "months" | "years"

function defaultDatePickerLabels(locale?: string): DatePickerLabels

function sameDay(a: Date | null, b: Date | null): boolean

function startOfDay(d: Date): Date

function stepMinutes(hours: number, minutes: number, step: number): { hours: number; minutes: number }

function withTime(day: Date, hours: number, minutes: number): Date

function createScrollArea(config: ScrollAreaConfig): ScrollArea

function defaultScrollAreaMode(platform?: string): ScrollAreaMode

const SCROLL_AREA_IDLE_MS: number = 900

const SCROLL_AREA_INSET_PX: number = 2

const SCROLL_AREA_MIN_LEN_PX: number = 40

const SCROLL_AREA_RAIL_PX: number = 12

const SCROLL_AREA_THUMB_MIN_PX: number = 32

const SCROLL_AREA_INTERACTIVE_SELECTOR: string = "button:not(:disabled):not([aria-disabled='true']), a[href]:not([aria-disabled='true']), input:not(:disabled):not([aria-disabled='true']), select:not(:disabled):not([aria-disabled='true']), textarea:not(:disabled):not([aria-disabled='true']), label:not([aria-disabled='true']), summary:not([aria-disabled='true']), [role=button]:not([aria-disabled='true']), [role=link]:not([aria-disabled='true']), [role=option]:not([aria-disabled='true']), [role=menuitem]:not([aria-disabled='true']), [role=tab]:not([aria-disabled='true']), [tabindex]:not([tabindex='-1']):not([aria-disabled='true']), [contenteditable='true']:not([aria-disabled='true'])"

type ScrollArea = {
    readonly rail: HTMLElement
    mode(): ScrollAreaMode
    setMode(mode: ScrollAreaMode): void
    update(): void
    show(): void
    destroy(): void
}

type ScrollAreaConfig = {
    scroller: HTMLElement
    mode?: ScrollAreaMode
    insetTop?: number | (() => number)
    insetBottom?: number | (() => number)
    reducedMotion?: () => boolean
    theme?: "auto" | "light" | "dark"
}

type ScrollAreaMode = "native" | "overlay"

type ScrollGeom = {
    overflow: boolean
    top: number
    left: number
    len: number
    thumbLen: number
    thumbOffset: number
    max: number
}

type ScrollMetrics = {
    boxTop: number
    boxRight: number
    boxHeight: number
    boxWidth: number
    clientHeight: number
    scrollHeight: number
    scrollTop: number
    insetTop: number
    insetBottom: number
    pad: number
    rail: number
    thumbMin: number
}

function scrollGeom(m: ScrollMetrics): ScrollGeom
```

## Defaults

- `inset`: 8
- `maxZoom`: `AVATAR_CROP_MAX_ZOOM`
- `level`: `defaultLevel` from `@yorozu/animations`
- `doubleClick` true, `doubleClickZoom` `AVATAR_CROP_DOUBLE_CLICK_ZOOM` (2). Two taps within 350 ms and 24 px (each moving under 4 px) zoom to 2x the cover scale at the pointer; when already zoomed they reset to fit. Reason `"double"`, animated over `AVATAR_CROP_ZOOM_STEP_MS` (160) at `"high"`, 150 ms linear at `"med"`, instant at `"low"`.
- Safari `gesturestart` / `gesturechange` / `gestureend` pinch the crop around the gesture point (reason `"pinch"`, then `"settle"`). They are ignored while two pointers are down, so touch pinch is not applied twice.
- `zoomBy(factor, anchor?)`: no anchor keeps the crop centre fixed. `anchor` is `{ x, y }` in px from the crop centre or `{ clientX, clientY }`.
- `drawTo(canvas, opts)` is the synchronous half of `toBlob`: same `size`, `type`, `background`, `upscale` defaults; returns `false` without a 2d context or when `drawImage` throws.
- `toBlob`: `size` 512, `type` `"image/jpeg"`, `quality` 0.9, `upscale` false. JPEG fills `#ffffff` unless `background` is set.
- `createCalendar`: `weekStartsOn` 1. `now` is `() => new Date()`.
- `createDatePicker`: `theme` `"auto"`, `size` `"compact"`. `time` omitted is off. `time: true` or a `DatePickerTimeOpts` object uses `step` 5, `quick` `["09:00", "13:00", "18:00"]`, `initial` `"09:00"`. `reducedMotion` defaults to `matchMedia("(prefers-reduced-motion: reduce)").matches`. `views` omitted is `["days", "months", "years"]`; `initialView` omitted is `"days"`. `"years"` without `"months"` still enables months. `DATE_PICKER_MONTH_MS` 220, `DATE_PICKER_VIEW_MS` 220, `DATE_PICKER_VIEW_REDUCED_MS` 150, `DATE_PICKER_VIEW_SCALE` 0.92.
- `createDatePicker` motion follows `reducedMotion`, not `defaultLevel`. When it is true, a month or year page change is instant and a view change crossfades over `DATE_PICKER_VIEW_REDUCED_MS` (150, linear, no transform). When it is false, the incoming view scales from the origin cell (`DATE_PICKER_VIEW_SCALE` 0.92) over `DATE_PICKER_VIEW_MS` (220), the outgoing view uses 60% of that duration, and a page change on the day, month, or year grid slides 14 px over `DATE_PICKER_MONTH_MS` (220). A computed duration of 0 skips the view animation.
- `onCommit` runs only for a valid value. Enter or Space on the day grid commits when `time` is off. Enter on a time spinbutton commits when `time` is on. A day click does not commit.
- `createScrollArea`: `mode` is `defaultScrollAreaMode()` (`"native"` on Mac, iPhone, iPod, iPad, iOS, else `"overlay"`). Omitted `platform` concatenates `navigator.userAgentData.platform`, `navigator.platform`, and `navigator.userAgent`. `insetTop` and `insetBottom` are 0. Geometry fallbacks: `pad` `SCROLL_AREA_INSET_PX` (2), `rail` `SCROLL_AREA_RAIL_PX` (12), `thumbMin` `SCROLL_AREA_THUMB_MIN_PX` (32), min rail length `SCROLL_AREA_MIN_LEN_PX` (40). Idle hide `SCROLL_AREA_IDLE_MS` (900), or `--yorozu-scroll-idle` on the rail. Track click uses `behavior` `"smooth"` unless `reducedMotion()` is true (`"auto"`). Omitted `reducedMotion` reads `matchMedia("(prefers-reduced-motion: reduce)")`. `theme` `"auto"` sets no attribute; `"light"` or `"dark"` sets `data-theme` on the rail. The shown rail is the hover and click target. The rail paint is `pointer-events: none` except the thumb; pointer geometry over the rail heats the track and pages. `data-pass` is set on `pointerover` and `pointermove` and also yields the thumb while a `[data-yorozu-menu]`, `[data-yorozu-confirm]`, `[data-yorozu-date-picker]`, `[popover]:popover-open`, `[role=menu]`, `[role=dialog]`, or an overlay outside the scroller occupies that point. A control inside the scroller that matches the exported `SCROLL_AREA_INTERACTIVE_SELECTOR` also sets `data-pass`, except over the thumb. The scroller itself, and a match at least as tall as the scroller's client height, do not. Disabled `button`, `input`, `select`, and `textarea`, and any match with `aria-disabled="true"`, are outside the selector, so a press on them pages. Track click and wheel no-op when that point is occluded. Thumb drag steps `scrollTop` from pointer movement so growing content mid-drag leaves `scrollTop` still.

## Rules

- No outlines or borders in default.css except under `forced-colors: active`. Focus is a fill.
- `level` `"high"` rubber-bands and springs. `"med"` clamps hard and uses 150 ms linear. `"low"` is instant. Keep the three paths covered in `session.unit.ts`. The slider reveal is CSS and ignores `level`.
- Geometry stays pure (`geometry.ts`, no DOM). The session owns DOM and listeners.
- E2E project: `ui` covers cropper (`e2e/tests/ui.spec.ts`) and scroll-area (`e2e/tests/scroll-area.spec.ts`). Date picker project: `date-picker` (`e2e/tests/date-picker.spec.ts`). Run `--project=date-picker` as well when changing ui `src/`.
- `createDatePicker` appends markup under `host`. `createCalendar` has no DOM. Focus is a fill. Outlines only under `forced-colors: active`.
- Arrow, `+`, `-`, and `0` on the cropper run only when the stage itself is focused. `relayout()` keeps the relative zoom.
- Hosts own the overflow element. `createScrollArea` paints a `position: fixed` rail on `document.body`. Hide the native scrollbar only on `[data-yorozu-scroll-area][data-yorozu-scroll-mode="overlay"]`. Vertical and LTR only. Always create a new session. Do not scan the document or reuse instances. A scroller that was connected and then leaves the tree destroys the session. Recreate it after re-insert.

## Examples

### avatar cropper

```ts
import { createAvatarCropper } from "@yorozu/ui"

let stage = document.createElement("div")
let image = document.createElement("img")
let cropper = createAvatarCropper({ stage, image })
image.addEventListener("load", () => {
    cropper.load()
})
```

### date picker

```ts
import { createDatePicker } from "@yorozu/ui"

let host = document.createElement("div")
let picker = createDatePicker(host, { time: { step: 15 } })
picker.setView("months")
```

### calendar

```ts
import { createCalendar } from "@yorozu/ui"

let cal = createCalendar({ weekStartsOn: 1 })
cal.select(new Date(2026, 11, 6))
```
