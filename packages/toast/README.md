# @yorozu/toast

Framework-agnostic toast session. You own the DOM. `attachToastRoot` paints a `createToastSession` into a host node.

Import `@yorozu/toast/tokens.css`. Import `@yorozu/toast/default.css` when you want the layout rules.

## Action and close buttons

Undo, Retry, and close show focus as a fill. Default styles draw no focus outline. Set `--yorozu-toast-action-focus-outline` to opt into a ring. The fill is a static background in both motion settings. Forced-colors mode keeps a `CanvasText` outline.

```css
[data-yorozu-toast] {
    --yorozu-toast-action-decoration: none;
    --yorozu-toast-action-focus-bg: rgba(0, 0, 0, 0.16);
    --yorozu-toast-action-focus-color: inherit;
    --yorozu-toast-action-focus-outline: 2px solid currentColor;
}
```

`--yorozu-toast-action-decoration` defaults to `underline`. `--yorozu-toast-action-focus-bg` defaults to `rgba(0, 0, 0, 0.08)`, and to `rgba(255, 255, 255, 0.12)` under `prefers-color-scheme: dark`. `--yorozu-toast-action-focus-color` defaults to `initial`, so the action keeps `inherit` and the close button keeps `--yorozu-toast-close-color`. `--yorozu-toast-action-focus-outline` defaults to `none`. Toast colour, background, shadow, and the close colour follow `prefers-color-scheme`. `[data-theme="dark"]` and `[data-theme="light"]` on the toast or an ancestor win over the OS.

## Optional close button

`attachToastRoot(session, root, { closeButton: false })` paints no "×". The toast gets `data-no-close` and drops the close gutter. Padding then comes from `--yorozu-toast-padding` alone. The default token is `1rem 1.25rem`, so both inline sides match. A host that kept the trailing inset in `--yorozu-toast-close-gutter` sets `padding-inline-end` on `[data-yorozu-toast]` after the package CSS. `--yorozu-toast-padding` is the physical `padding` shorthand. In that shorthand the inline end is the right side in ltr and the left side in rtl. A function `(record) => boolean` decides per toast. The default is `true`. Dismissal by timer, `session.dismiss(id)` and the action button still work.

## Filled action

The action is a plain button that inherits the text colour. Set these to make it a pill. The defaults reproduce the old look (no fill, no padding, no hover fill). Focus is a fill. Set `--yorozu-toast-action-hover-bg` when hover should fill. An unset hover token leaves a host background in place. There is no border and no outline outside forced-colors.

```css
[data-yorozu-toast] {
    --yorozu-toast-action-decoration: none;
    --yorozu-toast-action-bg: rgba(0, 0, 0, 0.06);
    --yorozu-toast-action-hover-bg: rgba(0, 0, 0, 0.12);
    --yorozu-toast-action-radius: 999px;
    --yorozu-toast-action-padding: 0 0.75rem;
    --yorozu-toast-action-min-block: 1.75rem;
    --yorozu-toast-action-size: 0.8125rem;
    --yorozu-toast-action-weight: 600;
}
```

`--yorozu-toast-action-size` and `--yorozu-toast-action-weight` are read with an `inherit` fallback, so tokens.css does not declare them (a custom property set to `inherit` would inherit the custom property, not the font).

## Motion

`attachToastRoot` takes `level` and `prefersReducedMotion`.

`level` wins when both are set. When only `prefersReducedMotion` is set, `true` selects `"med"`. `false` selects `"high"`. When both are omitted, the toast uses `defaultLevel` from `@yorozu/animations`. That reads `setLevelSource` first. A null source, a null return, or any other non-level return follows the OS `prefers-reduced-motion` setting.

## Track a send

`track(session, opts)` runs `apply` immediately. Pass `success` to show that toast. Pass `store` from `createOptimisticStore` and `send` to keep the optimistic change when the send fails. The error toast then offers Retry. Retry calls `send` again. A failed retry stores the new error on the failed entry, and the toast shows that error.

```ts
track(session, {
    kind: "item.rename",
    store,
    apply: () => {
        item.title = "New"
    },
    send: () => api.rename(item.id, "New"),
    success: "Renamed",
    error: (err, what) => (err instanceof Error ? err.message : what),
})
```

## Undo

Pass `undo` to add an Undo action on the success toast.

Undo during an in-flight send drops a later failure. The failed entry is not registered. The Undo button dismisses the success toast. Undo does not send an inverse if that send succeeds. The server keeps the change after the client has undone it. Send the inverse from `undo`. When the inverse must reach the server, make it a tracked action.

```ts
track(session, {
    kind: "item.pin",
    store,
    apply: () => {
        item.pinned = true
    },
    send: () => api.pin(item.id),
    success: "Pinned",
    undo: () => {
        track(session, {
            kind: "item.unpin",
            store,
            apply: () => {
                item.pinned = false
            },
            send: () => api.unpin(item.id),
            success: "Unpinned",
        })
    },
})
```

## Reduced motion in CSS

The reduced rules in `default.css` apply under `@media (prefers-reduced-motion: reduce)` and under `[data-reduced]`. Put `data-reduced` on the component or on any ancestor (`<html data-reduced>`) to follow an in-app Reduce motion toggle without reloading. Remove it to go back to the OS setting. Pair it with `setLevelSource(() => "med")` from `@yorozu/animations` for the scripted animations.
