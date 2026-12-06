# E2E gaps

Playwright covers Must and Should scenarios for `@yorozu/confirm-tooltip`, `@yorozu/context-menu`, `@yorozu/island`, `@yorozu/media-viewer`, `@yorozu/sortable`, `@yorozu/ui`, and `@yorozu/virtual-list`. This file records product features the packages do not have (do not test as if they exist).

## Product gaps

- Confirm: `listenEsc` defaults to false; Escape-on-by-default is not a package behavior.
- Media: no double-tap zoom, no video zoom.
- Menu: no close-on-select package default, no typeahead, no ArrowLeft/Right submenu.
