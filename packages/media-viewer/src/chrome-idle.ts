// Idle auto-hide for viewer chrome, separate from the tap toggle. Pure state + an injectable timer.
// Rules: any pointer input shows the chrome and restarts the timer; keyboard input pins it (keyboard users
// never lose their controls) until the next pointer input; hosts pin while a menu, scrub or expanded caption
// is active; a tap toggles, and showing by tap restarts the timer.

export type ChromeIdleInput = "pointer" | "touch" | "key"

export type ChromeIdleTimers = {
    setTimeout: (fn: () => void, ms: number) => unknown
    clearTimeout: (id: unknown) => void
}

export type ChromeIdleConfig = {
    delayMs: number
    onChange: (hidden: boolean) => void
    timers?: ChromeIdleTimers
}

export type ChromeIdle = {
    poke(input: ChromeIdleInput): void
    toggle(): void
    pin(reason: string): void
    unpin(reason: string): void
    show(): void
    hide(): void
    hidden(): boolean
    pinned(): boolean
    destroy(): void
}

export const MEDIA_CHROME_IDLE_MS: number = 2600

export function createChromeIdle(config: ChromeIdleConfig): ChromeIdle {
    let timers: ChromeIdleTimers = config.timers ?? {
        setTimeout: (fn, ms): unknown => globalThis.setTimeout(fn, ms),
        clearTimeout: (id): void => globalThis.clearTimeout(id as ReturnType<typeof globalThis.setTimeout>),
    }
    let isHidden = false
    let timer: unknown = null
    let pins = new Set<string>()
    let destroyed = false

    function set(next: boolean): void {
        if (destroyed || next === isHidden) return
        isHidden = next
        config.onChange(isHidden)
    }

    function stop(): void {
        if (timer !== null) timers.clearTimeout(timer)
        timer = null
    }

    function arm(): void {
        stop()
        if (destroyed || pins.size > 0 || config.delayMs <= 0) return
        timer = timers.setTimeout(() => {
            timer = null
            if (pins.size === 0) set(true)
        }, config.delayMs)
    }

    return {
        poke(input: ChromeIdleInput): void {
            if (input === "key") pins.add("keyboard")
            else pins.delete("keyboard")
            set(false)
            arm()
        },
        toggle(): void {
            if (isHidden) {
                set(false)
                arm()
            } else {
                stop()
                set(true)
            }
        },
        pin(reason: string): void {
            pins.add(reason)
            stop()
            set(false)
        },
        unpin(reason: string): void {
            pins.delete(reason)
            arm()
        },
        show(): void {
            set(false)
            arm()
        },
        hide(): void {
            stop()
            set(true)
        },
        hidden: (): boolean => isHidden,
        pinned: (): boolean => pins.size > 0,
        destroy(): void {
            stop()
            destroyed = true
        },
    }
}
