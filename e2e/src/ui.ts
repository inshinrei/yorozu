import "@yorozu/ui/default.css"
import { createAvatarCropper, type AvatarCropper } from "@yorozu/ui"

declare global {
    interface Window {
        __cropper: AvatarCropper
        __cropReady: Promise<void>
    }
}

let stage = document.querySelector<HTMLElement>("[data-yorozu-avatar-crop]")!
let image = stage.querySelector<HTMLImageElement>("img")!
let slider = stage.querySelector<HTMLInputElement>("input")!

let canvas = document.createElement("canvas")
canvas.width = 1200
canvas.height = 900
let ctx = canvas.getContext("2d")!
let g = ctx.createLinearGradient(0, 0, 1200, 900)
g.addColorStop(0, "#c04")
g.addColorStop(1, "#04c")
ctx.fillStyle = g
ctx.fillRect(0, 0, 1200, 900)

window.__cropper = createAvatarCropper({ stage, image, slider, inset: 18 })
window.__cropReady = new Promise((resolve) => {
    image.onload = () => {
        window.__cropper.load()
        resolve()
    }
    image.src = canvas.toDataURL("image/png")
})
