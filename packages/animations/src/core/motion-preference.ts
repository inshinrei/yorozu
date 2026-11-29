import { defaultAnimationLevel, type AnimationLevel } from "./level"
import { prefersReducedMotion } from "./reduced-motion"

export type MotionPreference = {
    get(): AnimationLevel
    set(level: AnimationLevel | null): void
    readonly stored: AnimationLevel | null
    subscribe(listener: (level: AnimationLevel) => void): () => void
    destroy(): void
}

export function watchReducedMotion(listener: (reduced: boolean) => void): () => void {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
        return (): void => {}
    }
    let mql = window.matchMedia("(prefers-reduced-motion: reduce)")
    if (typeof mql.addEventListener !== "function") {
        return (): void => {}
    }
    let onChange = (): void => {
        listener(mql.matches)
    }
    mql.addEventListener("change", onChange)
    return (): void => {
        mql.removeEventListener("change", onChange)
    }
}

export function createMotionPreference(options?: { stored?: AnimationLevel | null }): MotionPreference {
    let stored: AnimationLevel | null = options?.stored ?? null
    let listeners: Set<(level: AnimationLevel) => void> = new Set()

    let get = (): AnimationLevel => stored ?? defaultAnimationLevel(prefersReducedMotion())

    let notify = (): void => {
        let level = get()
        for (let listener of listeners) listener(level)
    }

    let stopWatch = watchReducedMotion((): void => {
        if (stored != null) return
        notify()
    })

    return {
        get,
        set(level: AnimationLevel | null): void {
            stored = level
            notify()
        },
        get stored(): AnimationLevel | null {
            return stored
        },
        subscribe(listener: (level: AnimationLevel) => void): () => void {
            listeners.add(listener)
            return (): void => {
                listeners.delete(listener)
            }
        },
        destroy(): void {
            stopWatch()
            stopWatch = (): void => {}
            listeners.clear()
        },
    }
}
