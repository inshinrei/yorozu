export type MediaCellFitMode = "cover" | "contain"

export type MediaCellFill = "x" | "y" | "both" | null

export type MediaCellFit = {
    mode: MediaCellFitMode
    visible: number
    fill: MediaCellFill
    /** Media rect inside the cell, cell-local px. Equal to the cell for cover. */
    inner: { x: number; y: number; width: number; height: number }
}

export type FitMediaInCellOpts = {
    minVisible?: number
    maxUpscale?: number
}

export const DEFAULT_MEDIA_MIN_VISIBLE: number = 0.9

export type SingleMediaBoxOpts = {
    maxWidth: number
    maxHeight: number
    minWidth?: number
    minHeight?: number
    /** Natural one-line width of a caption (or any head) that may widen the box up to `maxWidth`. */
    captionWidth?: number
    maxUpscale?: number
    minVisible?: number
}

export type SingleMediaBox = {
    width: number
    height: number
    by: "media" | "caption" | "min"
    fit: MediaCellFit
}

const EPSILON = 1e-9

export function fitMediaInCell(
    cellWidth: number,
    cellHeight: number,
    mediaWidth: number,
    mediaHeight: number,
    opts?: FitMediaInCellOpts,
): MediaCellFit {
    let minVisible = opts?.minVisible ?? DEFAULT_MEDIA_MIN_VISIBLE
    let maxUpscale = opts?.maxUpscale ?? Infinity
    let whole = { x: 0, y: 0, width: Math.max(0, cellWidth), height: Math.max(0, cellHeight) }
    if (!(cellWidth > 0 && cellHeight > 0 && mediaWidth > 0 && mediaHeight > 0)) {
        return { mode: "cover", visible: 1, fill: null, inner: whole }
    }
    let coverScale = Math.max(cellWidth / mediaWidth, cellHeight / mediaHeight)
    let visible = Math.min(cellWidth / (mediaWidth * coverScale), cellHeight / (mediaHeight * coverScale))
    if (visible >= minVisible - EPSILON && coverScale <= maxUpscale + EPSILON) {
        return { mode: "cover", visible, fill: null, inner: whole }
    }
    let scale = Math.min(cellWidth / mediaWidth, cellHeight / mediaHeight, maxUpscale)
    let width = Math.round(mediaWidth * scale)
    let height = Math.round(mediaHeight * scale)
    let emptyX = width < cellWidth - 1
    let emptyY = height < cellHeight - 1
    if (!emptyX && !emptyY) {
        return { mode: "cover", visible: 1, fill: null, inner: whole }
    }
    return {
        mode: "contain",
        visible,
        fill: emptyX && emptyY ? "both" : emptyX ? "x" : "y",
        inner: {
            x: Math.round((cellWidth - width) / 2),
            y: Math.round((cellHeight - height) / 2),
            width,
            height,
        },
    }
}

export function calculateSingleMediaBox(
    media: { width: number; height: number },
    opts: SingleMediaBoxOpts,
): SingleMediaBox {
    let minWidth = opts.minWidth ?? 0
    let minHeight = opts.minHeight ?? 0
    let captionWidth = opts.captionWidth ?? 0
    let maxUpscale = opts.maxUpscale ?? Infinity
    let mediaWidth = media.width > 0 ? media.width : 1
    let mediaHeight = media.height > 0 ? media.height : 1
    let ratio = mediaWidth / mediaHeight

    let width = Math.min(mediaWidth * maxUpscale, opts.maxWidth)
    let height = width / ratio
    if (height > opts.maxHeight) {
        height = opts.maxHeight
        width = height * ratio
    }
    let wanted = Math.max(width, captionWidth)
    let by: SingleMediaBox["by"] = wanted < minWidth ? "min" : captionWidth > width ? "caption" : "media"
    let boxWidth = Math.min(opts.maxWidth, Math.max(minWidth, wanted))
    let boxHeight = Math.max(height, minHeight)
    if (boxWidth > width && height < opts.maxHeight && mediaWidth * maxUpscale >= boxWidth) {
        boxHeight = Math.min(opts.maxHeight, Math.max(boxHeight, boxWidth / ratio))
    }
    boxWidth = Math.round(boxWidth)
    boxHeight = Math.round(boxHeight)
    return {
        width: boxWidth,
        height: boxHeight,
        by,
        fit: fitMediaInCell(boxWidth, boxHeight, mediaWidth, mediaHeight, {
            minVisible: opts.minVisible,
            maxUpscale,
        }),
    }
}
