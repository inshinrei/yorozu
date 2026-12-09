import { canAnimate, canAnimateFull, defaultLevel, tween, type AnimationLevel, type Playback } from "@yorozu/animations"
import {
    AVATAR_CROP_SPRING_BACK_MS,
    AVATAR_CROP_ZOOM_STEP,
    AVATAR_CROP_ZOOM_STEP_MS,
    cropRect,
    legalizeCrop,
    minCropScale,
    scaleToSlider,
    sliderToScale,
    softCrop,
    springBackProgress,
    zoomCropAt,
    type CropFrame,
    type CropRect,
    type CropState,
} from "./geometry"

export type AvatarCropChangeReason = "load" | "drag" | "pinch" | "wheel" | "slider" | "key" | "settle" | "api"

export type AvatarCropperConfig = {
    /** Focusable stage; the image is positioned at its centre. */
    stage: HTMLElement
    image: HTMLImageElement
    /** Crop window inset from the stage edge (px). */
    inset?: number
    /** Optional range input (min 0, max 1000) wired as the zoom slider. */
    slider?: HTMLInputElement
    maxZoom?: number
    level?: () => AnimationLevel
    onChange?: (state: CropState, reason: AvatarCropChangeReason) => void
    /** Zoom percent relative to cover-fit, e.g. 125. Host owns the copy. */
    announce?: (percent: number) => void
    /** Host-owned `aria-valuetext` for the slider, from the same percent. */
    valueText?: (percent: number) => string
}

export type AvatarCropper = {
    readonly state: CropState
    /** Call after the image has decoded (or changed). Resets to cover-fit, centred. False when the image has no width. */
    load(): boolean
    /** Re-measure the stage, keep the relative zoom. */
    relayout(): void
    zoomBy(factor: number): Playback
    reset(): Playback
    /** Restore a saved crop (e.g. undo, or reopening the editor). Clamped to the current frame, no animation. Returns the applied state. */
    setState(next: CropState): CropState
    rect(): CropRect
    toBlob(opts?: AvatarCropToBlobOpts): Promise<Blob | null>
    destroy(): void
}

export type AvatarCropToBlobOpts = {
    size?: number
    type?: string
    quality?: number
    background?: string
    upscale?: boolean
}

const SLIDER_MAX: number = 1000
const WHEEL_SETTLE_MS: number = 150
const REDUCED_MS: number = 150

