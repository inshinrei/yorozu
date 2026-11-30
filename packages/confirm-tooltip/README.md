# @yorozu/confirm-tooltip

Pointer-anchored confirm session. You own the panel markup.

Import `@yorozu/confirm-tooltip/tokens.css` for the variables. Import `@yorozu/confirm-tooltip/default.css` for the layout.

## Danger button focus

The danger button darkens on keyboard focus. Default styles draw no focus outline. Focus shows as that fill. Set `--yorozu-confirm-danger-focus-outline` to opt into a ring. The fill is a static background in both motion settings. Forced-colors mode keeps a `CanvasText` outline.

```css
[data-yorozu-confirm] {
    --yorozu-confirm-danger-focus-bg: #ff3b30;
    --yorozu-confirm-danger-focus-color: #ffffff;
    --yorozu-confirm-danger-focus-outline: 2px solid CanvasText;
}
```

`--yorozu-confirm-danger-focus-bg` defaults to `color-mix(in srgb, var(--yorozu-confirm-danger-bg) 80%, black)`. `--yorozu-confirm-danger-focus-color` defaults to `--yorozu-confirm-danger-color`. `--yorozu-confirm-danger-focus-outline` defaults to `none`.
