export type LevelCurve = {
    floorDb?: number
    ceilDb?: number
    kneeDb?: number
    gamma?: number
}

export type PeakOptions = LevelCurve & {
    sampleRate?: number
    windowMs?: number
}

export type LevelMeterOptions = LevelCurve & {
    attackMs?: number
    releaseMs?: number
}

export type LevelMeter = {
    push: (linear: number, nowMs?: number) => number
    readonly value: number
    reset: () => void
}

export const LEVEL_FLOOR_DB: number = -50
export const LEVEL_CEIL_DB: number = -6
export const LEVEL_KNEE_DB: number = 6
export const LEVEL_GAMMA: number = 0.85
export const METER_ATTACK_MS: number = 40
export const METER_RELEASE_MS: number = 220

const LINEAR_FLOOR: number = 1e-9
const KNEE_DENOM_FLOOR: number = 1e-6
const METER_FIRST_DT_MS: number = 16
const METER_DT_CAP_MS: number = 100

export function levelToUnit(linear: number, opts: LevelCurve = {}): number {
    let floor = opts.floorDb ?? LEVEL_FLOOR_DB
    let ceil = opts.ceilDb ?? LEVEL_CEIL_DB
    let knee = opts.kneeDb ?? LEVEL_KNEE_DB
    let gamma = opts.gamma ?? LEVEL_GAMMA
    if (Number.isNaN(linear)) return 0
    let db = 20 * Math.log10(Math.max(linear, LINEAR_FLOOR))
    let span = ceil - floor
    let x = (db - floor) / span
    if (x <= 0) return 0
    let k0 = Math.max(0, (ceil - knee - floor) / span)
    if (x > k0) {
        let denom = Math.max(KNEE_DENOM_FLOOR, 1 - k0)
        x = k0 + (1 - k0) * Math.tanh((x - k0) / denom)
    }
    return Math.pow(Math.min(1, x), gamma)
}

export function computePeaks(pcm: Float32Array, count: number, opts: PeakOptions = {}): Float32Array {
    let out = new Float32Array(Math.max(0, count | 0))
    let n = pcm.length
    let sampleRate = opts.sampleRate ?? 48000
    let windowMs = opts.windowMs ?? 10
    let win = Math.max(1, Math.round((sampleRate * windowMs) / 1000))
    for (let i = 0; i < out.length; i++) {
        let a = Math.floor((i * n) / out.length)
        let b = Math.max(a + 1, Math.floor(((i + 1) * n) / out.length))
        let best = 0
        for (let s = a; s < b && s < n; s += win) {
            let e = Math.min(b, n, s + win)
            let acc = 0
            for (let k = s; k < e; k++) {
                let sample = pcm[k] ?? 0
                acc += sample * sample
            }
            let rms = Math.sqrt(acc / (e - s)) * Math.SQRT2
            if (rms > best) best = rms
        }
        out[i] = levelToUnit(best, opts)
    }
    return out
}

export function createLevelMeter(opts: LevelMeterOptions = {}): LevelMeter {
    let y = 0
    let last = 0
    let attack = opts.attackMs ?? METER_ATTACK_MS
    let release = opts.releaseMs ?? METER_RELEASE_MS
    return {
        push(linear: number, nowMs?: number): number {
            let now = nowMs ?? performance.now()
            let x = levelToUnit(linear, opts)
            let dt = last ? Math.min(METER_DT_CAP_MS, Math.max(0, now - last)) : METER_FIRST_DT_MS
            last = now
            let tau = x > y ? attack : release
            y += (x - y) * (1 - Math.exp(-dt / tau))
            return y
        },
        get value(): number {
            return y
        },
        reset(): void {
            y = 0
            last = 0
        },
    }
}
