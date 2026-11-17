import { describe, expect, it } from "vitest"
import * as mediaViewer from "./index"

describe("package barrel", () => {
    it("exports the session, attach, origin, decode, keyboard, zoom format, and swipe helpers", () => {
        expect(typeof mediaViewer.createMediaViewer).toBe("function")
        expect(typeof mediaViewer.attachMediaViewer).toBe("function")
        expect(typeof mediaViewer.captureOriginFromDom).toBe("function")
        expect(typeof mediaViewer.bindMediaViewerKeys).toBe("function")
        expect(typeof mediaViewer.formatZoomPercent).toBe("function")
        expect(typeof mediaViewer.mediaSwipeParallaxX).toBe("function")
        expect(typeof mediaViewer.mediaSwipeSlideGapPx).toBe("function")
        expect(typeof mediaViewer.createMediaDecodePort).toBe("function")
    })

    it("does not export overlay factories attach already constructs", () => {
        expect("createMediaSwipe" in mediaViewer).toBe(false)
        expect("createMediaImageZoom" in mediaViewer).toBe(false)
        expect("createMediaShell" in mediaViewer).toBe(false)
        expect("createMediaGhost" in mediaViewer).toBe(false)
    })
})
