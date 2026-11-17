---- MODULE OutboxWorker ----
\* Model of packages/outbox/src/worker.ts _tick / wake / finally, and the
\* store ops in packages/outbox/src/memory.ts and collection-store.ts.
\*
\* One worker, already started. Two jobs. E1 is older, so claim
\* (memory.ts pickClaimable / collection-store.ts BY_CLAIM FIFO) takes E1 first.
\*
\* Each process outcome is a separate Next action, matching the catch order
\* in worker.ts: uncounted, then non-retryable, then max attempts, then backoff.
\* Offline park is the same releaseUncounted + parkedDrain + break as uncounted
\* (worker.ts branches at isUncountedError and !isOnline). The model keeps one
\* park action so the chart stays under budget.

EXTENDS Naturals, FiniteSets

CONSTANTS E1, E2, None, MaxAttempts, MaxClaims
Entries == {E1, E2}

VARIABLES
  status,        \* queued | leased | waiting | failed | gone
  attempts,      \* store attempts field
  countedFails,  \* retryable or terminal fails (not uncounted/offline park)
  processing,    \* worker.ts _processing
  wakePending,   \* worker.ts _wakePending
  parkedDrain,   \* worker.ts tick-local parkedDrain
  inFlight,      \* claimed id, or None
  claims,        \* how many claim() calls
  userWakes      \* wake() from idle (start, due timer, host wake)

vars == <<status, attempts, countedFails, processing, wakePending,
          parkedDrain, inFlight, claims, userWakes>>

StatusOK == {"queued", "leased", "waiting", "failed", "gone"}

TypeOK ==
  /\ status \in [Entries -> StatusOK]
  /\ attempts \in [Entries -> Nat]
  /\ countedFails \in [Entries -> Nat]
  /\ processing \in BOOLEAN
  /\ wakePending \in BOOLEAN
  /\ parkedDrain \in BOOLEAN
  /\ inFlight \in Entries \union {None}
  /\ claims \in Nat
  /\ userWakes \in Nat

OldestClaimable ==
  IF status[E1] = "queued" THEN E1
  ELSE IF status[E2] = "queued" THEN E2
  ELSE None

Init ==
  /\ status = [e \in Entries |-> "queued"]
  /\ attempts = [e \in Entries |-> 0]
  /\ countedFails = [e \in Entries |-> 0]
  /\ processing = FALSE
  /\ wakePending = FALSE
  /\ parkedDrain = FALSE
  /\ inFlight = None
  /\ claims = 0
  /\ userWakes = 0

\* worker.ts wake() when !_processing: _runTick → _tick sets _processing
\* before any await.
BeginTick ==
  /\ ~processing
  /\ userWakes < 2
  /\ OldestClaimable # None
  /\ processing' = TRUE
  /\ parkedDrain' = FALSE
  /\ inFlight' = None
  /\ userWakes' = userWakes + 1
  /\ UNCHANGED <<status, attempts, countedFails, wakePending, claims>>

\* worker.ts wake() while _processing: only _wakePending = true.
WakeWhileBusy ==
  /\ processing
  /\ ~wakePending
  /\ wakePending' = TRUE
  /\ UNCHANGED <<status, attempts, countedFails, processing, parkedDrain,
                 inFlight, claims, userWakes>>

\* memory.ts claim / collection-store.ts claim: pick due FIFO, attempts+1.
Claim ==
  /\ processing
  /\ ~parkedDrain
  /\ inFlight = None
  /\ claims < MaxClaims
  /\ LET e == OldestClaimable IN
       /\ e # None
       /\ status' = [status EXCEPT ![e] = "leased"]
       /\ attempts' = [attempts EXCEPT ![e] = @ + 1]
       /\ inFlight' = e
       /\ claims' = claims + 1
  /\ UNCHANGED <<countedFails, processing, wakePending, parkedDrain, userWakes>>

\* worker.ts success: store.delete. memory.ts delete does not notify.
ProcessSucceeds ==
  /\ inFlight \in Entries
  /\ status' = [status EXCEPT ![inFlight] = "gone"]
  /\ inFlight' = None
  /\ UNCHANGED <<attempts, countedFails, processing, wakePending,
                 parkedDrain, claims, userWakes>>

\* worker.ts isUncountedError (and the same park for !isOnline):
\* releaseUncounted (attempts-1, reservedTo 0, notify → wake) then
\* parkedDrain + break.
ProcessUncounted ==
  /\ inFlight \in Entries
  /\ status' = [status EXCEPT ![inFlight] = "queued"]
  /\ attempts' = [attempts EXCEPT ![inFlight] = IF @ > 0 THEN @ - 1 ELSE 0]
  /\ inFlight' = None
  /\ parkedDrain' = TRUE
  /\ wakePending' = TRUE
  /\ UNCHANGED <<countedFails, processing, claims, userWakes>>

