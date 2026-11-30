# @yorozu/confirm-tooltip

Pointer-anchored confirm session. You own the panel markup.

Import `@yorozu/confirm-tooltip/tokens.css` for the variables. Import `@yorozu/confirm-tooltip/default.css` for the layout.

## Danger button focus

The danger button keeps its fill and the browser focus ring. The focus fill is a static background in both motion settings. Forced colors add a `CanvasText` outline.

```css
[data-yorozu-confirm] {
    --yorozu-confirm-danger-focus-bg: rgba(0, 0, 0, 0.12);
    --yorozu-confirm-danger-focus-color: #ffffff;
}
```

`--yorozu-confirm-danger-focus-bg` defaults to `--yorozu-confirm-danger-bg`. `--yorozu-confirm-danger-focus-color` defaults to `--yorozu-confirm-danger-color`.
