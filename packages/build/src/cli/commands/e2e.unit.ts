import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"
import {
    changedE2eFallbackReason,
    E2E_PROJECTS,
    isUnusableE2eSince,
    mapChangedFilesToE2eProjects,
    selectChangedE2eProjects,
} from "./e2e"

describe("mapChangedFilesToE2eProjects", () => {
    it("maps package src to its project and dependents", () => {
        expect(mapChangedFilesToE2eProjects(["packages/confirm-tooltip/src/session.ts"])).toEqual([
            "confirm-tooltip",
            "host-hooks",
        ])
        expect(mapChangedFilesToE2eProjects(["packages/context-menu/src/session.ts"])).toEqual([
            "confirm-tooltip",
            "context-menu",
            "host-hooks",
            "island",
        ])
        expect(mapChangedFilesToE2eProjects(["packages/virtual-list/src/list.ts"])).toEqual([
            "media-viewer",
            "virtual-list",
        ])
        expect(mapChangedFilesToE2eProjects(["packages/sortable/src/session.ts"])).toEqual(["sortable"])
        expect(mapChangedFilesToE2eProjects(["packages/media-viewer/src/attach.ts"])).toEqual([
            "host-hooks",
            "media-viewer",
        ])
        expect(mapChangedFilesToE2eProjects(["packages/island/src/session.ts"])).toEqual(["host-hooks", "island"])
        expect(mapChangedFilesToE2eProjects(["packages/floating-panel/src/session.ts"])).toEqual(["floating-panel"])
        expect(mapChangedFilesToE2eProjects(["packages/toast/src/attach.ts"])).toEqual(["host-hooks"])
        expect(mapChangedFilesToE2eProjects(["packages/animations/src/overscroll-bounce/session.ts"])).toEqual([
            "confirm-tooltip",
            "context-menu",
            "element-flight",
            "host-hooks",
            "island",
            "media-viewer",
            "ui",
            "virtual-list",
        ])
        expect(mapChangedFilesToE2eProjects(["packages/ui/src/avatar-cropper/session.ts"])).toEqual([
            "date-picker",
            "host-hooks",
            "ui",
        ])
        expect(mapChangedFilesToE2eProjects(["packages/ui/src/calendar/date-picker.ts"])).toEqual([
            "date-picker",
            "host-hooks",
            "ui",
        ])
    })

    it("maps e2e page files to that project", () => {
        expect(mapChangedFilesToE2eProjects(["e2e/tests/confirm-tooltip.spec.ts"])).toEqual(["confirm-tooltip"])
        expect(mapChangedFilesToE2eProjects(["e2e/src/context-menu.ts"])).toEqual(["context-menu"])
        expect(mapChangedFilesToE2eProjects(["e2e/sortable.html"])).toEqual(["sortable"])
        expect(mapChangedFilesToE2eProjects(["e2e/tests/ui.spec.ts"])).toEqual(["ui"])
        expect(mapChangedFilesToE2eProjects(["e2e/tests/date-picker.spec.ts"])).toEqual(["date-picker"])
        expect(mapChangedFilesToE2eProjects(["e2e/src/date-picker.ts"])).toEqual(["date-picker"])
        expect(mapChangedFilesToE2eProjects(["e2e/date-picker.html"])).toEqual(["date-picker"])
        expect(mapChangedFilesToE2eProjects(["e2e/tests/host-hooks.spec.ts"])).toEqual(["host-hooks"])
        expect(mapChangedFilesToE2eProjects(["e2e/tests/floating-panel.spec.ts"])).toEqual(["floating-panel"])
        expect(mapChangedFilesToE2eProjects(["e2e/src/floating-panel.ts"])).toEqual(["floating-panel"])
        expect(mapChangedFilesToE2eProjects(["e2e/floating-panel.html"])).toEqual(["floating-panel"])
        expect(mapChangedFilesToE2eProjects(["e2e/tests/floating-panel.touch.spec.ts"])).toEqual(["floating-panel"])
    })

    it("maps shared e2e infra to all projects", () => {
        expect(mapChangedFilesToE2eProjects(["e2e/helpers/wait.ts"])).toEqual([...E2E_PROJECTS])
        expect(mapChangedFilesToE2eProjects(["e2e/vite.config.ts"])).toEqual([...E2E_PROJECTS])
        expect(mapChangedFilesToE2eProjects(["playwright.config.ts"])).toEqual([...E2E_PROJECTS])
        expect(mapChangedFilesToE2eProjects(["e2e/public/media/img.png"])).toEqual([...E2E_PROJECTS])
    })

    it("ignores unit tests, markdown, dist, playground, and unrelated packages", () => {
        expect(mapChangedFilesToE2eProjects(["packages/confirm-tooltip/src/session.unit.ts"])).toEqual([])
        expect(mapChangedFilesToE2eProjects(["packages/utils/src/index.ts"])).toEqual([])
        expect(mapChangedFilesToE2eProjects(["packages/animations/src/overscroll-bounce/session.unit.ts"])).toEqual([])
        expect(mapChangedFilesToE2eProjects(["README.md"])).toEqual([])
        expect(mapChangedFilesToE2eProjects(["packages/media-viewer/playground/src/main.ts"])).toEqual([])
        expect(mapChangedFilesToE2eProjects(["packages/sortable/dist/index.js"])).toEqual([])
    })
})

