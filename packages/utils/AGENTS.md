# @yorozu/utils

Shared helpers. Flat exports plus namespaces `typed`, `u8`, `base64`, `hex`, `utf8`, `timers`, `compress`, `decompress`.

Import the root entry unless a section names another export path. Signatures are the published TypeScript surface. A `=` default on a parameter is the default. Defaults applied in the function body are under Defaults.

## Exports

## `.`

```text
function abs(a: bigint): bigint

function adler32(data: Uint8Array, seed = 1): number

class Adler32 {
    constructor(seed = 1)
    update(data: Uint8Array): this
    digest(): number
}

class AggregateError<T> extends Error {
    constructor(readonly errors: Array<ErrorInfo<T>>)
}

type AnyFunction = (...args: any[]) => any

type AnyToNever<T> = any extends T ? never : T

type AnyToVoidFunction = (...args: any[]) => void

function asNonNull<T>(
    value: null extends T ? T : undefined extends T ? T : Brand<"type is not nullable", "TypeError">,
): Exclude<T, null | undefined>

function assert(condition: boolean, message?: unknown): asserts condition

function assertEndsWith<S extends string>(str: string, suffix: S): asserts str is `${string}${S}`

function assertHashKey<Obj extends object, Key extends string>(
    obj: Obj,
    key: Key,
): asserts obj is Obj & Record<Key, unknown>

function assertMatches(str: string, regex: RegExp): RegExpMatchArray

function assertNotNull<T>(value: T): asserts value is Exclude<T, null | undefined>

function assertsEndsWith<S extends string>(str: string, suffix: S): asserts str is `${string}${S}`

function assertStartsWith<P extends string>(str: string, prefix: P): asserts str is `${P}${string}`

class AsyncInterval {
    constructor(handler: (abortSignal: AbortSignal) => Promise<void>, interval: number)
    start(after: number = this._interval): void
    startNow(): void
    stop(): void
    onError(handler: (err: unknown) => void): void
}

class AsyncLock {
    async acquire(): Promise<void>
    release(): void
    with<T>(func: () => Promise<T>): Promise<T>
}

async function asyncPool<T>(
    iterable: Iterable<T> | AsyncIterable<T>,
    executor: (item: T, index: number) => MaybePromise<T | void>,
    options: AsyncPoolOptions<T> = {},
): Promise<void>

interface AsyncPoolOptions<T> {
    limit?: number
    signal?: AbortSignal
    onErrorStrategy?: (item: T, index: number, error: unknown) => MaybePromise<"ignore" | "collect" | "throw">
}

class AsyncQueue<T> {
    readonly queue: Deque<T>
    readonly maxSize: number | undefined
    constructor(from?: ArrayLike<T> | Deque<T>, maxSize?: number)
    get length(): number
    get isFull(): boolean
    get remainingCapacity(): number
    get ended(): boolean
    async enqueue(item: T): Promise<void>
    tryEnqueue(item: T): boolean
    end(): void
    peek(): T | undefined
    next(): T | undefined
    async nextOrWait(): Promise<T | undefined>
    [Symbol.asyncIterator](): AsyncIterableIterator<T>
}

class AsyncResource<T> {
    readonly onUpdated: Emitter<AsyncResourceContext<T>> = new Emitter()
    constructor(readonly options: AsyncResourceOptions<T>)
    get isStale(): boolean
    setData(data: T, expiresIn: number): void
    async update(force = false): Promise<void>
    async get(): Promise<T | null>
    getCached(): T | null
    destroy(): void
}

interface AsyncResourceContext<T> {
    readonly current: T | null
    readonly currentFetchedAt: number
    readonly currentExpiresAt: number
    readonly isBackground: boolean
    readonly abort: AbortSignal | null
}

interface AsyncResourceOptions<T> {
    autoReload?: boolean
    autoReloadAfter?: number
    /** @deprecated Use `autoReloadAfter`. */
    authReloadAfter?: number
    swr?: boolean
    swrValidator?: (ctx: AsyncResourceContext<T>) => boolean
    fetcher: (ctx: AsyncResourceContext<T>) => Promise<{ data: T; expiresIn: number }>
    onError?: (err: unknown, ctx: AsyncResourceContext<T>) => void
}

namespace base64 {
    function decode(data: string, url: boolean = false): Uint8Array
    function decodedLength(n: number): number
    function encode(bytes: Uint8Array, url: boolean = false): string
    function encodedLength(n: number): number
    const encodeLookup: Map<number, number> = new Map<number, number>()
    const lookup: Map<number, number> = new Map<number, number>()
}

function bitLength(n: bigint): number

type BitmapPri = "visible" | "preload"

type BitmapWorkJob = {
    id: string
    pri: BitmapPri
    source: Blob | ImageBitmapSource
    run?: (ctx: { signal: AbortSignal; bitmap: ImageBitmap }) => Promise<void>
}

type BitmapWorkQueue = {
    enqueue(job: BitmapWorkJob): boolean
    cancel(id: string): boolean
    pause(): void
    resume(): void
    readonly stats: BitmapWorkQueueStats
}

type BitmapWorkQueueOptions = {
    concurrency?: number
    idle?: boolean
    onError?: (error: Error, id: string) => void
}

type BitmapWorkQueueStats = {
    active: number
    queued: number
}

type Brand<T, Name extends string> = T & { [brand]: Name }

class ChecksumMismatchError extends FlateError {
    constructor(options?: ErrorOptions)
}

function clearUndefinedInPlace<T extends object>(obj: T): void

type ComposedMiddleware<C, R = void> = (ctx: C) => Promise<R>

function composeMiddlewares<C, R = void>(
    middlewares: Array<Middleware<C, R>>,
    final: ComposedMiddleware<C, R>,
): ComposedMiddleware<C, R>
function composeMiddlewares<C, R = void>(middlewares: Array<Middleware<C, R>>): Middleware<C, R>
function composeMiddlewares<C, R = void>(
    middlewares: Array<Middleware<C, R>>,
    final?: ComposedMiddleware<C, R>,
): Middleware<C, R>

namespace compress {
    function deflate(data: Uint8Array, options: CompressOptions = {}): Uint8Array
    class Deflate {
        constructor(options: CompressOptions = {})
        push(chunk: Uint8Array, final?: boolean): Uint8Array
        flush(sync?: boolean): Uint8Array
    }
    function gzip(data: Uint8Array, options: GzipCompressOptions = {}): Uint8Array
    class Gzip {
        constructor(options: GzipCompressOptions = {})
        push(chunk: Uint8Array, final?: boolean): Uint8Array
        flush(sync?: boolean): Uint8Array
    }
    function zlib(data: Uint8Array, options: CompressOptions = {}): Uint8Array
    class Zlib {
        constructor(options: CompressOptions = {})
        push(chunk: Uint8Array, final?: boolean): Uint8Array
        flush(sync?: boolean): Uint8Array
    }
}

interface CompressOptions {
    level?: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9
    mem?: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12
    dictionary?: Uint8Array
}

class ConditionVariable {
    wait(): Promise<void>
    notify(): void
}

function crc32(data: Uint8Array, seed = 0): number

class Crc32 {
    constructor(seed = 0)
    update(data: Uint8Array): this
    digest(): number
}

function createBitmapWorkQueue(opts?: BitmapWorkQueueOptions): BitmapWorkQueue

function createPriorityWorkQueue(opts?: PriorityWorkQueueOptions): PriorityWorkQueue

class CustomMap<ExternalKey, InternalKey, V> implements Map<ExternalKey, V> {
    readonly clear: Map<ExternalKey, V>["clear"]
    constructor(
            externalToInternal: (key: ExternalKey) => InternalKey,
            internalToExternal: (key: InternalKey) => ExternalKey,
        )
    get size(): number
    get [Symbol.toStringTag](): string
    getInternalMap(): Map<InternalKey, V>
    delete(key: ExternalKey): boolean
    forEach(cb: (value: V, key: ExternalKey, map: Map<ExternalKey, V>) => void, thisArg?: any): void
    get(key: ExternalKey): V | undefined
    has(key: ExternalKey): boolean
    set(key: ExternalKey, value: V): this
    getOrInsert(key: ExternalKey, value: V): ReturnType<Map<ExternalKey, V>["getOrInsert"]>
    getOrInsertComputed(
            key: ExternalKey,
            callback: (key: ExternalKey) => V,
        ): ReturnType<Map<ExternalKey, V>["getOrInsertComputed"]>
    entries(): ReturnType<Map<ExternalKey, V>["entries"]>
    keys(): ReturnType<Map<ExternalKey, V>["keys"]>
    values(): ReturnType<Map<ExternalKey, V>["values"]>
    [Symbol.iterator](): ReturnType<Map<ExternalKey, V>["entries"]>
}

class CustomSet<ExternalKey, InternalKey> implements Set<ExternalKey> {
    readonly clear: Set<ExternalKey>["clear"]
    constructor(
            externalToInternal: (key: ExternalKey) => InternalKey,
            internalToExternal: (key: InternalKey) => ExternalKey,
        )
    get size(): number
    get [Symbol.toStringTag](): string
    add(value: ExternalKey): this
    delete(value: ExternalKey): boolean
    forEach(cb: (value: ExternalKey, value2: ExternalKey, set: Set<ExternalKey>) => void, thisArg?: any): void
    has(value: ExternalKey): boolean
    entries(): ReturnType<Set<ExternalKey>["entries"]>
    keys(): ReturnType<Set<ExternalKey>["keys"]>
    values(): ReturnType<Set<ExternalKey>["values"]>
    union<U>(other: Set<U>): Set<ExternalKey | U>
    intersection<U>(other: Set<U>): Set<ExternalKey & U>
    difference<U>(other: ReadonlySetLike<ExternalKey & U>): Set<ExternalKey>
    symmetricDifference<U>(other: Set<U>): Set<ExternalKey | U>
    isSubsetOf(other: ReadonlySetLike<ExternalKey>): boolean
    isSupersetOf(other: Set<ExternalKey>): boolean
    isDisjointFrom(other: Set<ExternalKey>): boolean
    [Symbol.iterator](): ReturnType<Set<ExternalKey>["keys"]>
    getInternalSet(): Set<InternalKey>
}

namespace decompress {
    function auto(data: Uint8Array, options?: DecompressOptions): Uint8Array
    function deflate(data: Uint8Array, options?: DecompressOptions): Uint8Array
    class Deflate {
        constructor(options?: DecompressOptions)
        push(chunk: Uint8Array, final?: boolean): Uint8Array
    }
    function gzip(data: Uint8Array, options?: DecompressOptions): Uint8Array
    class Gzip {
        constructor(options?: DecompressOptions)
        push(chunk: Uint8Array, final?: boolean): Uint8Array
    }
    function zlib(data: Uint8Array, options?: DecompressOptions): Uint8Array
    class Zlib {
        constructor(options?: DecompressOptions)
        push(chunk: Uint8Array, final?: boolean): Uint8Array
    }
}

interface DecompressOptions {
    dictionary?: Uint8Array
    out?: Uint8Array
    check?: boolean
}

function deepMerge<T extends object = object>(into: T, from: MaybeArray<T>, options?: DeepMergeOptions): T
function deepMerge<T extends object = object, S extends object = T>(
    into: T,
    from: MaybeArray<S>,
    options?: DeepMergeOptions,
): DeepMerge<T, S>
function deepMerge<T extends object = object, S extends object = T>(
    into: T,
    from: MaybeArray<T>,
    options: DeepMergeOptions = {},
): DeepMerge<T, S>

type DeepMerge<F, S> = MergeInsertions<{
    [K in keyof F | keyof S]: K extends keyof S & keyof F
        ? DeepMerge<F[K], S[K]>
        : K extends keyof S
          ? S[K]
          : K extends keyof F
            ? F[K]
            : never
}>

interface DeepMergeOptions {
    undefined?: "replace" | "ignore"
    properties?: "replace" | "ignore"
    arrays?: "replace" | "ignore" | "merge"
    objects?: "replace" | "ignore" | "merge"
}

class Deferred<T = void> {
    readonly resolve!: (value: T) => void
    readonly reject!: (reason: unknown) => void
    readonly promise: Promise<T>
    constructor()
}

class DeferredTracked<T = void> {
    readonly promise: Promise<T>
    readonly status: { type: "pending" } | { type: "fulfilled"; value: T } | { type: "rejected"; reason: unknown }
    constructor()
    get result(): T | undefined
    get error(): unknown | undefined
    resolve(value: T): void
    reject(reason: unknown): void
}

class Deque<T> {
    constructor(array?: ArrayLike<T>, options: DequeOptions = {})
    get length(): number
    isEmpty(): boolean
    at(index: number): T | undefined
    peekFront(): T | undefined
    peekBack(): T | undefined
    pushFront(item: T): number
    pushBack(item: T): number
    popFront(): T | undefined
    popBack(): T | undefined
    removeOne(idx: number): T | undefined
    removeBy(predicate: (item: T) => boolean): void
    clear(): void
    indexOf(item: T): number
    findIndex(predicate: (item: T) => boolean): number
    find(predicate: (item: T) => boolean): T | undefined
    includes(item: T): boolean
    toArray(): Array<T>
    [Symbol.iterator](): Iterator<T>
}

interface DequeOptions {
    capacity?: number
}

class Emitter<T> {
    get length(): number
    add(listener: (value: T) => void): void
    forwardTo(emitter: Emitter<T>): void
    remove(listener: (value: T) => void): void
    emit(value: T): void
    once(listener: (value: T) => void): void
    listeners(): readonly ((value: T) => void)[]
    clear(): void
}

function enumerate<T>(iterable: Iterable<T>): IterableIterator<[number, T]>

function euclideanGcd(a: bigint, b: bigint): bigint

class FlateError extends Error {
    constructor(message: string, options?: ErrorOptions)
}

function fromBytes(buffer: Uint8Array, le = false): bigint

interface GzipCompressOptions extends CompressOptions {
    mtime?: Date | string | number
    filename?: string
}

namespace hex {
    function decode(data: string): Uint8Array
    function decodedLength(n: number): number
    function encode(buf: Uint8Array): string
    function encodedLength(n: number): number
}

type IdleDeadline = {
    didTimeout: boolean
    timeRemaining(): number
}

type IdleHandle = {
    cancel(): void
}

type IdleScheduler = (fn: (deadline: IdleDeadline) => void, opts?: { timeout?: number }) => number

class InvalidBlockTypeError extends FlateError {
    constructor(options?: ErrorOptions)
}

class InvalidDistanceError extends FlateError {
    constructor(options?: ErrorOptions)
}

class InvalidHeaderError extends FlateError {
    constructor(message = "Invalid compressed stream header.", options?: ErrorOptions)
}

class InvalidLengthLiteralError extends FlateError {
    constructor(options?: ErrorOptions)
}

const isBigInt = (val: any): val is bigint => typeof val === "bigint"

const isBoolean = (val: any): val is boolean => typeof val === "boolean"

const isFalsy = <T>(val: T): val is Exclude<T, Truthy<T>> => !val

const isFunction = (val: any): val is AnyFunction => typeof val === "function"

const isNotNull = <T>(val: T): val is Exclude<T, null> => val !== null

const isNotUndefined = <T>(val: T): val is Exclude<T, undefined> => val !== undefined

const isNumber = (val: any): val is number => typeof val === "number"

const isObject = (val: any): val is object => typeof val === "object" && val !== null

const isString = (val: unknown): val is string => typeof val === "string"

const isSymbol = (val: any): val is symbol => typeof val === "symbol"

const isTruthy = <T>(val: T): val is Truthy<T> => Boolean(val)

type LastOfUnion<U> = UnionToIntersection<U extends any ? () => U : never> extends () => infer R ? R : never

class LruMap<K, V> {
    constructor(capacity: number, MapImpl: new () => Map<K, V> = Map)
    get size(): number
    get(key: K): V | undefined
    has(key: K): boolean
    set(key: K, value: V): void
    delete(key: K): void
    clear(): void
    *[Symbol.iterator](): IterableIterator<[K, V]>
    entries(): IterableIterator<[K, V]>
    keys(): IterableIterator<K>
    values(): IterableIterator<V>
}

class LruSet<T> {
    constructor(capacity: number, SetImpl: new () => Set<T> = Set)
    get size(): number
    add(value: T): void
    has(value: T): boolean
    delete(value: T): boolean
    clear(): void
    *[Symbol.iterator](): IterableIterator<T>
    toArray(): Array<T>
}

function max(...args: Array<bigint>): bigint

function max2(a: bigint, b: bigint): bigint

type MaybeArray<T> = Array<T> | T

type MaybePromise<T> = Promise<T> | T

type MergeInsertions<T> = T extends object ? { [K in keyof T]: MergeInsertions<T[K]> } : T

type Middleware<C, R = void> = (ctx: C, next: (ctx: C) => Promise<R>) => Promise<R>

function min(...args: Array<bigint>): bigint

function min2(a: bigint, b: bigint): bigint

function modInv(a: bigint, n: bigint): bigint

function modPowBinary(base: bigint, exp: bigint, mod: bigint): bigint

type NoneToVoidFunction = () => void

function noop(): void

class NotImplementedError extends Error {
    constructor(message?:string, options: ErrorOptions = {})
}

function objectEntries<T extends object>(obj: T): Array<[keyof T, T[keyof T]]>

function objectKeys<T extends object>(
    obj: T,
): Array<`${keyof T & (string | number | boolean | null | undefined)}`>

async function parallelMap<T, R>(
    iterable: Iterable<T> | AsyncIterable<T>,
    executor: (item: T, index: number) => MaybePromise<R>,
    options: AsyncPoolOptions<T> = {},
): Promise<Array<R>>

type PriorityWorkJob = {
    id: string
    pri: WorkPri
    run: (ctx: { signal: AbortSignal }) => Promise<void>
}

type PriorityWorkQueue = {
    enqueue(job: PriorityWorkJob): boolean
    cancel(id: string): boolean
    cancelAll(): void
    pause(): void
    resume(): void
    isBusy(id: string): boolean
    isRunning(id: string): boolean
    get stats(): PriorityWorkQueueStats
}

type PriorityWorkQueueOptions = {
    concurrency?: number
    onError?: (error: Error, id: string) => void
}

type PriorityWorkQueueStats = {
    active: number
    queued: number
    maxActive: number
}

function requestIdle(fn: (deadline: IdleDeadline) => void, opts?: { timeout?: number }): IdleHandle

function sleep(ms: number, signal?: AbortSignal): Promise<void>

function splitOnce(str: string, separator: string): [string, string]

class StreamFinishedError extends FlateError {
    constructor(options?: ErrorOptions)
}

function throwNotImplemented(message?:string, options?: ErrorOptions) : never

function throwUnreachable(): never

namespace timers {
    const clearIntervalWrap = ((...args: Parameters<typeof clearInterval>) => clearInterval(...args)) as unknown as (
        timer?: Interval,
    ) => void
    const clearTimeoutWrap = ((...args: Parameters<typeof clearTimeout>) => clearTimeout(...args)) as unknown as (
        timer?: Timer,
    ) => void
    type Interval = Brand<object, "Interval">
    const setIntervalWrap = ((...args: Parameters<typeof setInterval>) => setInterval(...args)) as unknown as <
        T extends (...args: any[]) => any,
    >(
        fn: T,
        ms: number,
        ...args: Parameters<T>
    ) => Interval
    const setTimeoutWrap = ((...args: Parameters<typeof setTimeout>) => setTimeout(...args)) as unknown as <
        T extends (...args: any[]) => any,
    >(
        fn: T,
        ms: number,
        ...args: Parameters<T>
    ) => Timer
    type Timer = Brand<object, "Timer">
}

function toBytes(value: bigint, length = 0, le = false): Uint8Array

type Truthy<T> = T extends false | "" | 0 | null | undefined ? never : T

function twoMultiplicity(n: bigint): bigint

namespace typed {
    function compare<T extends TypedArray>(a: T, b: T): -1 | 0 | 1
    function equal<T extends TypedArray>(a: T, b: T): boolean
    namespace getPlatformByteOrder {
        var _cachedByteOrder: boolean | null
        getPlatformByteOrder._cachedByteOrder
    }
    function includes(haystack: Exclude<TypedArray, BigInt64Array | BigUint64Array>, needle: number): boolean
    function includes(haystack: BigInt64Array | BigUint64Array, needle: bigint): boolean
    function includes(haystack: TypedArray, needle: number | bigint): boolean
    function includesArray<T extends TypedArray>(haystack: T, needle: T): boolean
    function indexOf(
        haystack: Exclude<TypedArray, BigInt64Array | BigUint64Array>,
        needle: number,
        start?: number,
    ): number
    function indexOf(haystack: BigInt64Array | BigUint64Array, needle: bigint, start?: number): number
    function indexOf(haystack: TypedArray, needle: number | bigint, start = 0): number
    function indexOfArray<T extends TypedArray>(haystack: T, needle: T, start = 0): number
    function lastIndexOf(
        haystack: Exclude<TypedArray, BigInt64Array | BigUint64Array>,
        needle: number,
        start?: number,
    ): number
    function lastIndexOf(haystack: BigInt64Array | BigUint64Array, needle: bigint, start?: number): number
    function lastIndexOf(haystack: TypedArray, needle: number | bigint, start = haystack.length - 1): number
    function lastIndexOfArray<T extends TypedArray>(
        haystack: T,
        needle: T,
        start: number = haystack.length - 1,
    ): number
    function toDataView(buf: TypedArray): DataView
    type TypedArray =
        | Uint8Array
        | Uint16Array
        | Uint32Array
        | Int8Array
        | Int16Array
        | Int32Array
        | Float32Array
        | Float64Array
        | AnyToNever<BigInt64Array>
        | AnyToNever<BigUint64Array>
    function view<R extends TypedArray>(
        ctor: { new (buffer: ArrayBufferLike, byteOffset: number, byteLength: number): R; BYTES_PER_ELEMENT: number },
        buf: ArrayBufferView,
    ): R
}

type TypedArray =
    | Uint8Array
    | Uint16Array
    | Uint32Array
    | Int8Array
    | Int16Array
    | Int32Array
    | Float32Array
    | Float64Array
    | AnyToNever<BigInt64Array>
    | AnyToNever<BigUint64Array>

type TypesAreEqual<X, Y> = (<T>() => T extends X ? 1 : 2) extends <T>() => T extends Y ? 1 : 2 ? true : false

namespace u8 {
    function allocate(size: number): Uint8Array
    function allocateWith(init: ArrayLike<number>): Uint8Array
    class BufferPool {
        readonly size: number
        readonly maxAllocSize: number
        constructor(size: number = 16 * 1024)
        allocate(size: number): Uint8Array
        reset(): void
    }
    function clone(buf: Uint8Array): Uint8Array
    function concat(bufs: Array<Uint8Array>): Uint8Array
    function concat2(a: ArrayLike<number>, b: ArrayLike<number>): Uint8Array
    function concat3(a: ArrayLike<number>, b: ArrayLike<number>, c: ArrayLike<number>): Uint8Array
    const empty: Uint8Array<ArrayBuffer> = new Uint8Array(0)
    function readNthBit(byte: number, bit: number): number
    function reverse(buffer: Uint8Array): void
    function setDefaultPool(size: number): void
    function swap16(buf: Uint8Array): void
    function swap32(buf: Uint8Array): void
    function swap64(buf: Uint8Array): void
    function swapNibbles(buf: Uint8Array): void
    function toReversed(buffer: ArrayLike<number>): Uint8Array
    function xor(data: Uint8Array, key: Uint8Array): Uint8Array
    function xorInPlace(data: Uint8Array, key: Uint8Array): void
}

class UnexpectedEofError extends FlateError {
    constructor(options?: ErrorOptions)
}

type UnionToIntersection<U> = (U extends any ? (k: U) => void : never) extends (k: infer I) => void ? I : never

type UnionToTuple<U, Acc extends Array<any> = [], L = LastOfUnion<U>> = [U] extends [never] ? Acc : UnionToTuple<Exclude<U, L>, [L, ...Acc]>

function unknownToError(err: unknown): Error

function unsafeCastType<T>(value: unknown): asserts value is T

type UnsafeMutate<T> = {
    -readonly [P in keyof T]: T[P]
}

namespace utf8 {
    const decoder: TextDecoder = new TextDecoder()
    function encodedLength(data: string): number
    const encoder: TextEncoder = new TextEncoder()
}

type Values<T> = T[keyof T]

type WorkPri = "visible" | "preload" | "background"

```


