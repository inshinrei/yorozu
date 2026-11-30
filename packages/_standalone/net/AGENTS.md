# @yorozu/net

Connection, listener, proxy, and IP types. Namespace `ip` holds the parsers.

Import the root entry unless a section names another export path. Signatures are the published TypeScript surface. A `=` default on a parameter is the default. Defaults applied in the function body are under Defaults.

## Exports

## `.`

```text
type ConnectFunction<O, C extends Connection<unknown>> = (options: O) => Promise<C>

interface Connection<Address, LocalAddress = Address> extends Readable, Writable, Closable {
    readonly localAddress: LocalAddress | null
    readonly remoteAddress: Address | null
}

class ConnectionClosedError extends Error {
    constructor(message?: string, options?: ErrorOptions)
}

const connectWs: (options: WebSocketEndpoint) => Promise<WebSocketConnection>

async function connectWsFramed(endpoint: WebSocketEndpoint): Promise<WebSocketConnectionFramed>

function defaultReconnectionStrategy({ previousWait }: ReconnectionState): number | false

class FakeConnection<Address = string> implements Connection<Address, Address> {
    constructor(protected readonly address: Address)
    get localAddress(): Address
    get remoteAddress(): Address
    close(): void
    async read(into: Uint8Array): Promise<number>
    async write(bytes: Uint8Array): Promise<void>
    writeIntoRx(bytes: Uint8Array): void
    getTx(): Uint8Array
}

class HttpProxyConnectionError extends Error {
    readonly proxy: HttpProxySettings
    constructor(proxy: HttpProxySettings, message: string)
}

interface HttpProxySettings {
    host: string
    port: number
    user?: string
    password?: string
    headers?: Record<string, string>
}

namespace ip {
    function expandV6(string: string): string
    function fromBytesV6(bytes: Uint8Array): Ipv6Address
    function normalizeV4(input: string): string
    function parse(ip: string): Ipv4Address | Ipv6Address
    function parseV4(input: string): Ipv4Address
    function parseV6(input: string): Ipv6Address
    function parseWithPort(ip: string): [Ipv4Address | Ipv6Address, number]
    function prettify(address: string, options: PrettifyOptions = {}): string
    interface PrettifyOptions {
        encloseIpv6?: boolean
    }
    function readV6(reader: SyncReadable): Ipv6Address
    function stringify(parsed: Ipv6Address | Ipv4Address): string
    function stringifyV4(ip: Ipv4Address): string
    function stringifyV6(parsed: Ipv6Address, options: StringifyV6Options = {}): string
    interface StringifyV6Options {
        zeroCompression?: boolean
        fixedLength?: boolean
    }
    function stringifyWithPort(parsed: Ipv4Address | Ipv6Address, port: number): string
    function toBytesV6(parsed: Ipv6Address): Uint8Array
    function writeV6(parsed: Ipv6Address, writer: SyncWritable): void
}

interface Listener<Address, C extends Connection<Address> = Connection<Address>> extends Closable {
    readonly address: Address
    accept: () => Promise<C>
}

class ListenerClosedError extends Error {
    constructor()
}

type ListenFunction<O, L extends Listener<unknown>> = (options: O) => Promise<L>

type OnErrorAction = "reconnect" | "reconnect-now" | "close"

async function performHttpProxyHandshake(
    reader: Readable,
    writer: Writable,
    proxy: HttpProxySettings,
    destination: TCPEndpoint,
): Promise<void>

class PersistentConnection<CA, C extends Closable> {
    constructor(
            readonly options: {
                connect: (address: CA) => Promise<C>
                strategy?: ReconnectionStrategy
                onOpen: (connection: C) => Promise<void>
                onClose?: () => MaybePromise<void>
                onWait?: (wait: number) => void
                onError?: (error: Error, connection: C | null, state: ReconnectionState) => MaybePromise<OnErrorAction>
            },
        )
    get isConnected(): boolean
    get isConnecting(): boolean
    get isWaiting(): boolean
    get connection(): C | null
    get state(): ReconnectionState
    connect(address: CA): void
    reconnect(force: boolean): void
    async close(): Promise<void>
    async changeTransport(connect: (address: CA) => Promise<C>): Promise<void>
}

type ReconnectionStrategy = (state: ReconnectionState) => number | false

interface TCPConnection extends Connection<TCPEndpoint> {
    setNoDelay: (noDelay: boolean) => void
    setKeepAlive: (keepAlive: boolean) => void
}

interface TCPEndpoint {
    readonly address: string
    readonly port: number
}

interface TLSConnection extends TCPConnection {
    getAlpnProtocol: () => string | null
}

interface TLSConnectOptions extends TCPEndpoint, TLSOptions {}

interface TLSListenOptions extends TCPEndpoint, TLSOptions {
    readonly key?: string
    readonly cert?: string
    readonly hosts?: Array<Omit<this, "hosts" | "address" | "port">>
}

interface TLSOptions {
    readonly caCerts?: Array<string>
    readonly alpnProtocols?: Array<string>
    readonly sni?: string
}

type TLSUpgradeFunction<O, TCPC extends TCPConnection, TLSC extends TLSConnection> = (
    tcp: TCPC,
    options: O,
) => Promise<TLSC>

class WebSocketConnection extends WebSocketConnectionBase implements Connection<string, never> {
    get localAddress(): null
    onMessage(event: MessageEvent): void
    async read(into: Uint8Array): Promise<number>
    async write(bytes: Uint8Array): Promise<void>
}

class WebSocketConnectionClosedError extends ConnectionClosedError {
    constructor(
            readonly code: number,
            readonly reason: string,
            options?: ErrorOptions,
        )
}

interface WebSocketConnectionFramed extends Closable {
    readFrame: () => Promise<Uint8Array | string>
    writeFrame: (frame: Uint8Array | string) => Promise<void>
}

class WebSocketConnectionFramedBase extends WebSocketConnectionBase implements WebSocketConnectionFramed {
    onMessage(event: MessageEvent): void
    async readFrame(): Promise<Uint8Array | string>
    async writeFrame(data: Uint8Array | string): Promise<void>
}

interface WebSocketConstructor {
    new (url: string | URL, protocols?: Array<string> | string): WebSocket
}

interface WebSocketEndpoint {
    readonly url: string | URL
    readonly implementation?: WebSocketConstructor
    readonly protocols?: Array<string> | string
}

interface WebSocketServerConnection extends Connection<TCPEndpoint> {
    readonly headers: Headers
    readonly url: string
}

interface WebSocketServerConnectionFramed extends WebSocketConnectionFramed {
    readonly headers: Headers
    readonly url: string
}

function withHttpProxy<
    Connection extends TCPConnection,
    Connect extends ConnectFunction<TCPEndpoint, Connection>,
>(connect: Connect, proxy: HttpProxySettings): Connect

function withSocksProxy<
    Connection extends TCPConnection,
    Connect extends ConnectFunction<TCPEndpoint, Connection>,
>(connect: Connect, proxy: SocksProxySettings): Connect

```


## Defaults

- `ip.prettify(address, options = {})`. `ip.parse` accepts v4 or v6 text. `parseWithPort` returns `[address, port]`.
- `defaultReconnectionStrategy` grows the wait from `previousWait` and eventually returns `false` to stop. Pass another `ReconnectionStrategy` to `PersistentConnection` to replace it.
- `withHttpProxy` / `withSocksProxy` wrap a `ConnectFunction`. They do not open a socket by themselves.
- `connectWs` is the browser WebSocket `ConnectFunction`. The Node listener is `@yorozu/node/websocket`.

No reduced-motion API.

## Rules

- Do use `ip.parse` on untrusted strings and handle the throw. Invalid text throws.
- Do close a `Connection`. `ConnectionClosedError` is the closed-read error.
- Don't import Node `net` from this package. TCP sockets live in `@yorozu/node`.

## Examples

```ts
import { ip } from "@yorozu/net"

let parsed = ip.parse("127.0.0.1")
let text = ip.stringify(parsed)
void text
```
