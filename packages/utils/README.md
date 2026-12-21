# @yorozu/utils

Shared helpers.

## Install

```bash
pnpm add @yorozu/utils
```

## Email extract

`extractEmails` finds addresses in text, CSV, TSV, vCard, HTML, JSON, and mail headers. Duplicates collapse to one row. A display name is kept when the source has one.

```ts
import { createEmailExtractor, extractEmails, extractEmailsFromClipboard, extractEmailsFromString, readClipboardSource } from "@yorozu/utils"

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

`createEmailExtractor(options?: ExtractEmailsOptions, meta?: ExtractorMeta)` scans decoded text in chunks. Both arguments default to `{}`. `push(chunk: string)` returns the addresses new in that call. `finish()` flushes the tail and returns the same addresses as one string. Call `finish` once: `push` after `finish`, or a second `finish`, throws. `limit` defaults to 100000 and `maxInvalid` to 200. `open` stays true at `limit` and becomes false when the next new address is dropped. Omit `format`, or pass `"auto"`, and `format` stays null until 4096 characters have arrived. `push` returns `[]` before that. `finish` on that short buffer detects from the text it has. `stats.encoding` is `meta.encoding` or `"utf-16"`. `stats.bytes` is `meta.bytes` or twice the number of characters pushed. `signal`, `onProgress`, `maxBytes`, `chunkSize`, and `encoding` belong to `extractEmails`. Pass the encoding on `meta`.

```ts
let ex = createEmailExtractor({ format: "txt", limit: 1000 })
ex.push("Ada <ada@example.com>")
let result = ex.finish()
```

`sniffBytes(head: Uint8Array, fallbackEncoding = "utf-8")` classifies the leading bytes. Text is `{ kind: "text", encoding, bom }`. A BOM selects `"utf-8"`, `"utf-16le"`, or `"utf-16be"`. A UTF-16 zero pattern selects `"utf-16le"` or `"utf-16be"`. Other text uses `fallbackEncoding`. Binary is `{ kind: "binary", detected }` where `detected` is `"xlsx"`, `"zip"`, `"pdf"`, `"image"`, `"gzip"`, `"xls"`, or `"binary"`.

`detectFormat(head: string, fileName?: string, mime?: string)` returns `"txt"`, `"csv"`, `"tsv"`, `"vcf"`, `"json"`, `"html"`, or `"eml"`. The file extension wins, then a known MIME type other than `text/plain`, then the first decoded characters.

`guessDelimiter(head: string)` returns `","`, `";"`, `"\t"`, `"|"`, or null. It counts comma, semicolon, tab, and pipe outside quotes, and it needs at least two lines. A delimiter wins when the first line has it and at least 60% of the lines share that count. Prose returns null.