## Defaults

- `u8` pool: `BufferPool` constructor `size` defaults to 16384. `maxAllocSize` is `size >>> 1`. `allocate(0)` returns a shared empty `Uint8Array`. There is no `free`. `setDefaultPool(size)` replaces the pool used by `allocate` / `allocateWith`.
- `base64.encode` / `decode`: `url` defaults to false. `hex.encode` / `decode` take no alphabet flag.
- `utf8` exports `encoder`, `decoder`, and `encodedLength` only. Encode with `encoder.encode`, decode with `decoder.decode`.
- `toBytes(value, length = 0, le = false)`, `fromBytes(buffer, le = false)`.
- `enumerate` yields `[index, value]` from 0. There is no start argument.
- `deepMerge` mutates `into`. Defaults: `undefined: "ignore"`, `properties: "replace"`, `arrays: "replace"`, `objects: "merge"`.
- `asyncPool` / the options object: `limit` defaults to 16. `limit <= 0` throws `RangeError`.
- `sleep(ms, signal?)` rejects if `signal` is already aborted.
- `requestIdle`: when `requestIdleCallback` exists, `timeout <= 0` is sent as `1`. Otherwise `setTimeout` uses `timeout` when it is a finite number `> 0`, else `0`, and the deadline is `{ didTimeout: true, timeRemaining: () => 0 }`.
- `createPriorityWorkQueue`: omitted `concurrency` is 3. A provided value is `Math.floor`, and non-finite or `< 1` becomes 1. Lanes are `visible`, then `preload`, then `background`.
- `createBitmapWorkQueue`: omitted `concurrency` is 1 (same floor rule). `idle` defaults to true (`!== false`). Lanes are `visible` and `preload` only.
- `compress.deflate` / `gzip` / `zlib`: `level` defaults to 6. `decompress` checksum checks default on (`check !== false`).
- `adler32(data, seed = 1)`. `crc32` seed defaults to 0 when the signature says so.
- `LruMap` / `LruSet` constructors take `capacity` and an optional `Map` / `Set` implementation (default the globals).
- `assertsEndsWith` is the same function as `assertEndsWith`.
- `ConditionVariable.notify` wakes every waiter.

