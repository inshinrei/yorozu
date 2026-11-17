import { FetchAddonCtx, FetchAddon, FetchMiddleware } from "../types"
import { timers } from "@yorozu/utils"

export class TimeoutError extends Error {
    constructor(readonly timeout: number) {
        super(`Timeout exceeded: ${timeout}ms.`)
    }
}

export interface TimeoutAddon {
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

function timeoutMiddleware(timeout: number): FetchMiddleware {
    return async (request, next) => {
        let controller = new AbortController()
        let outer = request.signal
        let onAbort: (() => void) | undefined

        let timer = timers.setTimeout(() => {
            controller.abort(new TimeoutError(timeout))
        }, timeout)

        if (outer != null) {
            if (outer.aborted) {
                timers.clearTimeout(timer)
                throw outer.reason
            }
            onAbort = () => {
                controller.abort(outer.reason)
                timers.clearTimeout(timer)
            }
            outer.addEventListener("abort", onAbort, { once: true })
        }

        request = new Request(request, {
            signal: controller.signal,
        })

        try {
            return await next(request)
        } finally {
            timers.clearTimeout(timer)
            if (outer != null && onAbort != null) outer.removeEventListener("abort", onAbort)
        }
    }
}

/**
 * addon that allows setting a timeout for the request.
 * when the timeout is reached, the request will be aborted
 * and the promise will be rejected with a TimeoutError
 *
 * **note**: it is important to put this addon as the last one,
 * otherwise other middlewares might be counted towards the timeout
 */
export function timeout(): FetchAddon<TimeoutAddon, object> {
    return {
        beforeRequest: (ctx) => {
            if (ctx.options.timeout != null || ctx.baseOptions.timeout != null) {
                let timeout = (ctx.options.timeout ?? ctx.baseOptions.timeout)!
                if (typeof timeout === "function") {
                    timeout = timeout(ctx)
                }

                if (timeout === Infinity || timeout <= 0) {
                    return
                }

                ctx.options.middlewares ??= []
                ctx.options.middlewares.push(timeoutMiddleware(timeout))
            }
        },
    }
}
