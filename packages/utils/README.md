# @yorozu/utils

## Email extract

`extractEmails` finds addresses in text, CSV, TSV, vCard, HTML, JSON, and mail headers. Duplicates collapse to one row. A display name is kept when the source has one.

```ts
import { extractEmails, extractEmailsFromClipboard, extractEmailsFromString, readClipboardSource } from "@yorozu/utils"

let sync = extractEmailsFromString("Ada <ada@example.com>, bob@example.com")
let fromFile = await extractEmails(file, { fileName: file.name, limit: 20000 })
```

`extractEmailsFromString` is the synchronous call for a string already in memory. `extractEmails` also accepts a `Blob`, `Uint8Array`, `ArrayBuffer`, or `ReadableStream<Uint8Array>`. It reports `onProgress`, stops on `signal`, and refuses input over `maxBytes` (default 64 MB). The error is `EmailExtractError` with code `too-large`, `binary`, or `unsupported-format`.

`template` defaults to `"standard"`. `"rfc"` and `"unicode"` widen the local part. A string such as `"*@example.com"`, a list of those patterns, or `{ domains, patterns, exclude, test }` keeps matching addresses and counts the rest as `filtered`.

Call `readClipboardSource` and `extractEmailsFromClipboard` from the `paste` handler, before the event ends. The pick is a text file, then `text/plain` that contains `@`, then `text/html` that contains an address or `mailto:`. An image, PDF, zip, or spreadsheet yields to text or HTML that contains an address. A text file still wins over accompanying text.

```ts
function onPaste(event: ClipboardEvent): void {
    let picked = readClipboardSource(event.clipboardData)
    if (picked.kind === "empty") return
    event.preventDefault()
    void extractEmailsFromClipboard(event.clipboardData).then(showResult)
}
```
