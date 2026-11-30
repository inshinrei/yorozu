# @yorozu/fetch

Tiny fetch wrapper. `fetchBase` is `createFetch` with the default addon list. `./tough` is the optional cookie addon.

Import the root entry unless a section names another export path. Signatures are the published TypeScript surface. A `=` default on a parameter is the default. Defaults applied in the function body are under Defaults.

## Exports

## `.`

```text
type CombineAddons<
    ResponseMixins extends FetchAddon<any, any>[],
    AccRequest = {},
    AccResponse = {},
> = ResponseMixins extends [
    FetchAddon<infer RequestMixin, infer ResponseMixin>,
    ...infer Rest extends FetchAddon<any, any>[],
]
    ? CombineAddons<Rest, AccRequest & RequestMixin, AccResponse & ResponseMixin>
    : {
          readonly request: AccRequest
          readonly response: AccResponse
      }

function createFetch<
    const Addons extends FetchAddon<any, any>[],
    Combined extends {
        request: object
        response: object
    } = CombineAddons<Addons>,
>(
    baseOptions: FetchBaseOptions<Addons> & Combined["request"] = {},
): FetchClient<Combined["request"], Combined["response"]>

const defaultFetchAddons: [FetchAddon<fetchAddons.TimeoutAddon, object>, FetchAddon<fetchAddons.QueryAddon, object>, FetchAddon<fetchAddons.FormAddon, object>, FetchAddon<fetchAddons.MultipartAddon, object>, FetchAddon<fetchAddons.RetryAddon, object>, FetchAddon<object, fetchAddons.ParserAddon>]

interface FetchAddon<RequestMixin extends object, ResponseMixin extends object> {
    /** called before each request; may mutate `ctx` */
    beforeRequest?: (ctx: FetchAddonCtx<RequestMixin>) => void
    /** mixin methods added to the response promise */
    response?: ResponseMixin
}

interface FetchAddonCtx<RequestMixin extends object> {
    url: string
    options: FetchOptions & RequestMixin
    baseOptions: FetchOptions & RequestMixin
}

const fetchBase: FetchClient<
    fetchAddons.TimeoutAddon &
        fetchAddons.QueryAddon &
        fetchAddons.FormAddon &
        fetchAddons.MultipartAddon &
        fetchAddons.RetryAddon,
    fetchAddons.ParserAddon
> = /* #__PURE__ */ createFetch({
    addons: defaultFetchAddons,
})

interface FetchBaseOptions<
    Addons extends FetchAddon<any, any>[] = FetchAddon<any, any>[],
> extends FetchOptions {
    fetch?: FetchLike
    addons?: Addons
    /**
     * capture a stack at call time and stitch it onto thrown errors.
     * @default true
     */
    captureStackTrace?: boolean
}

interface FetchClient<RequestMixin, ResponseMixin> {
    (url: string, params?: FetchOptions & RequestMixin): FetchResult & ResponseMixin
    get: (url: string, params?: FetchOptions & RequestMixin) => FetchResult & ResponseMixin
    post: (url: string, params?: FetchOptions & RequestMixin) => FetchResult & ResponseMixin
    put: (url: string, params?: FetchOptions & RequestMixin) => FetchResult & ResponseMixin
    delete: (url: string, params?: FetchOptions & RequestMixin) => FetchResult & ResponseMixin
    patch: (url: string, params?: FetchOptions & RequestMixin) => FetchResult & ResponseMixin
    head: (url: string, params?: FetchOptions & RequestMixin) => FetchResult & ResponseMixin
    options: (url: string, params?: FetchOptions & RequestMixin) => FetchResult & ResponseMixin
    /**
     * addons, middlewares and headers are merged; everything else is overridden.
     */
    extend: <
        const Addons extends FetchAddon<any, any>[],
        Combined extends { request: object; response: object } = CombineAddons<Addons>,
    >(
        baseOptions: FetchBaseOptions<Addons> & RequestMixin & Combined["request"],
    ) => FetchClient<RequestMixin & Combined["request"], ResponseMixin & Combined["response"]>
}

type FetchLike = (req: Request) => Promise<Response>

type FetchMiddleware = Middleware<Request, Response>

interface FetchOptions {
    /**
     * http method
     * @default "GET"
     */
    method?: "GET" | "POST" | "PUT" | "DELETE" | "PATCH" | "HEAD" | "OPTIONS" | "CONNECT" | (string & {})

    /**
     * whether to throw HttpError on non-2xx responses.
     * a function should return whether the response is valid.
     * @default true
     */
    validateResponse?: false | ((res: Response) => MaybePromise<boolean>)

    /**
     * whether to read the body on HttpError.
     * @default true
     */
    readBodyOnError?: boolean

    /**
     * map HttpError to an app-level error.
     * `err.bodyText` is only set when `readBodyOnError` is true.
     */
    mapError?: (err: HttpError) => Error

    /**
     * always treated as a base path: the request path is appended
     * (unlike `new URL()`, which has slash-sensitive resolution)
     */
    baseUrl?: string
    body?: BodyInit | Uint8Array
    /** shorthand for a JSON body; mutually exclusive with `body` */
    json?: unknown
    headers?: HeadersInit
    middlewares?: Array<FetchMiddleware>
    extra?: RequestInit
}

interface FetchResult extends Promise<Response> {
    raw: () => Promise<Response>
    stream: () => Promise<ReadableStream<Uint8Array>>
    json: <T = unknown>() => Promise<T>
    text: () => Promise<string>
    arrayBuffer: () => Promise<ArrayBuffer>
    bytes: () => Promise<Uint8Array>
    blob: () => Promise<Blob>
}

type FetchResultInternals<RequestMixin extends object> = FetchResult & {
    _url: string
    _init: RequestInit
    _options: FetchOptions & RequestMixin
    _headers?: Record<string, string>
}

function form(options: FormAddonOptions = {}): FetchAddon<FormAddon, object>

interface FormAddon {
    /**
     * shorthand for sending an `application/x-www-form-urlencoded` body,
     * mutually exclusive with other body options
     *
     * if form is passed in base options, passing one
     * in the request options will override it completely
     */
    form?: Record<string, unknown>
}

interface FormAddonOptions {
    /**
     * serializer for the form data.
     * given the form data it should return the serialized body
     *
     * @defaults `URLSearchParams`-based serializer
     * @example `serialize({ a: 123, b: "hello" }) => "a=123&b=hello"`
     */
    serialize?: (data: Record<string, unknown>) => BodyInit
}

class HttpError extends Error {
    readonly body: Uint8Array | null = null
    readonly bodyText: string | null = null
    constructor(readonly response: Response)
}

function multipart(options: MultipartAddonOptions = {}): FetchAddon<MultipartAddon, object>

interface MultipartAddon {
    /**
     * shorthand for sending a multipart form body,
     * useful for file uploads and similar.
     * mutually exclusive with other body options
     *
     * if multipart is passed in base options, passing one
     * in the request options will override it completely
     */
    multipart?: Record<string, unknown>
}

interface MultipartAddonOptions {
    /**
     * serializer for the form data.
     * given the form data it should return the body
     *
     * @defaults `FormData`-based serializer (`File`/`Blob` appended as-is; nullish and plain objects skipped)
     */
    serialize?: (data: Record<string, unknown>) => FormData
}

function parser(): FetchAddon<object, ParserAddon>

interface ParserAddon {
    /** Parse JSON and validate it. Throws `SchemaValidationError` on failure. */
    parsedJson: <T extends StandardSchemaV1>(schema: T) => Promise<StandardSchemaV1.InferOutput<T>>
    /** Parse JSON and validate it, returning the Standard Schema result instead of throwing. */
    safelyParsedJson: <T extends StandardSchemaV1>(
        schema: T,
    ) => Promise<StandardSchemaV1.Result<StandardSchemaV1.InferOutput<T>>>
}

function query(options: QueryAddonOptions = {}): FetchAddon<QueryAddon, object>

interface QueryAddon {
    /** query params to be appended to the url */
    query?: Record<string, unknown>
}

interface QueryAddonOptions {
    /**
     * serializer for the query params.
     * given the query params and the url, it should return the serialized url
     * with the query params added
     *
     * @defaults `URLSearchParams`-based serializer, preserving all existing query params
     * @example `serialize({ a: 123, b: "hello" }, "https://example.com/api") => "https://example.com/api?a=123&b=hello"`
     */
    serialize?: (query: Record<string, unknown>, url: string) => string
}

interface RateLimitAddon {
    rateLimit?: {
        /**
         * check if the request was rejected due to rate limit
         *
         * @default `res => res.status === 429`
         */
        isRejected?: (res: Response) => MaybePromise<boolean>

        /**
         * getter for the unix timestamp of the next reset
         * can either be a unix timestamp in seconds or an ISO 8601 date string
         *
         * @default `res => res.headers.get("x-ratelimit-reset")`
         */
        getReset?: (res: Response) => MaybePromise<string | number | null>

        /**
         * when the rate limit is exceeded (i.e. `isRejected` returns true),
         * but the reset time is unknown (i.e. `getReset` returns `null`),
         * what is the default time to wait until the rate limit is reset?
         * in milliseconds
         *
         * @default `30_000`
         */
        defaultWaitTime?: number

        /**
         * number of milliseconds to add to the reset time when the rate limit is exceeded,
         * to account for network latency and other factors
         *
         * @default `5000`
         */
        jitter?: number

        /**
         * when the rate limit has exceeded (i.e. `isRejected` returns true),
         * what is the maximum acceptable time to wait until the rate limit is reset?
         * in milliseconds
         *
         * @default `300_000`
         */
        maxWaitTime?: number

        /**
         * maximum number of retries
         *
         * @default `5`
         */
        maxRetries?: number

        /**
         * called when the rate limit is exceeded (i.e. `isRejected` returns true),
         * but before starting the wait timer
         *
         * @param res the response that caused the rate limit to be exceeded
         * @param waitTime the time to wait until the rate limit is reset (in milliseconds)
         */
        onRateLimitExceeded?: (res: Response, waitTime: number) => void
    }
}

function rateLimitHandler(): FetchAddon<RateLimitAddon, object>

class RetriesExceededError extends Error {
    constructor(
            readonly retries: number,
            readonly request: Request,
        )
}

function retry(): FetchAddon<RetryAddon, object>

interface RetryAddon {
    retry?: RetryOptions | false
}

interface RetryOptions {
    /**
     * max number of retries
     * @default 5
     */
    maxRetries?: number

    /**
     * delay between retries
     * @default retryCount * 1000, up to 5000
     */
    retryDelay?: number | ((retryCount: number) => number)

    /**
     * if it returns true, the retry loop is skipped and the request is sent once
     *
     * @default () => false
     */
    skip?: (request: Request) => boolean

    /**
     * called before each attempt, including the first.
     * return a Request to replace the one being sent.
     *
     * @param attempt  current retry attempt (starts at 0)
     */
    onRetry?: (attempt: number, request: Request) => Request | void

    /**
     * called whenever a response is received,
     * and should return whether the response is valid (i.e. should be returned and not retried)
     *
     * @default  `response => response.status < 500`
     */
    onResponse?: (response: Response, request: Request) => boolean

    /**
     * called if an error is thrown while calling the rest of the middleware chain,
     * and should return whether the error should be retried
     *
     * @default  `() => true`
     */
    onError?: (err: unknown, request: Request) => boolean

    /**
     * if true, the last response will be returned if the number of retries is exceeded
     * instead of throwing {@link RetriesExceededError}
     *
     * @default false
     */
    returnLastResponse?: boolean
}

class SchemaValidationError extends Error {
    constructor(readonly issues: ReadonlyArray<StandardSchemaV1.Issue>)
}

function timeout(): FetchAddon<TimeoutAddon, object>

interface TimeoutAddon {
    /**
     * timeout for the request in ms
     *
     * pass `Infinity` or `0` to disable the default timeout from the base options
     *
     * when the timeout is reached, the request will be aborted
     * and the promise will be rejected with a TimeoutError
     */
    timeout?: number | ((ctx: FetchAddonCtx<TimeoutAddon>) => number)
}

class TimeoutError extends Error {
    constructor(readonly timeout: number)
}

```

