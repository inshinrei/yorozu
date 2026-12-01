# @yorozu/ui

Framework-agnostic interactive UI components. v1: avatar cropper.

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

const AVATAR_CROP_ZOOM_STEP_MS: number = 160

type AvatarCropChangeReason = "load" | "drag" | "pinch" | "wheel" | "slider" | "key" | "settle" | "api"

type AvatarCropper = {
    readonly state: CropState
    load(): boolean
    relayout(): void
    zoomBy(factor: number): Playback
    reset(): Playback
    rect(): CropRect
    toBlob(opts?: AvatarCropToBlobOpts): Promise<Blob | null>
    destroy(): void
}

type AvatarCropToBlobOpts = {
    size?: number
    type?: string
    quality?: number
    background?: string
    upscale?: boolean
}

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
```

## Defaults

- `inset`: 8
- `maxZoom`: `AVATAR_CROP_MAX_ZOOM`
- `level`: `defaultLevel` from `@yorozu/animations`
- `toBlob`: `size` 512, `type` `"image/jpeg"`, `quality` 0.9, `upscale` false. JPEG fills `#ffffff` unless `background` is set.

## Rules

- No outlines or borders in default.css except under `forced-colors: active`. Focus is a fill.
- `level` `"high"` rubber-bands and springs. `"med"` clamps hard and uses 150 ms linear. `"low"` is instant. Keep the three paths covered in `session.unit.ts`.
- Geometry stays pure (`geometry.ts`, no DOM). The session owns DOM and listeners.
- E2E project: `ui` (`e2e/tests/ui.spec.ts`).
