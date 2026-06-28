# Re-architecture Implementation Plan — Tier 1 (Pragmatic PoC)

**Goal:** lift the order-placement write path from ~330 req/s to several thousand
req/s by taking the synchronous database work *out of the request path*, while
keeping crash safety. Scope is deliberately small: **one path (order placement),
single app instance, correct-enough for a portfolio/interview demo.**

This plan assumes you understand the current bottleneck (see `report.md` §4):
the request blocks on ~7 sequential, locked Postgres round-trips. We remove that
by matching in memory and persisting asynchronously behind a **durable journal**.

---

## 1. The core idea (in plain words)

Remember the **"back office walks"** from `report.md` §3? Today every order makes
~7 of them before it can reply to you. The entire plan is one move:

> **Stop walking to the office during the request. Do the work on a notepad at your
> desk, and let someone else file it in the office later.**

Three pieces make that happen:

- **Desk notepad = memory.** Keep balances and the order book in RAM. Checking
  funds and matching become *instant* — no walk.
- **The one safety walk = the journal.** Before you say "done", scribble the result
  into a **durable notebook** (a Redis Stream). That's *one* quick append, not 7
  locked walks.
- **Filing clerk = a background worker.** It reads the notebook and updates the
  database later, in batches. The customer never waits for it.

So the new flow is:
`request → check funds in memory → match in memory → write ONE line to the notebook → reply.`
The database stops being in the way; it becomes a *record of what already happened*,
trailing a few milliseconds behind.

⚠️ **The one rule that keeps money safe:** write to the notebook **before** you tell
the customer "done." If the server crashes, the order is still in the notebook, and
the clerk finishes filing it on restart. A notebook append is ~**100× cheaper** than
7 locked office walks — that's where the speed comes from. (This pattern has a name:
the LMAX "Disruptor".)

---

## 2. Target architecture

The same picture as a diagram — top box is the fast request (notepad + notebook),
bottom box is the filing clerk working in the background:

```
                 ┌─────────────────────────────────────────────┐
  HTTP POST      │  OrderService.placeOrderFast (NEW)           │
  /orders   ───▶ │  1. validate DTO                             │
                 │  2. reserve funds      ── InMemoryLedger     │
                 │  3. match              ── MatchingEngine     │ (exists, ~1M/s)
                 │  4. append event       ── Journal (Redis     │
                 │  5. respond  ◀──────────   Stream, XADD)     │
                 └───────────────┬─────────────────────────────┘
                                 │ (async, off the request path)
                                 ▼
                 ┌─────────────────────────────────────────────┐
                 │  ProjectionWorker (NEW)                      │
                 │  - XREAD batch from the stream               │
                 │  - one DB transaction per batch:             │
                 │      INSERT orders / trades / transactions   │
                 │      UPDATE wallets / positions / markets    │
                 │  - XACK + record last-applied id             │
                 └───────────────┬─────────────────────────────┘
                                 ▼
                            PostgreSQL (read model / audit)
```

**New components:**
- `InMemoryLedger` — authoritative balances + locked funds, in RAM.
- `Journal` — append-only durable log (Redis Stream via `XADD`).
- `ProjectionWorker` — drains the stream into Postgres in batches.
- `RecoveryService` — on boot, rebuild RAM state from Postgres + replay the
  journal tail.

**Reused as-is:** `MatchingEngine` (already in-memory, per-market mutex, ~1M/s),
`PubSubService` (already wraps a Redis client; add stream methods).

---

## 3. Why each piece exists (one line each, in the notepad analogy)

- **InMemoryLedger = the desk notepad for money.** Today's slowest step is the 3
  locked walks to reserve funds; doing it in RAM makes it instant. **Biggest win.**
- **Journal (Redis Stream) = the durable notebook.** How we stay crash-safe without
  the database in the request path. Redis gives ordering + "this line was filed"
  acknowledgements for free, and you already run Redis.
- **ProjectionWorker = the filing clerk.** Moves every database write off the
  request and does them in batches (cheaper than one-at-a-time).
- **RecoveryService = rebuilding the desk after a restart.** Memory is wiped when
  the app restarts, so on boot it reloads balances/orders from the database and
  replays any notebook lines not yet filed — so nothing is lost.

---

## 4. Implementation steps (in order)

### Step 0 — Feature flag (do this first)
Add `FAST_PATH=false` to `.env`. In `OrderController.placeOrder`, branch:
`return fastPath ? orderService.placeOrderFast(...) : orderService.placeOrder(...)`.
This keeps the proven synchronous path intact and lets you A/B benchmark. **Never
delete the old path until the new one is proven.**

