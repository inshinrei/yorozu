# @yorozu/node

Node TCP, TLS, stream adapters, and a WebSocket server on `./websocket`.

Import the root entry unless a section names another export path. Signatures are the published TypeScript surface. A `=` default on a parameter is the default. Defaults applied in the function body are under Defaults.

## Exports

## `.`

```text
const connectTCP: ConnectFunction<TCPEndpoint, TCPConnection> = async ({ address, port }) => {
    let socket = new Socket()
    socket.connect(port, address)
    await awaitConnect(socket)
    return new TcpConnection(socket)
}

const connectTLS: ConnectFunction<NodeTLSConnectOptions, TlsConnection> = async (options) => {
    let { address, port, sni, caCerts, alpnProtocols, extraOptions } = options
    let socket = nodeTlsConnect({
        host: address,
        port,
        ca: caCerts,
        ALPNProtocols: alpnProtocols,
        servername: sni,
        ...extraOptions,
    })
    await awaitConnect(socket)
    return new TlsConnection(socket)
}

function isNodeVersionAfter(major: number, minor: number, patch: number): boolean

const listenTCP: ListenFunction<TCPEndpoint, TCPListener> = async ({ address, port }) => {
    return new Promise((resolve, reject) => {
        let server = new Server()
        server.on("error", reject)
        server.listen(port, address, () => {
            server.off("error", reject)
            resolve(new TCPListener(server))
        })
    })
}

const listenTLS: (options: TLSListenOptions) => Promise<TLSListener>

const NODE_VERSION: string | null =
    typeof process !== "undefined" && "node" in process.versions ? process.versions.node : null

const NODE_VERSION_TUPLE: number[] | null =
    NODE_VERSION != null ? /* #__PURE__ */ NODE_VERSION.split(".").map(Number) : null

interface NodeConnectionOptions {
    bufferSize?: number
}

function nodeReadableToWeb(stream: NodeReadable): ReadableStream<Uint8Array>

function nodeReadableToYoro(stream: NodeReadable): Readable & Closable

interface NodeTLSConnectOptions extends TLSConnectOptions {
    extraOptions?: ConnectionOptions
}

interface NodeTLSListenOptions extends TLSListenOptions {
    extraOptions?: SecureContextOptions
}

interface NodeTLSUpgradeOptions extends TLSOptions {
    extraOptions?: ConnectionOptions
}

function nodeWritableToWeb(writable: NodeWritable): WritableStream<Uint8Array>

function nodeWritableToYoro(writable: NodeWritable): Writable & Closable

class TcpConnection extends NodeSocketConnection<Socket> implements TCPConnection {
    get localAddress(): TCPEndpoint
    get remoteAddress(): TCPEndpoint
    setKeepAlive(keepAlive?: boolean): void
    setNoDelay(noDelay?: boolean): void
}

class TCPListener extends NodeListener<TCPServer, TCPEndpoint, TCPConnection> {
    constructor(readonly server: TCPServer)
    mapAddress(addr: AddressInfo | string | null): TCPEndpoint
    mapConnection(socket: Socket): TCPConnection
}

class TlsConnection extends NodeSocketConnection<TLSSocket> implements TLSConnection {
    get localAddress(): TCPEndpoint
    get remoteAddress(): TCPEndpoint
    setKeepAlive(keepAlive?: boolean): void
    setNoDelay(noDelay?: boolean): void
    getAlpnProtocol(): string | null
}

class TLSListener extends NodeListener<TLSServer, TCPEndpoint, TlsConnection> {
    constructor(readonly server: TLSServer)
    mapAddress(addr: AddressInfo | string | null): TCPEndpoint
}

const upgradeTLS: (tcp: TcpConnection, options: NodeTLSUpgradeOptions) => Promise<TlsConnection>

function webReadableToNode(stream: ReadableStream<Uint8Array>): NodeReadable

function webWritableToNode(writable: WritableStream<Uint8Array>): NodeWritable

function yoroWritableToNode(writable: Writable): NodeWritable

```

## `./websocket`

```text
function listenWs(options: ServerOptions): NodeWebSocketServer

function listenWsFramed(options: ServerOptions): NodeWebSocketServerFramed

class NodeWebSocketServer extends NodeWebSocketServerBase<NodeWebSocketConnection> implements Listener<TCPEndpoint, WebSocketServerConnection> {
    makeConnection(socket: WebSocket, request: IncomingMessage): NodeWebSocketConnection
}

class NodeWebSocketServerFramed extends NodeWebSocketServerBase<NodeWebSocketConnectionFramed> {
    makeConnection(socket: WebSocket, request: IncomingMessage): NodeWebSocketConnectionFramed
}

```


## Defaults

- `connectTCP({ address, port })` uses `node:net` `Socket`. `listenTCP` uses `node:net` `Server`.
- `connectTLS` reads `address`, `port`, `sni`, `caCerts`, `alpnProtocols`, and spreads `extraOptions` into `tls.connect`.
- `NODE_VERSION` is `process.versions.node` when `process` exists, otherwise null. `isNodeVersionAfter(major, minor, patch)` compares that tuple.
- `./websocket` `listenWs(options)` and `listenWsFramed(options)` take `ws` `ServerOptions`. `ws` is an optional peer (`peerDependenciesMeta.ws.optional`).

No reduced-motion API.

## Rules

- Do close the connection returned by `connectTCP` / `connectTLS`.
- Do install `ws` before calling `listenWs`. The root import does not load it.
- Don't pass a WHATWG `ReadableStream` to a Node API without `webReadableToNode` / `nodeReadableToWeb`.

## Examples

```ts
import { connectTCP, isNodeVersionAfter } from "@yorozu/node"

void isNodeVersionAfter(18, 0, 0)
let conn = await connectTCP({ address: "127.0.0.1", port: 9 })
await conn.close()
```

### streams

```ts
import { nodeReadableToWeb } from "@yorozu/node"
import { Readable } from "node:stream"

let web = nodeReadableToWeb(Readable.from([]))
void web
```
