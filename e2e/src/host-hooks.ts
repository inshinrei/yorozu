import "@yorozu/toast/tokens.css"
import "@yorozu/toast/default.css"
import "@yorozu/context-menu/tokens.css"
import "@yorozu/context-menu/default.css"
import "@yorozu/confirm-tooltip/tokens.css"
import "@yorozu/confirm-tooltip/default.css"
import "@yorozu/ui/tokens.css"
import "@yorozu/ui/default.css"
import { playShake, playStagger } from "@yorozu/animations"
import { attachToastRoot, createToastSession } from "@yorozu/toast"

declare global {
    interface Window {
        __r217motion: {
            playShake: typeof playShake
            playStagger: typeof playStagger
        }
        __r217: { session: ReturnType<typeof createToastSession>; mount: (closeButton: boolean) => () => void }
    }
}

let host = document.querySelector<HTMLElement>("#toasts")!
let session = createToastSession()

window.__r217motion = { playShake, playStagger }

window.__r217 = {
    session,
    mount(closeButton: boolean) {
        return attachToastRoot(session, host, { level: () => "low", closeButton })
    },
}
