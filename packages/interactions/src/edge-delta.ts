export type EdgeRange = { start: number; end: number }
export type EdgeOvershoot = "clamp" | "stop"
export type EdgeRamp = "quadratic" | "linear"

export function edgeDelta1d(
    pointer: number,
    range: EdgeRange,
    zone: number,
    magnitude: number,
    overshoot: EdgeOvershoot,
): number {
    return rampEdgeDelta(pointer, range, zone, magnitude, overshoot, "quadratic")
}

export function rampEdgeDelta(
    pointer: number,
    range: EdgeRange,
    zone: number,
    magnitude: number,
    overshoot: EdgeOvershoot,
    ramp: EdgeRamp,
): number {
    let span = range.end - range.start
    if (span < 5) return 0
    if (overshoot === "clamp") {
        if (pointer < range.start) return -magnitude
        if (pointer > range.end) return magnitude
    }
    let startDist = pointer - range.start
    let endDist = range.end - pointer
    if (startDist > 0 && startDist < zone) {
        let closeness = (zone - startDist) / zone
        return -magnitude * shape(closeness, ramp)
    }
    if (endDist > 0 && endDist < zone) {
        let closeness = (zone - endDist) / zone
        return magnitude * shape(closeness, ramp)
    }
    return 0
}

function shape(closeness: number, ramp: EdgeRamp): number {
    if (ramp === "linear") return closeness
    return closeness * closeness
}
