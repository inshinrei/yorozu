# @yorozu/toast

Framework-agnostic toast session. You own the DOM. `attachToastRoot` paints a `createToastSession` into a host node.

Import `@yorozu/toast/tokens.css`. Import `@yorozu/toast/default.css` when you want the layout rules.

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

Undo during an in-flight send drops a later failure. The failed entry is not registered, and the success toast stays. Undo does not send an inverse if that send succeeds. The server keeps the change after the client has undone it. Send the inverse from `undo`. When the inverse must reach the server, make it a tracked action.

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