\* worker.ts !isRetryableError: _exhaust. markFailed does not notify.
ProcessNonRetryable ==
  /\ inFlight \in Entries
  /\ status' = [status EXCEPT ![inFlight] = "failed"]
  /\ countedFails' = [countedFails EXCEPT ![inFlight] = @ + 1]
  /\ inFlight' = None
  /\ UNCHANGED <<attempts, processing, wakePending, parkedDrain,
                 claims, userWakes>>

\* worker.ts retryable, attempts >= maxAttempts: _exhaust.
ProcessRetryExhaust ==
  /\ inFlight \in Entries
  /\ attempts[inFlight] >= MaxAttempts
  /\ status' = [status EXCEPT ![inFlight] = "failed"]
  /\ countedFails' = [countedFails EXCEPT ![inFlight] = @ + 1]
  /\ inFlight' = None
  /\ UNCHANGED <<attempts, processing, wakePending, parkedDrain,
                 claims, userWakes>>

\* worker.ts retryable, attempts < max: updateAfterFailure (notify → wake).
ProcessRetryBackoff ==
  /\ inFlight \in Entries
  /\ attempts[inFlight] < MaxAttempts
  /\ status' = [status EXCEPT ![inFlight] = "waiting"]
  /\ countedFails' = [countedFails EXCEPT ![inFlight] = @ + 1]
  /\ inFlight' = None
  /\ wakePending' = TRUE
  /\ UNCHANGED <<attempts, processing, parkedDrain, claims, userWakes>>

\* worker.ts _armDueTimer + wake when reservedTo is due.
DueTimer ==
  /\ ~processing
  /\ userWakes < 2
  /\ \E e \in Entries : status[e] = "waiting"
  /\ LET e == CHOOSE x \in Entries : status[x] = "waiting" IN
       status' = [status EXCEPT ![e] = "queued"]
  /\ processing' = TRUE
  /\ parkedDrain' = FALSE
  /\ inFlight' = None
  /\ userWakes' = userWakes + 1
  /\ UNCHANGED <<attempts, countedFails, wakePending, claims>>

\* worker.ts finally: clear _wakePending; re-wake only if !parkedDrain
\* (and isOnline, assumed true here; offline is the park action above).
EndTickIdle ==
  /\ processing
  /\ inFlight = None
  /\ ~ (wakePending /\ ~parkedDrain)
  /\ processing' = FALSE
  /\ parkedDrain' = FALSE
  /\ wakePending' = FALSE
  /\ UNCHANGED <<status, attempts, countedFails, inFlight, claims, userWakes>>

EndTickRewake ==
  /\ processing
  /\ inFlight = None
  /\ wakePending
  /\ ~parkedDrain
  /\ processing' = TRUE
  /\ parkedDrain' = FALSE
  /\ wakePending' = FALSE
  /\ inFlight' = None
  /\ UNCHANGED <<status, attempts, countedFails, claims, userWakes>>

Done ==
  /\ ~processing
  /\ \A e \in Entries : status[e] \in {"gone", "failed"}
  /\ UNCHANGED vars

BoundIdle ==
  /\ ~processing
  /\ userWakes >= 2
  /\ UNCHANGED vars

Next ==
  \/ BeginTick
  \/ WakeWhileBusy
  \/ Claim
  \/ ProcessSucceeds
  \/ ProcessUncounted
  \/ ProcessNonRetryable
  \/ ProcessRetryExhaust
  \/ ProcessRetryBackoff
  \/ DueTimer
  \/ EndTickIdle
  \/ EndTickRewake
  \/ Done
  \/ BoundIdle

Spec == Init /\ [][Next]_vars

AtMostOneLease ==
  Cardinality({e \in Entries : status[e] = "leased"}) <= 1

InFlightIsTheLease ==
  IF inFlight = None
  THEN \A e \in Entries : status[e] # "leased"
  ELSE /\ status[inFlight] = "leased"
       /\ processing

ParkBreaksDrain ==
  parkedDrain => inFlight = None

AttemptsMatchCountedFails ==
  \A e \in Entries :
    \/ status[e] = "gone"
    \/ status[e] = "queued" /\ attempts[e] = countedFails[e]
    \/ status[e] = "leased" /\ attempts[e] = countedFails[e] + 1
    \/ status[e] = "waiting" /\ attempts[e] = countedFails[e]
    \/ status[e] = "failed" /\ attempts[e] = countedFails[e]

\* A park's own store notify must not start another drain. One idle wake
\* can claim each job at most once. A tight loop grows claims without userWakes.
ClaimsBoundedByUserWakes ==
  claims <= Cardinality(Entries) * userWakes

Bound ==
  /\ userWakes <= 2
  /\ claims <= MaxClaims

====