### Step 1 — InMemoryLedger (`src/ledger/in-memory-ledger.ts`)
- State: `Map<userId, { balance: number, locked: number }>`.
- Methods: `reserve(userId, amount): boolean` (atomic check-and-deduct, returns
  false if insufficient), `release(userId, amount)`, `applyTradeSettlement(...)`.
- Concurrency: Node is single-threaded, so a synchronous method on the ledger is
  already atomic — no locks needed (this is *why* in-memory is fast). Keep ledger
  ops synchronous and side-effect-free (no `await` inside the critical section).
- Load on boot from `wallets` (see Step 5).
- `ponytail:` numbers are floats here; for money use integer minor-units (paise)
  to avoid FP drift — upgrade path if you extend beyond the PoC.

### Step 2 — Journal (extend `src/redis/pubsub.service.ts`)
Add:
- `appendEvent(event): Promise<string>` → `XADD orders-stream * data <json>`.
- `readBatch(consumerGroup, consumer, count)` → `XREADGROUP … COUNT n BLOCK …`.
- `ackBatch(group, ids)` → `XACK`.
Create the consumer group once on boot (`XGROUP CREATE orders-stream proj $ MKSTREAM`,
ignore BUSYGROUP). Event shape — carry **absolute post-state**, not increments, so
replay is order-independent and idempotent:
```json
{
  "seq": 12345,                     // monotonic, assigned inside the engine's per-market lock
  "type": "ORDER_PLACED",
  "order": { "id": "...", "filledQuantity": 0, "status": "pending", ... },
  "trades": [ { "id":"...", "buyOrderId":"...", "sellOrderId":"...", "price":99, "quantity":1, ... } ],
  "makerUpdates": [ { "id":"...", "filledQuantity": 7, "status": "partial" } ],  // ABSOLUTE values
  "ts": 169
}
```

> **Why absolute state + seq (correctness gap caught on review):** `placeOrderFast`
> matches in memory (sync) but then `await`s the journal append. Two concurrent
> requests can interleave between those two points, so the append order may not
> equal the matching order. If maker fills were journaled as `+= quantity`
> increments, out-of-order or duplicate replay would corrupt them. Carrying the
> **resulting** `filledQuantity`/`status` (a snapshot) makes each event safe to
> apply once, in any order, with `ON CONFLICT`/last-writer-wins. Assign `seq`
> *inside* the engine's per-market critical section so the projector can also
> detect/skip stale updates per order if needed.

### Step 3 — placeOrderFast (`src/order/order.service.ts`)
```
async placeOrderFast(userId, dto):
  validate market active            // from an in-memory market set (cache markets on boot)
  required = side==='BUY' ? price*qty : (100-price)*qty
  if (!ledger.reserve(userId, required)) throw BadRequest('insufficient funds')
  order = buildOrder(userId, dto)               // generate id with uuid
  matchResult = matchingEngine.processOrder(order)   // in memory, existing
  for (trade of matchResult.trades) ledger.applyTradeSettlement(trade, fee)
  await journal.appendEvent({ type:'ORDER_PLACED', order, trades: matchResult.trades })
  return { order, trades: matchResult.trades }   // respond now; DB write happens later
```
Key point: **no DB calls here.** The only `await` is the journal append.

