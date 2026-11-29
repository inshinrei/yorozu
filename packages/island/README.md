# @yorozu/island

Framework-agnostic anchored expanding island: motion, session, and a11y. You own the DOM. This package ships phase and width helpers, CSS tokens, and optional default layout.

## Markup

Host these markers:

- `data-yorozu-island`
- `data-yorozu-island-trigger`
- `data-yorozu-island-shell`
- `data-yorozu-island-panel`
- `data-yorozu-island-backdrop`

Import `@yorozu/island/tokens.css`. Import `@yorozu/island/default.css` when you want the layout rules.

## Width on the shell

`default.css` sets `width` on the shell. Animating that layout property is a deliberate exception. The node is small (40px rest, 560px max) and isolated with `contain: layout paint`. Do not add a CSS transition on shell `width`, `transform`, or `opacity`.

## Install

```bash
pnpm add @yorozu/island
```
