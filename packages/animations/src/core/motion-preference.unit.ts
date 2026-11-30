import { afterEach, describe, expect, it, vi } from "vitest"
import { defaultLevel, setLevelSource, type AnimationLevel } from "./level"
import { createMotionPreference, watchReducedMotion } from "./motion-preference"

type MediaChange = (event: { matches: boolean }) => void

function stubMatchMedia(matches: boolean): {
    matches: boolean
    listeners: Set<MediaChange>
    fire: (next: boolean) => void
} {
    let store = {
        matches,
        listeners: new Set<MediaChange>(),
        fire(next: boolean): void {
            store.matches = next
            for (let listener of [...store.listeners]) listener({ matches: next })
        },
    }
    vi.stubGlobal("window", {
        matchMedia: () => ({
            get matches(): boolean {
                return store.matches
            },
            addEventListener(_type: string, listener: MediaChange): void {
                store.listeners.add(listener)
            },
            removeEventListener(_type: string, listener: MediaChange): void {
                store.listeners.delete(listener)
            },
        }),
    })
    return store
}

describe("createMotionPreference", () => {
    afterEach(() => {
        setLevelSource(null)
        vi.unstubAllGlobals()
    })

    it("get returns stored when set", () => {
        let m = createMotionPreference({ stored: "low" })
        expect(m.get()).toBe("low")
        expect(m.stored).toBe("low")
    })

    it("get seeds med from OS reduce when stored is null", () => {
        stubMatchMedia(true)
        let m = createMotionPreference()
        expect(m.get()).toBe("med")
    })

    it("OS change notifies only while stored is null", () => {
        let media = stubMatchMedia(true)
        let m = createMotionPreference()
        let seen: AnimationLevel[] = []
        m.subscribe((l) => seen.push(l))
        media.fire(false)
        expect(seen.at(-1)).toBe("high")
        m.set("low")
        seen.length = 0
        media.fire(true)
        expect(seen).toEqual([])
    })

    it("set(null) follows the OS seed again", () => {
        let media = stubMatchMedia(true)
        let m = createMotionPreference({ stored: "low" })
        expect(m.get()).toBe("low")
        media.fire(false)
        expect(m.get()).toBe("low")
        m.set(null)
        expect(m.stored).toBeNull()
        expect(m.get()).toBe("high")
        let seen: AnimationLevel[] = []
        m.subscribe((l) => seen.push(l))
        media.fire(true)
        expect(seen.at(-1)).toBe("med")
    })

    it("setLevelSource(() => pref.get()) returns the stored level, or the OS level when nothing is stored", () => {
        let media = stubMatchMedia(true)
        let pref = createMotionPreference()
        setLevelSource(() => pref.get())
        expect(pref.get()).toBe("med")
        expect(defaultLevel()).toBe("med")
        pref.set("low")
        expect(pref.get()).toBe("low")
        expect(defaultLevel()).toBe("low")
        pref.set(null)
        media.fire(false)
        expect(pref.stored).toBeNull()
        expect(pref.get()).toBe("high")
        expect(defaultLevel()).toBe("high")
        pref.destroy()
    })

    it("null stored follows setLevelSource, and a stored level still wins", () => {
        stubMatchMedia(false)
        setLevelSource(() => "med")
        let motion = createMotionPreference()
        expect(motion.get()).toBe("med")
        motion.set("low")
        expect(motion.get()).toBe("low")
        motion.set(null)
        expect(motion.stored).toBeNull()
        expect(motion.get()).toBe("med")
        motion.destroy()
    })

    it("missing matchMedia returns DEFAULT_ANIMATION_LEVEL and never notifies", () => {
        vi.stubGlobal("window", {})
        let m = createMotionPreference()
        expect(m.get()).toBe("high")
        let seen: AnimationLevel[] = []
        m.subscribe((l) => seen.push(l))
        expect(seen).toEqual([])
    })
})

describe("watchReducedMotion", () => {
    afterEach(() => {
        vi.unstubAllGlobals()
    })

    it("notifies OS matches and unsubscribes", () => {
        let media = stubMatchMedia(false)
        let seen: boolean[] = []
        let stop = watchReducedMotion((reduced) => seen.push(reduced))
        media.fire(true)
        expect(seen).toEqual([true])
        stop()
        media.fire(false)
        expect(seen).toEqual([true])
    })

    it("is a no-op without matchMedia", () => {
        vi.stubGlobal("window", {})
        let seen: boolean[] = []
        let stop = watchReducedMotion((reduced) => seen.push(reduced))
        stop()
        expect(seen).toEqual([])
    })
})
