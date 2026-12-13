# @yorozu/confirm-tooltip

Pointer-anchored confirm session. You own the panel markup.

Import `@yorozu/confirm-tooltip/tokens.css` for the variables. Import `@yorozu/confirm-tooltip/default.css` for the layout.

## Danger button focus

The danger button shifts on keyboard focus: it darkens in light and lightens in dark. Default styles draw no focus outline. Focus shows as that fill. Set `--yorozu-confirm-danger-focus-outline` to opt into a ring. The fill is a static background in both motion settings. Forced-colors mode keeps a `CanvasText` outline.

```css
[data-yorozu-confirm] {
    --yorozu-confirm-danger-focus-bg: #ff3b30;
    --yorozu-confirm-danger-focus-color: #ffffff;
    --yorozu-confirm-danger-focus-outline: 2px solid CanvasText;
}
```

`--yorozu-confirm-danger-focus-bg` defaults to `color-mix(in srgb, var(--yorozu-confirm-danger-bg) 80%, black)`, and in dark to `color-mix(in srgb, var(--yorozu-confirm-danger-bg) 78%, white)`. `--yorozu-confirm-danger-focus-color` defaults to `--yorozu-confirm-danger-color`. `--yorozu-confirm-danger-focus-outline` defaults to `none`.

## Reduced motion in CSS

The reduced rules in `default.css` apply under `@media (prefers-reduced-motion: reduce)` and under `[data-reduced]`. Put `data-reduced` on the component or on any ancestor (`<html data-reduced>`) to follow an in-app Reduce motion toggle without reloading. Remove it to go back to the OS setting. Pair it with `setLevelSource(() => "med")` from `@yorozu/animations` for the scripted animations.

## Rendering the content in your own container

`createConfirmSession` paints into `[data-yorozu-confirm]`, which carries the tokens. A host that renders the confirm content itself (an island, a sheet) marks its container with `data-yorozu-confirm-scope`. The container then gets the same tokens, light by default, dark from `prefers-color-scheme`, and `data-theme="light|dark"` on it or an ancestor overrides both. The title, description, actions and danger button are styled by their own attributes (`data-yorozu-confirm-title`, `-desc`, `-actions`, `-danger`), so no wrapper is needed.

```html
<div class="my-island" data-yorozu-confirm-scope>
    <div data-yorozu-confirm-title>Delete chat?</div>
    <div data-yorozu-confirm-desc>This removes it from all your devices.</div>
    <div data-yorozu-confirm-actions><button data-yorozu-confirm-danger>Delete</button></div>
</div>
```

The scope declares tokens only. It sets no position, border or outline.

## Gap above the actions

`--yorozu-confirm-actions-margin` is the space above the actions row. It is read through `margin-block-start`, which takes one length, so the token holds a single length: `0.75rem` (12 px) by default. Until 1.1.68 the default was the shorthand `0.75rem 0 0`, which `margin-block-start` cannot use, so the gap was 0. A host that already set a single length (for example `6px`) is unaffected. `--yorozu-confirm-desc-margin` is read through the `margin` shorthand and still accepts up to four values.