describe("isUnusableE2eSince", () => {
    it("treats missing, empty, and all-zero shas as unusable", () => {
        expect(isUnusableE2eSince(undefined)).toBe(true)
        expect(isUnusableE2eSince(null)).toBe(true)
        expect(isUnusableE2eSince("")).toBe(true)
        expect(isUnusableE2eSince("   ")).toBe(true)
        expect(isUnusableE2eSince("0000000")).toBe(true)
        expect(isUnusableE2eSince("0000000000000000000000000000000000000000")).toBe(true)
        expect(isUnusableE2eSince("e182e550fe8783738e13baea655b1ae348eddb40")).toBe(false)
        expect(isUnusableE2eSince("HEAD~1")).toBe(false)
    })
})

describe("selectChangedE2eProjects", () => {
    it("runs all projects when since is empty, all-zeros, or git diff failed", () => {
        expect(selectChangedE2eProjects({ since: "" })).toEqual([...E2E_PROJECTS])
        expect(selectChangedE2eProjects({ since: "0000000000000000000000000000000000000000" })).toEqual([
            ...E2E_PROJECTS,
        ])
        expect(
            selectChangedE2eProjects({
                since: "abc123",
                gitFailed: true,
                files: ["packages/sortable/src/session.ts"],
            }),
        ).toEqual([...E2E_PROJECTS])
    })

    it("maps files when since is a real rev and git succeeded", () => {
        expect(
            selectChangedE2eProjects({
                since: "abc123",
                files: ["packages/sortable/src/session.ts"],
            }),
        ).toEqual(["sortable"])
        expect(selectChangedE2eProjects({ since: "abc123", files: [] })).toEqual([])
    })
})

describe("E2E_PROJECTS", () => {
    it("lists every playwright project except smoke", () => {
        let source = readFileSync(
            fileURLToPath(new URL("../../../../../playwright.config.ts", import.meta.url)),
            "utf8",
        )
        let names = [...source.matchAll(/name:\s*"([^"]+)"/g)].map((m) => m[1]).filter((n) => n !== "smoke")
        expect([...E2E_PROJECTS]).toEqual(names)
    })
})

describe("changedE2eFallbackReason", () => {
    it("explains empty/zero since and git-diff failure", () => {
        expect(changedE2eFallbackReason({ since: "" })).toBe("e2e: unusable --since, running all projects")
        expect(changedE2eFallbackReason({ since: "0000000000000000000000000000000000000000" })).toBe(
            "e2e: unusable --since, running all projects",
        )
        expect(changedE2eFallbackReason({ since: "abc123", gitFailed: true })).toBe(
            "e2e: git diff failed, running all projects",
        )
        expect(changedE2eFallbackReason({ since: "abc123" })).toBeUndefined()
    })
})
