export type AnalyserSourceOptions = {
    context?: AudioContext
    fftSize?: number
}

export type AnalyserSource = {
    read: () => number
    destroy: () => void
}

const DEFAULT_FFT_SIZE: number = 1024

function isAudioNode(input: MediaStream | AudioNode): input is AudioNode {
    return typeof AudioNode !== "undefined" && input instanceof AudioNode
}

function rms(buf: Float32Array): number {
    if (buf.length === 0) return 0
    let acc = 0
    for (let i = 0; i < buf.length; i++) {
        let sample = buf[i] ?? 0
        acc += sample * sample
    }
    return Math.sqrt(acc / buf.length) * Math.SQRT2
}

function tap(source: AudioNode, fftSize: number, close: (() => void) | null): AnalyserSource {
    let an = source.context.createAnalyser()
    an.fftSize = fftSize
    source.connect(an)
    let buf = new Float32Array(an.fftSize)
    return {
        read(): number {
            an.getFloatTimeDomainData(buf)
            return rms(buf)
        },
        destroy(): void {
            source.disconnect(an)
            close?.()
        },
    }
}

export function createAnalyserSource(input: MediaStream | AudioNode, opts: AnalyserSourceOptions = {}): AnalyserSource {
    let fftSize = opts.fftSize ?? DEFAULT_FFT_SIZE
    if (isAudioNode(input)) return tap(input, fftSize, null)

    let ctx = opts.context
    let owns = false
    if (!ctx) {
        if (typeof AudioContext === "undefined") throw new Error("AudioContext is not available")
        ctx = new AudioContext()
        owns = true
    }
    let node = ctx.createMediaStreamSource(input)
    return tap(node, fftSize, owns ? () => void ctx.close() : null)
}