export function createAvatarCropper(config: AvatarCropperConfig): AvatarCropper {
    let { stage, image, slider } = config
    let level = config.level ?? defaultLevel
    let inset = config.inset ?? 8
    let frame: CropFrame = { imageWidth: 1, imageHeight: 1, diameter: 1, maxZoom: config.maxZoom }
    let state: CropState = { scale: 1, x: 0, y: 0 }
    let running: Playback | null = null
    let target: CropState | null = null
    let pointers = new Map<number, { x: number; y: number }>()
    let drag: { p0: { x: number; y: number }; s0: CropState } | null = null
    let pinch: { d0: number; c0: { x: number; y: number }; s0: CropState } | null = null
    let wheelTimer = 0
    let sliderActive = false
    let prevTouchAction = stage.style.touchAction
    stage.style.touchAction = "none"

    function measure(): void {
        let r = stage.getBoundingClientRect()
        frame = {
            imageWidth: image.naturalWidth || 1,
            imageHeight: image.naturalHeight || 1,
            diameter: Math.max(1, Math.min(r.width, r.height) - 2 * inset),
            maxZoom: config.maxZoom,
        }
        stage.style.setProperty("--yorozu-avatar-crop-diameter", `${frame.diameter}px`)
    }

    function paint(s: CropState): void {
        image.style.width = `${frame.imageWidth}px`
        image.style.height = `${frame.imageHeight}px`
        image.style.transform = `translate(-50%, -50%) translate(${s.x}px, ${s.y}px) scale(${s.scale})`
        if (slider) {
            if (!sliderActive) slider.value = String(Math.round(scaleToSlider(frame, s.scale) * SLIDER_MAX))
            slider.style.setProperty("--yorozu-avatar-crop-slider-v", `${(Number(slider.value) / SLIDER_MAX) * 100}%`)
            if (config.valueText) slider.setAttribute("aria-valuetext", config.valueText(zoomPercent(s.scale)))
        }
    }

    function releaseDrag(): void {
        for (let id of pointers.keys()) {
            try {
                stage.releasePointerCapture?.(id)
            } catch {}
        }
        pointers.clear()
        drag = null
        pinch = null
        delete stage.dataset.yorozuAvatarCropDragging
    }

    function commit(s: CropState, reason: AvatarCropChangeReason): void {
        state = s
        paint(s)
        config.onChange?.(s, reason)
    }

    function stop(): void {
        running?.cancel()
        running = null
        target = null
    }

    function animateTo(to: CropState, fullMs: number, easing?: (t: number) => number): Playback {
        stop()
        let lv = level()
        let ms = canAnimateFull(lv) ? fullMs : canAnimate(lv) ? REDUCED_MS : 0
        let from = { ...state }
        target = to
        let playback = tween({
            from: 0,
            to: 1,
            durationMs: ms,
            easing: canAnimateFull(lv) ? easing : (t: number): number => t,
            onUpdate: (k: number): void => {
                state = {
                    scale: from.scale + (to.scale - from.scale) * k,
                    x: from.x + (to.x - from.x) * k,
                    y: from.y + (to.y - from.y) * k,
                }
                paint(state)
            },
        })
        running = playback
        void playback.done.then((finished) => {
            if (running === playback) {
                running = null
                target = null
            }
            if (finished) commit(to, "settle")
        })
        return playback
    }

    function settle(): void {
        let legal = legalizeCrop(frame, state)
        if (legal.scale !== state.scale || legal.x !== state.x || legal.y !== state.y) {
            animateTo(legal, AVATAR_CROP_SPRING_BACK_MS, springBackProgress)
        } else {
            config.onChange?.(state, "settle")
        }
    }

    function live(raw: CropState, reason: AvatarCropChangeReason): void {
        state = softCrop(frame, raw, { rubber: canAnimateFull(level()) })
        paint(state)
        config.onChange?.(state, reason)
    }

    function base(): CropState {
        return running && target ? target : legalizeCrop(frame, state)
    }

    function zoomPercent(scale: number): number {
        return Math.round((scale / minCropScale(frame)) * 100)
    }

    function announceZoom(scale: number): void {
        config.announce?.(zoomPercent(scale))
    }

    function relative(e: { clientX: number; clientY: number }): { x: number; y: number } {
        let r = stage.getBoundingClientRect()
        return { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 }
    }

    function onPointerDown(e: PointerEvent): void {
        if (e.target instanceof Element && e.target.closest("input, button")) return
        if (e.pointerType === "mouse" && e.button !== 0) return
        e.preventDefault()
        stop()
        stage.focus({ preventScroll: true })
        stage.setPointerCapture?.(e.pointerId)
        pointers.set(e.pointerId, relative(e))
        stage.dataset.yorozuAvatarCropDragging = ""
        if (pointers.size === 2) {
            let [a, b] = [...pointers.values()] as [{ x: number; y: number }, { x: number; y: number }]
            pinch = {
                d0: Math.hypot(a.x - b.x, a.y - b.y) || 1,
                c0: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
                s0: { ...state },
            }
            drag = null
        } else {
            drag = { p0: relative(e), s0: { ...state } }
        }
    }

    function onPointerMove(e: PointerEvent): void {
        if (!pointers.has(e.pointerId)) return
        pointers.set(e.pointerId, relative(e))
        if (pinch && pointers.size >= 2) {
            let [a, b] = [...pointers.values()] as [{ x: number; y: number }, { x: number; y: number }]
            let d = Math.hypot(a.x - b.x, a.y - b.y)
            let c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
            let z = zoomCropAt(pinch.s0, pinch.s0.scale * (d / pinch.d0), pinch.c0)
            live({ scale: z.scale, x: z.x + c.x - pinch.c0.x, y: z.y + c.y - pinch.c0.y }, "pinch")
            return
        }
        if (drag) {
            let p = relative(e)
            live({ scale: drag.s0.scale, x: drag.s0.x + p.x - drag.p0.x, y: drag.s0.y + p.y - drag.p0.y }, "drag")
        }
    }

    function onPointerUp(e: PointerEvent): void {
        if (!pointers.delete(e.pointerId)) return
        if (pinch && pointers.size === 1) {
            let [p] = [...pointers.values()] as [{ x: number; y: number }]
            pinch = null
            drag = { p0: p, s0: { ...state } }
            return
        }
        if (pointers.size > 0) return
        drag = null
        pinch = null
        delete stage.dataset.yorozuAvatarCropDragging
        settle()
    }

    function onWheel(e: WheelEvent): void {
        e.preventDefault()
        stop()
        let dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY
        let k = Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0022))
        let raw = zoomCropAt(state, state.scale * k, relative(e))
        live(raw, "wheel")
        window.clearTimeout(wheelTimer)
        wheelTimer = window.setTimeout(() => {
            settle()
            announceZoom(legalizeCrop(frame, state).scale)
        }, WHEEL_SETTLE_MS)
    }

    function step(factor: number): Playback {
        let b = base()
        let to = legalizeCrop(frame, zoomCropAt(b, b.scale * factor))
        announceZoom(to.scale)
        return animateTo(to, AVATAR_CROP_ZOOM_STEP_MS)
    }

    function onKeyDown(e: KeyboardEvent): void {
        if (e.target !== stage) return
        let n = e.shiftKey ? 32 : 8
        let pan: Record<string, [number, number]> = {
            ArrowLeft: [n, 0],
            ArrowRight: [-n, 0],
            ArrowUp: [0, n],
            ArrowDown: [0, -n],
        }
        let move = pan[e.key]
        if (move) {
            e.preventDefault()
            let b = base()
            stop()
            commit(legalizeCrop(frame, { ...b, x: b.x + move[0], y: b.y + move[1] }), "key")
            return
        }
        if (e.key === "+" || e.key === "=") {
            e.preventDefault()
            step(AVATAR_CROP_ZOOM_STEP)
        } else if (e.key === "-" || e.key === "_") {
            e.preventDefault()
            step(1 / AVATAR_CROP_ZOOM_STEP)
        } else if (e.key === "0") {
            e.preventDefault()
            api.reset()
        }
    }

    function onSliderInput(): void {
        if (!slider) return
        stop()
        sliderActive = true
        let s = sliderToScale(frame, Number(slider.value) / SLIDER_MAX)
        commit(legalizeCrop(frame, zoomCropAt(state, s)), "slider")
    }

    function onSliderChange(): void {
        sliderActive = false
        announceZoom(state.scale)
    }

    stage.addEventListener("pointerdown", onPointerDown)
    stage.addEventListener("pointermove", onPointerMove)
    stage.addEventListener("pointerup", onPointerUp)
    stage.addEventListener("pointercancel", onPointerUp)
    stage.addEventListener("wheel", onWheel, { passive: false })
    stage.addEventListener("keydown", onKeyDown)
    slider?.addEventListener("input", onSliderInput)
    slider?.addEventListener("change", onSliderChange)

    let api: AvatarCropper = {
        get state(): CropState {
            return { ...state }
        },
        load(): boolean {
            if (!image.naturalWidth) return false
            stop()
            measure()
            commit({ scale: minCropScale(frame), x: 0, y: 0 }, "load")
            return true
        },
        relayout(): void {
            let d0 = frame.diameter
            let ratio = state.scale / minCropScale(frame)
            measure()
            let k = frame.diameter / d0
            commit(legalizeCrop(frame, { scale: minCropScale(frame) * ratio, x: state.x * k, y: state.y * k }), "api")
        },
        zoomBy(factor: number): Playback {
            return step(factor)
        },
        reset(): Playback {
            announceZoom(minCropScale(frame))
            return animateTo({ scale: minCropScale(frame), x: 0, y: 0 }, AVATAR_CROP_ZOOM_STEP_MS)
        },
        setState(next: CropState): CropState {
            stop()
            window.clearTimeout(wheelTimer)
            releaseDrag()
            sliderActive = false
            let safe: CropState = {
                scale: Number.isFinite(next.scale) ? next.scale : state.scale,
                x: Number.isFinite(next.x) ? next.x : state.x,
                y: Number.isFinite(next.y) ? next.y : state.y,
            }
            commit(legalizeCrop(frame, safe), "api")
            return { ...state }
        },
        rect(): CropRect {
            return cropRect(frame, state)
        },
        toBlob(opts?: AvatarCropToBlobOpts): Promise<Blob | null> {
            try {
                let type = opts?.type ?? "image/jpeg"
                let requested = opts?.size ?? 512
                let r = cropRect(frame, state)
                let size = Math.max(1, opts?.upscale ? requested : Math.min(requested, r.size))
                let canvas = document.createElement("canvas")
                canvas.width = size
                canvas.height = size
                let ctx = canvas.getContext("2d")
                if (!ctx) return Promise.resolve(null)
                ctx.imageSmoothingEnabled = true
                ctx.imageSmoothingQuality = "high"
                let fill = opts?.background ?? (type === "image/jpeg" ? "#ffffff" : undefined)
                if (fill) {
                    ctx.fillStyle = fill
                    ctx.fillRect(0, 0, size, size)
                }
                ctx.drawImage(image, r.x, r.y, r.size, r.size, 0, 0, size, size)
                return new Promise((resolve) => {
                    try {
                        canvas.toBlob(resolve, type, opts?.quality ?? 0.9)
                    } catch {
                        resolve(null)
                    }
                })
            } catch {
                return Promise.resolve(null)
            }
        },
        destroy(): void {
            stop()
            releaseDrag()
            window.clearTimeout(wheelTimer)
            stage.style.touchAction = prevTouchAction
            stage.removeEventListener("pointerdown", onPointerDown)
            stage.removeEventListener("pointermove", onPointerMove)
            stage.removeEventListener("pointerup", onPointerUp)
            stage.removeEventListener("pointercancel", onPointerUp)
            stage.removeEventListener("wheel", onWheel)
            stage.removeEventListener("keydown", onKeyDown)
            slider?.removeEventListener("input", onSliderInput)
            slider?.removeEventListener("change", onSliderChange)
        },
    }
    return api
}