### Step 4 — ProjectionWorker (`src/projection/projection.worker.ts`)
- A NestJS provider implementing `OnModuleInit`; loop: `readBatch` → for the batch,
  open **one** `dataSource.transaction` and replay each event using the existing
  `tradeService`, `walletService`, `positionService`, `orderRepository` calls
  (reuse them — don't rewrite the SQL).
- Apply `makerUpdates` as **absolute** writes (set `filledQuantity`/`status` to the
  event's values, not `+=`), so re-applying a duplicate or out-of-order event is a
  no-op rather than a corruption.
- After commit, `ackBatch`. Make it **idempotent**: orders carry their generated
  UUID, so use `INSERT … ON CONFLICT (id) DO NOTHING` (or check-then-insert) so a
  replay after a crash can't double-apply. Trades likewise carry app-generated UUIDs.
- Run as part of the same process for the PoC (a single `setInterval`/loop). A
  separate process is a Tier-2 concern.

### Step 5 — RecoveryService (`src/recovery/recovery.service.ts`, `OnApplicationBootstrap`)
- Load all `wallets` into `InMemoryLedger`.
- Load `pending`/`partial` orders into the `MatchingEngine` (it already has
  `restoreOrderBook`).
- Cache active `markets` into the in-memory market set.
- The consumer group's pending-entries list (PEL) handles un-acked events: on
  restart the projector re-reads anything not yet acked, so no event is lost.

### Step 6 — Wire it up
- Register the new providers in a module; inject `Journal` + `InMemoryLedger` into
  `OrderService`.
- Keep `MarketGateway`'s `place-order` pointing at the same `placeOrderFast` when
  the flag is on, so WebSocket orders benefit too.

---

## 5. Correctness & safety checklist (do not skip — it's money)

- [ ] **Journal-before-ack:** never respond success before `XADD` resolves.
- [ ] **Order-independent, idempotent events:** events carry **absolute** post-state
      (not increments) and app-generated UUIDs, so replay/reordering after a crash
      can't double-apply or corrupt maker fills. (Caught on review — see §4 Step 2.)
- [ ] **Idempotent projection:** replays must not double-insert (UUID + `ON CONFLICT`).
- [ ] **Single writer of in-memory state:** all ledger/engine mutations happen on
      the Node event loop with no `await` mid-mutation (keeps them atomic).
- [ ] **Funds authority is the ledger, not the DB,** while fast-path is on. The DB
      trails; don't read balances from the DB for decisions during fast-path.
- [ ] **Recovery is tested:** kill the process mid-load, restart, assert DB ends
      consistent with acked events and no double-spend. This is the one test that
      matters most.
- [ ] **Backpressure:** if the stream grows faster than the projector drains,
      monitor `XLEN`; for the PoC, a slower projector just means the DB lags — fine,
      but note it.

---

## 6. How to prove it worked (benchmark plan)

Reuse the existing harness:
1. Baseline: flag **off**, run `k6 run benchmark/k6/06-place-order-multimarket.js`
   → expect ~330 req/s (today's number).
2. Fast path: flag **on**, same script → expect a multiple-x jump (target 2,000–
   10,000 req/s; the ceiling becomes Redis `XADD` + Node, not Postgres).
3. **Durability test:** start `08-stress-orders.js`, kill the app mid-run, restart,
   and verify the projector finishes applying the journal and the DB matches the
   acked events (no lost/duplicated orders). Put the result in `report.md`.
4. Compare p95 latency — it should drop sharply because the request no longer waits
   on locked DB writes.

---

## 7. Effort estimate

| Step | Work | Rough time |
|------|------|-----------:|
| 0 | Feature flag + controller branch | 1–2 h |
| 1 | InMemoryLedger + unit test | 1 day |
| 2 | Journal methods on PubSubService | 0.5 day |
| 3 | placeOrderFast | 0.5–1 day |
| 4 | ProjectionWorker (batch + idempotent) | 2–3 days |
| 5 | RecoveryService + boot wiring | 2 days |
| 6 | Integration + durability/crash test | 2 days |

**Total: ~1.5–2 weeks** for someone familiar with this codebase. The hardest part
isn't the code volume — it's the **crash-recovery correctness** (Step 5 + the
durability test). Budget real time there; that's what separates a toy from a
credible design.

---

## 8. What this PoC deliberately does NOT do (Tier 2, later)

- Multi-instance / horizontal scaling (would shard the journal by market and run
  one projector per partition).
- fsync'd/replicated journal with strict exactly-once (Redis Streams + AOF
  `appendfsync everysec` is "good enough" for the PoC; a real exchange uses a
  replicated log like Kafka or a custom journal).
- Snapshotting to bound recovery time.
- Reconciliation jobs that periodically prove RAM == DB.
- Moving *reads* (`/markets`, order book) onto the in-memory/cache path — easy
  follow-up using the already-written `PubSubService.cacheOrderBook`.

---

## 9. Interview framing (why this plan is the right answer)

> "The synchronous ACID path caps me at ~330 writes/sec — confirmed by ramping to
> 300 VUs and watching throughput plateau while latency climbed. The ceiling is
> Postgres round-trips and row locks, not the CPU (the matching engine does ~1M
> ops/sec in memory). To scale I move state into memory and persist via a durable
> Redis-Stream journal with an async batched projector, keeping crash safety by
> journaling before I ack. That trades a few milliseconds of DB-visibility latency
> for ~10–30× throughput, and it's reversible behind a feature flag."