No reduced-motion API.

## Rules

- Do import the namespace (`u8`, `base64`, `compress`) when the flat name would collide (`encode`, `decode`, `deflate`).
- Do treat `u8.allocate` memory as unowned after the next `reset` or a later allocate that reallocates the pool. Copy it out if you need it to stay stable.
- Don't pass `undefined` into `deepMerge` expecting the key to be deleted. The default undefined strategy is `"ignore"`.

## Examples

### bytes and text

```ts
import { base64, hex, u8, utf8 } from "@yorozu/utils"

let raw = u8.allocateWith([1, 2, 3])
let b64 = base64.encode(raw)
let back = base64.decode(b64)
let encoded = hex.encode(back)
void encoded
void utf8.encodedLength("ok")
void utf8.encoder.encode("ok")
```

### merge and assert

```ts
import { assert, deepMerge } from "@yorozu/utils"

let into = { n: 1, nested: { a: 1 } }
deepMerge(into, { nested: { a: 2 } })
assert(into.nested.a === 2)
```

### async

```ts
import { createPriorityWorkQueue, requestIdle, sleep } from "@yorozu/utils"

await sleep(0)
requestIdle(() => {})
let queue = createPriorityWorkQueue()
queue.enqueue({
    id: "job",
    pri: "visible",
    run: async () => {},
})
```

### compress

```ts
import { compress, decompress } from "@yorozu/utils"

let packed = compress.deflate(new Uint8Array([1, 2, 3]))
let plain = decompress.deflate(packed)
void plain
```

### lru

```ts
import { LruMap } from "@yorozu/utils"

let map = new LruMap<string, number>(2)
map.set("a", 1)
```
