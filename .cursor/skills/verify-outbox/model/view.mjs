export const title = "Outbox worker drain"

export const colors = {
    Idle: "teal",
    Draining: "blue",
    Parked: "orange",
    Finished: "purple",
}

export const state = (v) => {
    let bothDone =
        v.status?.e1 === "gone" || v.status?.e1 === "failed"
            ? v.status?.e2 === "gone" || v.status?.e2 === "failed"
            : false
    if (!v.processing && bothDone) return "Finished"
    if (!v.processing) return "Idle"
    if (v.parkedDrain) return "Parked, ending drain"
    if (v.inFlight === "e1") return "Draining e1"
    if (v.inFlight === "e2") return "Draining e2"
    return "Draining, between claims"
}

export const group = (v) => {
    if (!v.processing) {
        let bothDone =
            v.status?.e1 === "gone" || v.status?.e1 === "failed"
                ? v.status?.e2 === "gone" || v.status?.e2 === "failed"
                : false
        return bothDone ? "Finished" : "Idle"
    }
    if (v.parkedDrain) return "Parked"
    return "Draining"
}

export const step = (action) => {
    switch (action) {
        case "BeginTick":
            return "the worker starts a drain"
        case "WakeWhileBusy":
            return "a notify arrives during the drain"
        case "Claim":
            return "the worker claims the oldest due job"
        case "ProcessSucceeds":
            return "process succeeds and the row is deleted"
        case "ProcessUncounted":
            return "an uncounted error parks the row"
        case "ProcessNonRetryable":
            return "a non-retryable error exhausts the row"
        case "ProcessRetryExhaust":
            return "retries run out and the row is marked failed"
        case "ProcessRetryBackoff":
            return "a retryable error backs the row off"
        case "DueTimer":
            return "the backoff timer fires"
        case "EndTickIdle":
            return "the drain ends"
        case "EndTickRewake":
            return "the drain restarts from a pending wake"
        case "Done":
        case "BoundIdle":
            return null
        default:
            return action
    }
}
