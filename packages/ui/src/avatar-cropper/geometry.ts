import { rubberBandOverscroll } from "@yorozu/animations"

/** Max zoom relative to the cover scale (the scale at which the image exactly covers the crop window). */
export const AVATAR_CROP_MAX_ZOOM: number = 4
export const AVATAR_CROP_ZOOM_STEP: number = 1.25
export const AVATAR_CROP_RUBBER_MAX_PX: number = 40
export const AVATAR_CROP_SPRING_BACK_MS: number = 300
export const AVATAR_CROP_SLIDER_REVEAL_MS: number = 160
export const AVATAR_CROP_ZOOM_STEP_MS: number = 160
/** Double click or double tap zooms to this factor over the cover scale at the pointer; the next one resets to fit. */
export const AVATAR_CROP_DOUBLE_CLICK_ZOOM: number = 2
/** Two taps closer than this (ms) and `AVATAR_CROP_DOUBLE_TAP_SLOP_PX` apart are a double tap. */
export const AVATAR_CROP_DOUBLE_TAP_MS: number = 350
export const AVATAR_CROP_DOUBLE_TAP_SLOP_PX: number = 24
/** A press that moves less than this (px) and ends within `AVATAR_CROP_DOUBLE_TAP_MS` is a tap. */
export const AVATAR_CROP_TAP_SLOP_PX: number = 4

/** Natural image size and the crop window diameter, all in CSS px of the stage. */
export type CropFrame = {
    imageWidth: number
    imageHeight: number
    diameter: number
    maxZoom?: number
}

/** Image scale and its centre offset from the crop centre (px). */
export type CropState = { scale: number; x: number; y: number }

export type CropPoint = { x: number; y: number }

/** Square crop in natural image pixels. */
export type CropRect = { x: number; y: number; size: number }

export function minCropScale(frame: CropFrame): number {
    return Math.max(frame.diameter / frame.imageWidth, frame.diameter / frame.imageHeight)
}

function maxCropScale(frame: CropFrame): number {
    return minCropScale(frame) * (frame.maxZoom ?? AVATAR_CROP_MAX_ZOOM)
}

export function cropBounds(frame: CropFrame, scale: number): CropPoint {
    return {
        x: Math.max(0, (frame.imageWidth * scale - frame.diameter) / 2),
        y: Math.max(0, (frame.imageHeight * scale - frame.diameter) / 2),
    }
}

function clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, value))
}

/** The closest state where the image covers the crop window and the zoom is in range. */
export function legalizeCrop(frame: CropFrame, state: CropState): CropState {
    let scale = clamp(state.scale, minCropScale(frame), maxCropScale(frame))
    let bounds = cropBounds(frame, scale)
    return { scale, x: clamp(state.x, -bounds.x, bounds.x), y: clamp(state.y, -bounds.y, bounds.y) }
}

function band(over: number, dim: number, maxPx: number): number {
    return Math.min(maxPx, rubberBandOverscroll(over, dim))
}

/**
 * What to paint while input is live. With `rubber`, values past the bounds are mapped through
 * `rubberBandOverscroll` and capped at `maxPx`; without it (reduced motion) they clamp hard.
 */
export function softCrop(frame: CropFrame, raw: CropState, opts: { rubber: boolean; maxPx?: number }): CropState {
    if (!opts.rubber) return legalizeCrop(frame, raw)
    let maxPx = opts.maxPx ?? AVATAR_CROP_RUBBER_MAX_PX
    let d = frame.diameter
    let min = minCropScale(frame)
    let max = maxCropScale(frame)
    let scale = raw.scale
    if (scale < min) scale = min - band((min - scale) * d, d, maxPx) / d
    else if (scale > max) scale = max + band((scale - max) * d, d, maxPx) / d
    let bounds = cropBounds(frame, scale)
    let axis = (value: number, bound: number): number => {
        if (Math.abs(value) <= bound) return value
        return Math.sign(value) * (bound + band(Math.abs(value) - bound, d, maxPx))
    }
    return { scale, x: axis(raw.x, bounds.x), y: axis(raw.y, bounds.y) }
}

/** Zoom to `scale` keeping `point` (relative to the crop centre) fixed on screen. */
export function zoomCropAt(state: CropState, scale: number, point: CropPoint = { x: 0, y: 0 }): CropState {
    let k = scale / state.scale
    return { scale, x: point.x - (point.x - state.x) * k, y: point.y - (point.y - state.y) * k }
}

/** Square crop in natural pixels for a legal state. */
export function cropRect(frame: CropFrame, state: CropState): CropRect {
    let legal = legalizeCrop(frame, state)
    let size = frame.diameter / legal.scale
    let cx = frame.imageWidth / 2 - legal.x / legal.scale
    let cy = frame.imageHeight / 2 - legal.y / legal.scale
    return { x: Math.round(cx - size / 2), y: Math.round(cy - size / 2), size: Math.round(size) }
}

/** Log mapping so each slider step feels equal: v in [0, 1]. */
export function sliderToScale(frame: CropFrame, v: number): number {
    return minCropScale(frame) * Math.pow(frame.maxZoom ?? AVATAR_CROP_MAX_ZOOM, clamp(v, 0, 1))
}

export function scaleToSlider(frame: CropFrame, scale: number): number {
    let min = minCropScale(frame)
    return clamp(Math.log(scale / min) / Math.log(frame.maxZoom ?? AVATAR_CROP_MAX_ZOOM), 0, 1)
}

const SPRING_A: number = 9.23
const SPRING_END: number = 1 - (1 + SPRING_A) * Math.exp(-SPRING_A)

/** Critically damped spring progress for t in [0, 1] (no overshoot), normalised to end at 1. */
export function springBackProgress(t: number): number {
    let u = clamp(t, 0, 1)
    return (1 - (1 + SPRING_A * u) * Math.exp(-SPRING_A * u)) / SPRING_END
}
