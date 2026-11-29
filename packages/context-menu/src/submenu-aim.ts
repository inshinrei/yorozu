export const MENU_SUBMENU_AIM_SLACK_PX: number = 4
export const MENU_SUBMENU_AIM_GRACE_MS: number = 300

export type SubmenuAim = {
    track: (x: number, y: number) => void
    shouldDefer: () => boolean
    setSubmenuRect: (r: DOMRect | null) => void
    setSide: (side: "right" | "left") => void
    destroy: () => void
}

type AimPoint = { x: number; y: number }

function orient(p1: AimPoint, p2: AimPoint, p3: AimPoint): number {
    return (p1.x - p3.x) * (p2.y - p3.y) - (p2.x - p3.x) * (p1.y - p3.y)
}

function pointInTriangle(p: AimPoint, a: AimPoint, b: AimPoint, c: AimPoint): boolean {
    let d1 = orient(p, a, b)
    let d2 = orient(p, b, c)
    let d3 = orient(p, c, a)
    let hasNeg = d1 < 0 || d2 < 0 || d3 < 0
    let hasPos = d1 > 0 || d2 > 0 || d3 > 0
    return !(hasNeg && hasPos)
}

export function createSubmenuAim(opts?: { slackPx?: number; graceMs?: number }): SubmenuAim {
    let slackPx = opts?.slackPx ?? MENU_SUBMENU_AIM_SLACK_PX
    let graceMs = opts?.graceMs ?? MENU_SUBMENU_AIM_GRACE_MS
    let prev: AimPoint | null = null
    let cur: AimPoint | null = null
    let rect: { left: number; right: number; top: number; bottom: number } | null = null
    let side: "right" | "left" = "right"
    let graceTimer: ReturnType<typeof setTimeout> | undefined
    let graceExpired = false

    function clearGrace(): void {
        if (graceTimer != null) {
            clearTimeout(graceTimer)
            graceTimer = undefined
        }
    }

    function isInside(): boolean {
        if (prev == null || cur == null || rect == null) return false
        let xN = side === "right" ? rect.left : rect.right
        return pointInTriangle(cur, prev, { x: xN, y: rect.top - slackPx }, { x: xN, y: rect.bottom + slackPx })
    }

    function armGrace(): void {
        clearGrace()
        graceExpired = false
        graceTimer = setTimeout(() => {
            graceTimer = undefined
            graceExpired = true
        }, graceMs)
    }

    function resetMotion(): void {
        clearGrace()
        graceExpired = false
    }

    return {
        track(x: number, y: number): void {
            prev = cur
            cur = { x, y }
            if (isInside()) armGrace()
            else resetMotion()
        },
        shouldDefer(): boolean {
            if (graceExpired) return false
            return isInside()
        },
        setSubmenuRect(r: DOMRect | null): void {
            rect = r == null ? null : { left: r.left, right: r.right, top: r.top, bottom: r.bottom }
            if (rect == null) resetMotion()
        },
        setSide(next: "right" | "left"): void {
            side = next
        },
        destroy(): void {
            resetMotion()
            prev = null
            cur = null
            rect = null
        },
    }
}
