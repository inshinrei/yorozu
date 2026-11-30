# @yorozu/context-menu

Pointer-menu placement, keyboard, and session. Import `@yorozu/context-menu/default.css` for the layout. Tokens are set on `[data-yorozu-menu]`.

## Keyboard focus

Hover paints `--yorozu-menu-item-hover`. `:focus-visible` paints `--yorozu-menu-item-focus` and sets the text to `--yorozu-menu-item-focus-color`. Leave them unset and the fill follows `--yorozu-menu-item-hover` and the text follows `--yorozu-menu-color`.

```css
[data-yorozu-menu] {
    --yorozu-menu-item-hover: #00000014;
    --yorozu-menu-item-focus: #1a73e8;
    --yorozu-menu-item-focus-color: #ffffff;
    --yorozu-menu-item-focus-outline: 2px solid CanvasText;
}
```

The press scale token is `--yorozu-menu-item-active-scale` (0.98). Under `prefers-reduced-motion: reduce` the press transform is `scale(1)`. Hover and focus fills do not transition. Default styles draw no focus outline. Focus shows as that fill. `--yorozu-menu-item-focus-outline` is not declared in `tokens.css`. The `:focus-visible` rule is `outline: var(--yorozu-menu-item-focus-outline, none)`. Set it on `[data-yorozu-menu]` to opt into a ring. Destructive items use that same outline. Under `forced-colors: active`, a `:focus-visible` item keeps a 2px `CanvasText` outline.

A `.destructive` item paints `--yorozu-menu-destructive-hover` on hover. On `:focus-visible` it paints `--yorozu-menu-destructive-focus` and sets the text to `--yorozu-menu-destructive-focus-color`. Leave them unset and the hover fill follows `--yorozu-menu-item-hover`, the focus fill follows `--yorozu-menu-item-focus`, and the text stays `--yorozu-menu-destructive`.

```css
[data-yorozu-menu] {
    --yorozu-menu-destructive-hover: #fdecea;
    --yorozu-menu-destructive-focus: #c62828;
    --yorozu-menu-destructive-focus-color: #ffffff;
}
```
