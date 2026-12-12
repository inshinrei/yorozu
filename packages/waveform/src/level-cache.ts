import type { AnimationLevel } from "@yorozu/animations"

type LevelModule = {
    defaultLevel: () => AnimationLevel
}

let loading: Promise<LevelModule> | null = null
let known: LevelModule | null = null

function loadLevelModule(): Promise<LevelModule> {
    if (!loading) loading = import("@yorozu/animations")
    return loading
}

function readAnimationLevel(
    level: (() => AnimationLevel) | undefined,
    alive: () => boolean,
    use: (level: AnimationLevel) => void,
): void {
    if (!alive()) return
    if (level) {
        use(level())
        return
    }
    if (known) {
        use(known.defaultLevel())
        return
    }
    void loadLevelModule().then(
        (mod) => {
            known = mod
            if (!alive()) return
            use(mod.defaultLevel())
        },
        () => undefined,
    )
}

export function syncReduced(el: HTMLElement, level: (() => AnimationLevel) | undefined, alive: () => boolean): void {
    if (!level && !known) el.setAttribute("data-reduced", "")
    readAnimationLevel(level, alive, (value) => {
        if (!alive()) return
        if (value === "high") el.removeAttribute("data-reduced")
        else el.setAttribute("data-reduced", "")
    })
}
