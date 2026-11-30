import type { Playback } from "@yorozu/animations"

export function settledPlayback(ran: boolean): Playback {
    return {
        done: Promise.resolve(ran),
        cancel() {},
    }
}
