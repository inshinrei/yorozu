# @yorozu/io

Byte readers, writers, and frame codecs. `read` and `write` are namespaces.

Import the root entry unless a section names another export path. Signatures are the published TypeScript surface. A `=` default on a parameter is the default. Defaults applied in the function body are under Defaults.

## Exports

## `.`

```text
class BitReader implements SyncReadable {
    constructor(readable: SyncReadable)
    get isAligned(): boolean
    get bitPosition(): number
    align(): void
    readSync(bytes: number): Uint8Array
    readBits(size: number): number
    readBitsBig(size: number): bigint
    skipBits(size: number): void
}

class BufReader implements Readable {
    constructor(readable: Readable, size: number = DefaultBufSize)
    get bufferSize(): number
    get buffered(): number
    async read(into: Uint8Array): Promise<number>
}

class Bytes implements Readable, Writable, SyncReadable, SyncWritable {
    constructor(buf: Uint8Array)
    get capacity(): number
    get available(): number
    get written(): number
    static allocate(capacity: number = 1024 * 16): Bytes
    static from(data: Uint8Array): Bytes
    readSync(bytes: number): Uint8Array
    async read(into: Uint8Array): Promise<number>
    writeSync(size: number): Uint8Array
    disposeWriteSync(written?: number): void
    async write(bytes: Uint8Array): Promise<void>
    result(): Uint8Array
    reclaim(): void
    rewind(n: number): void
    reset(): void
}

interface Closable {
    close: NoneToVoidFunction
}

class DelimiterCodec implements FrameDecoder, FrameEncoder {
    constructor(
            readonly delimiter: Uint8Array,
            readonly options?: DelimiterCodecOptions | undefined,
        )
    decode(buf: Bytes, eof: boolean): Uint8Array | null
    encode(data: Uint8Array, into: SyncWritable): void
    reset(): void
}

interface DelimiterCodecOptions {
    strategy?: "keep" | "discard"
}

interface FrameDecoder<Frame = Uint8Array> {
    decode: (buf: Bytes, eof: boolean) => MaybePromise<Frame | null>
}

class FramedReader<Frame> {
    constructor(readable: Readable, decoder: FrameDecoder<Frame>, options?: FramedReaderOptions)
    async read(): Promise<Frame | null>
    [Symbol.asyncIterator](): AsyncIterator<Frame>
}

interface FramedReaderOptions {
    initialBufferSize?: number
    readChunkSize?: number
}

class FramedWriter<Frame = Uint8Array> {
    constructor(writable: Writable, encoder: FrameEncoder<Frame>, options?: FramedWriterOptions)
    async write(frame: Frame): Promise<void>
}

interface FramedWriterOptions {
    initialBufferSize?: number
}

interface FrameEncoder<Frame = Uint8Array> {
    encode: (frame: Frame, into: SyncWritable) => MaybePromise<void>
    reset: NoneToVoidFunction
}

function isByobCapableStream(stream: ReadableStream<Uint8Array>): boolean

class LengthDelimitedCodec implements FrameDecoder, FrameEncoder {
    constructor(options: LengthDelimitedCodecOptions)
    decode(buf: Bytes): Uint8Array | null
    encode(frame: Uint8Array, into: SyncWritable): void
    reset(): void
}

interface LengthDelimitedCodecOptions {
    read?: (r: Bytes) => number | null
    write?: (w: SyncWritable, n: number) => void
}

class PartialReadError extends Error {
    constructor(
            readonly part: Uint8Array,
            expectedLength: number,
        )
}

namespace read {
    namespace async {
        async function exactly(
            readable: Readable,
            length: number | Uint8Array,
            onEof: "error" | "truncate" = "error",
        ): Promise<Uint8Array>
        async function untilEnd(readable: Readable, chunkSize: number = 1024 * 16): Promise<Uint8Array>
    }
    function cUtf8String(readable: SyncReadable): string
    function exactly(readable: SyncReadable, length: number): Uint8Array
    function float32be(readable: SyncReadable | Uint8Array): number
    function float32le(readable: SyncReadable | Uint8Array): number
    function float64be(readable: SyncReadable | Uint8Array): number
    function float64le(readable: SyncReadable | Uint8Array): number
    function int16be(readable: SyncReadable | Uint8Array): number
    function int16le(readable: SyncReadable | Uint8Array): number
    function int24be(readable: SyncReadable | Uint8Array): number
    function int24le(readable: SyncReadable | Uint8Array): number
    function int32be(readable: SyncReadable | Uint8Array): number
    function int32le(readable: SyncReadable | Uint8Array): number
    function int64be(readable: SyncReadable | Uint8Array): bigint
    function int64le(readable: SyncReadable | Uint8Array): bigint
    function int8(readable: SyncReadable | Uint8Array): number
    function intbe(readable: SyncReadable | Uint8Array, size: number): bigint
    function intle(readable: SyncReadable | Uint8Array, size: number): bigint
    function lengthPrefixed(readLength: (readable: SyncReadable) => number, readable: SyncReadable): Uint8Array
    function rawString(readable: SyncReadable | Uint8Array, length: number): string
    function uint16be(readable: SyncReadable | Uint8Array): number
    function uint16le(readable: SyncReadable | Uint8Array): number
    function uint24be(readable: SyncReadable | Uint8Array): number
    function uint24le(readable: SyncReadable | Uint8Array): number
    function uint32be(readable: SyncReadable | Uint8Array): number
    function uint32le(readable: SyncReadable | Uint8Array): number
    function uint64be(readable: SyncReadable | Uint8Array): bigint
    function uint64le(readable: SyncReadable | Uint8Array): bigint
    function uint8(readable: SyncReadable): number
    function uintbe(readable: SyncReadable | Uint8Array, size: number): bigint
    function uintle(readable: SyncReadable | Uint8Array, size: number): bigint
    function untilCondition(readable: SyncReadable, condition: (byte: number) => boolean): Uint8Array
    function untilEnd(readable: SyncReadable, chunkSize = 1024): Uint8Array
    function untilZero(readable: SyncReadable): Uint8Array
    function utf16beString(readable: SyncReadable | Uint8Array, byteLength: number): string
    function utf16leString(readable: SyncReadable | Uint8Array, byteLength: number): string
    function utfString(readable: SyncReadable, length: number): string
}

interface Readable {
    read: (into: Uint8Array) => Promise<number>
}

class ReaderWithFinal implements Readable {
    constructor(readable: Readable, options?: { internalBufferSize?: number })
    async readWithFinal(into: Uint8Array): Promise<ReaderWithFinalResult>
    async read(into: Uint8Array): Promise<number>
}

interface ReaderWithFinalResult {
    readonly nread: number
    readonly final: boolean
}

function reverse8Bits(byte: number): number

function reverseBits(value: number, size: number): number

function reverseBitsAll(buf: Uint8Array): void

function reverseBitsBig(value: bigint, size: number | bigint): bigint

interface SyncReadable {
    readSync: (bytes: number) => Uint8Array
}

interface SyncWritable {
    writeSync: (bytes: number) => Uint8Array
    disposeWriteSync: (written?: number) => void
}

function webReadableToYoro(readable: ReadableStream<Uint8Array>): Readable & Closable

function webWritableToYoro(writable: WritableStream<Uint8Array>): Writable & Closable

interface Writable {
    write: (bytes: Uint8Array) => Promise<void>
}

namespace write {
    function bytes(writable: SyncWritable, bytes: Uint8Array): void
    function bytesReversed(writable: SyncWritable, bytes: Uint8Array): void
    function cUtf8String(writable: SyncWritable, str: string): void
    function float32be(writable: SyncWritable | Uint8Array, value: number): void
    function float32le(writable: SyncWritable | Uint8Array, value: number): void
    function float64be(writable: SyncWritable | Uint8Array, value: number): void
    function float64le(writable: SyncWritable | Uint8Array, value: number): void
    function int16be(writable: SyncWritable | Uint8Array, value: number, noAssert = false): void
    function int16le(writable: SyncWritable | Uint8Array, value: number, noAssert = false): void
    function int24be(writable: SyncWritable | Uint8Array, value: number, noAssert = false): void
    function int24le(writable: SyncWritable | Uint8Array, value: number, noAssert = false): void
    function int32be(writable: SyncWritable | Uint8Array, value: number, noAssert = false): void
    function int32le(writable: SyncWritable | Uint8Array, value: number, noAssert = false): void
    function int64be(writable: SyncWritable | Uint8Array, value: bigint, noAssert = false): void
    function int64le(writable: SyncWritable | Uint8Array, value: bigint, noAssert = false): void
    function int8(writable: SyncWritable | Uint8Array, value: number, noAssert = false): void
    function intbe(writable: SyncWritable | Uint8Array, size: number, value: bigint, noAssert = false): void
    function intle(writable: SyncWritable | Uint8Array, size: number, value: bigint, noAssert = false): void
    async function pipe(into: Writable, readable: Readable): Promise<void>
    function rawString(writable: SyncWritable, str: string): void
    function uint16be(writable: SyncWritable | Uint8Array, value: number, noAssert = false): void
    function uint16le(writable: SyncWritable | Uint8Array, value: number, noAssert = false): void
    function uint24be(writable: SyncWritable | Uint8Array, value: number, noAssert = false): void
    function uint24le(writable: SyncWritable | Uint8Array, value: number, noAssert = false): void
    function uint32be(writable: SyncWritable | Uint8Array, value: number, noAssert = false): void
    function uint32le(writable: SyncWritable | Uint8Array, value: number, noAssert = false): void
    function uint64be(writable: SyncWritable | Uint8Array, value: bigint, noAssert = false): void
    function uint64le(writable: SyncWritable | Uint8Array, value: bigint, noAssert = false): void
    function uint8(writable: SyncWritable | Uint8Array, value: number, noAssert = false): void
    function uintbe(writable: SyncWritable | Uint8Array, size: number, value: bigint, noAssert = false): void
    function uintle(writable: SyncWritable | Uint8Array, size: number, value: bigint, noAssert = false): void
    function utf16beString(writable: SyncWritable, str: string): void
    function utf16leString(writable: SyncWritable, str: string): void
    function utf8String(writable: SyncWritable, str: string): void
}

function yoroReadableToWeb(readable: Readable): ReadableStream<Uint8Array>

function yoroSyncReadableToAsync(readable: SyncReadable): Readable

function yoroSyncWritableToAsync(sync: SyncWritable): Writable

function yoroWritableToWeb(writable: Writable): WritableStream<Uint8Array>

```


## Defaults

- `BufReader` buffer size defaults to 4096 (`DefaultBufSize` in the implementation).
- `Bytes.allocate(capacity = 16384)`.
- `read` / `write` number helpers take `noAssert = false` where the signature says so.
- `DelimiterCodec` `strategy` defaults to the signature (`"discard"` when omitted on the options object, see `DelimiterCodecOptions`).

No reduced-motion API.

## Rules

- Do `disposeWriteSync(written)` after `writeSync` if you did not fill the whole slice.
- Do `close` a `Closable` reader when the producer is finished.
- Don't mix `readSync` on an async `Readable` that has no sync path. `SyncReadable` is the sync contract.

## Examples

```ts
import { Bytes, write } from "@yorozu/io"

let bytes = Bytes.allocate(8)
let slice = bytes.writeSync(2)
write.uint8(slice, 1)
write.uint8(slice.subarray(1), 2)
bytes.disposeWriteSync(2)
void bytes.result()
```

### read

```ts
import { Bytes, read } from "@yorozu/io"

let bytes = Bytes.from(Uint8Array.of(7))
let n = read.uint8(bytes)
void n
```
