export function stubPrefersReducedMotion(): () => void {
    let host = globalThis as { window?: { matchMedia?: (query: string) => MediaQueryList } }
    let created = host.window == null
    if (created) host.window = {}
    let view = host.window
    if (view == null) return () => {}
    let previous = view.matchMedia
    view.matchMedia = (query: string): MediaQueryList =>
        ({
            matches: query === "(prefers-reduced-motion: reduce)",
            media: query,
            onchange: null,
            addListener(): void {},
            removeListener(): void {},
            addEventListener(): void {},
            removeEventListener(): void {},
            dispatchEvent(): boolean {
                return false
            },
        }) as MediaQueryList
    return () => {
        let current = host.window
        if (current == null) return
        if (created) {
            delete host.window
            return
        }
        if (previous) current.matchMedia = previous
        else delete current.matchMedia
    }
}