## `./tough`

```text
function toughCookieAddon(): FetchAddon<ToughCookieAddon, object>

interface ToughCookieAddon {
    /** cookie jar to use, or extended config */
    cookies?:
        | CookieJar
        | {
              jar: CookieJar
              getCookiesOptions?: GetCookiesOptions
              setCookieOptions?: SetCookieOptions
          }
}

```


## Defaults

- `FetchOptions.method` defaults to `"GET"`. `validateResponse` defaults to true (non-2xx throws `HttpError`).
- `createFetch(baseOptions = {})`. `fetchBase` uses `defaultFetchAddons`: timeout, query, form, multipart, retry, parser.
- Addon factories `query()`, `form()`, `multipart()`, `retry()`, `timeout()`, `rateLimitHandler()` take the option objects in their signatures. Empty options mean those signature defaults.
- `./tough` `toughCookieAddon()` is not in `defaultFetchAddons`. `tough-cookie` is an optional peer.

No reduced-motion API.

## Rules

- Do `await` the `FetchResult`. It is thenable to `Response`.
- Do use `extend` to add addons. `extend` merges addons, middlewares, and headers, and replaces other base options.
- Don't assume `fetchBase` stores cookies. Mount `toughCookieAddon` yourself.

## Examples

```ts
import { fetchBase } from "@yorozu/fetch"

let response = await fetchBase.get("https://example.com/health")
let text = await response.text()
void text
```

### client

```ts
import { createFetch, timeout } from "@yorozu/fetch"

let client = createFetch({ addons: [timeout()] })
void client.get
```
