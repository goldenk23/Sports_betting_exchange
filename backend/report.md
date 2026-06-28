# Performance Report — Sports Betting Exchange Backend

Plain-language write-up of how the backend performs under load, where its limits
are, and *why*. Every number here was measured on the current architecture with
k6 (REST) and Artillery (WebSocket). The goal is to explain the bottlenecks so a
reader with basic backend knowledge can understand them without guessing.

---

## 1. The setup these numbers were measured on

- **Machine:** 13th Gen Intel Core i5-1340P (16 logical cores), Windows.
- **App:** NestJS, run **compiled** (`node dist/api_main.js`), not `ts-node`.
- **Logging:** quiet (`LOG_LEVEL=warn`, DB query logging off).
- **Database:** a single PostgreSQL on `localhost:5432`, connection pool = 50.
- **Redis:** running in Docker (used for the Socket.IO adapter + pub/sub).
- **Load tool:** k6 (50 virtual users unless noted), Artillery for WebSockets.

> Why this matters: earlier runs under `ts-node` with `LOG_LEVEL=debug` reported
> roughly **half** the throughput. Those were measuring the dev runner and the
> logger, not the app. Always benchmark the compiled build with production-like
> logging — see the "dev overhead" note in §4.

---

## 2. The results at a glance

| # | Test | What it exercises | Throughput | p95 latency |
|---|------|-------------------|-----------:|------------:|
| 01 | `GET /health` | raw HTTP + framework, no DB | ~12,174 req/s | ~5 ms |
| 02 | `GET /wallet` | JWT auth + 1 indexed DB read | ~1,876 req/s | ~31 ms |
| 07 | `GET /markets` | unpaginated list read, no cache | ~592 req/s | ~90 ms |
| 03 | `POST /orders` (1 user) | write + single wallet-row lock | ~80 req/s | high |
| 04 | `POST /orders` (N users) | write, separate wallet rows | ~264 req/s | ~169 ms |
| 06 | `POST /orders` (N markets) | write, no shared locks | ~328 req/s | ~123 ms |
| 09 | `DELETE /orders/:id` | cancel = unlock funds + book remove | ~376 req/s* | ~117 ms |
| 05 | matching (1 maker) | full trade settlement | ~33 req/s (10 VUs) | high |
| 08 | stress ramp 50→300 VUs | find the breaking point | plateau ~334/s | 773 ms @ 300 VUs |
| WS | Socket.IO connect+join+order | real-time gateway | 650 conns, 0 fail | ~0.6 ms emit |

\* test #09 counts place + cancel pairs.

The shape tells the whole story: **the more the request path touches the database
inside a locked transaction, the slower it gets.** Raw HTTP is ~12k/s; one read is
~1.9k/s; a transactional write is ~330/s; a write that also *settles a trade* is
~33/s.

---

## 3. How an order is processed today (a mental picture)

**Picture the database as a back office down the hall.** Every time the code needs
to read or write data, the server has to *walk to that office and back* — about
**10 ms per round trip** on this machine. The catch: when you `POST /orders`, the
server makes that walk **~7 times in a row**, and it **can't reply to you until all
the walks are done**.

Here's the walk list for one order (`order.service.ts → placeOrder`):

| # | The walk | Why |
|---|----------|-----|
| 1 | look up the user | JWT auth checks the user exists (every request) |
| 2 | read the market | is it still open for trading? |
| 3 | lock + read the wallet | reserve the money so it can't be double-spent |
| 4 | update the wallet | subtract the reserved funds |
| 5 | write a transaction record | audit trail of the reservation |
| 6 | insert the order | save the order itself |
| 7 | update the order | record its final status after matching |

(The matching itself happens **in memory** — that part is instant. It's the walks
that cost time.)

👉 **The mental math that explains everything below:**
`7 walks × ~10 ms ≈ ~70–95 ms per order`, even when nobody else is around. And if
the order actually *matches* a trade, it's **12–15 walks** (it also has to update
the other person's wallet and positions). More walks = slower. That's the whole
story.

---

## 4. The bottlenecks, explained simply

Each one below: **what it is in plain words → a picture → the proof from our tests.**
They're ordered biggest-impact first.

### A — The server spends its time *waiting*, not *working* ⭐ (the big one)
**Plain words:** the request just sits there waiting for those ~7 office walks to
finish. The CPU is barely doing anything.
**Picture:** a fast chef who keeps walking to a far pantry for every ingredient.
The chef isn't slow — the walking is.
**Proof:** the same machine does **1,000,000 matches/sec in memory** and **12,000
`/health` req/s** with no database. Add the locked DB walks and it drops to ~330.
So the limit is the *walking* (architecture), **not the machine** (hardware).

### B — Two orders for the same wallet must take turns (row locks)
**Plain words:** to stop double-spending, an order "locks" its wallet row while it
works. Anyone else touching that same wallet must wait.
**Picture:** one physical ledger book per person — only one clerk can hold it at a
time; others queue.
**Proof:** everyone sharing **one** wallet (#03) = ~80/s. Each person with **their
own** wallet (#04) = ~264/s. That **~3×** jump is the queue disappearing.

### C — One market is handled one order at a time (the matching lock)
**Plain words:** the engine matches orders for a given market one-at-a-time, on
purpose (you can't safely match the same order book from two threads at once).
**Picture:** a market has a single cashier. More customers don't get more cashiers
— they just stand in line.
**Proof:** everyone on **one** market (#04) = ~264/s. Each person on **their own**
market (#06) = ~328/s (**+24%**). Spreading across markets adds cashiers.

### D — A matched trade is double the paperwork (settlement)
**Plain words:** when two orders match, the server must update **both** people's
wallets *and* positions — so it locks four rows and makes ~12–15 walks.
**Picture:** a sale needs both the buyer's and seller's ledgers locked at once; if
everyone trades with the *same* seller, that seller's ledger becomes a chokepoint.
**Proof:** matching against a single seller (#05) = only ~33/s, and it jams up
(multi-second waits) at 50 users. Fix = many sellers / many markets (same lesson as B and C).

### E — Every request re-checks the user in the database (JWT lookup)
**Plain words:** on every authenticated call, the auth layer walks to the office
to confirm the user still exists.
**Picture:** showing your ID at the door *every single time*, even seconds apart.
**Why it's kept:** it lets you ban a user instantly. It's a fair trade-off, not
waste — but it's one extra walk on every request.

### F — Only so many doors to the office (connection pool)
**Plain words:** the app can hold a limited number of DB connections at once. If
there are more requests than connections, the extras wait for a free one.
**Picture:** 50 people, but only 20 doors into the back office → 30 stand outside.
**Proof:** widening 20 → 50 doors lifted #04 from ~221 to ~264/s (**+19%**). Real,
but small — which *proved* the pool wasn't the main problem (A–C are).

### G — Reads re-fetch everything, every time (no caching)
**Plain words:** read endpoints always go to Postgres; there's a cache written in
the code but it's **never turned on**. And `GET /markets` returns **all** markets
with no paging.
**Picture:** re-photocopying the entire filing cabinet on every request instead of
keeping a sticky note of the answer.
**Proof:** `/markets` (#07) = ~592/s and gets slower as data grows. Easy wins:
switch on the existing Redis cache; add pagination.

### Already fixed (so, *not* current bottlenecks)
- **Dev-mode overhead:** running un-compiled (`ts-node`) with `debug` logging
  **halved** throughput. Compiling + quiet logs ~**doubled** it, for free.
- **Two databases fighting over one port:** a leftover duplicate caused crashes and
  hid a bug. Consolidated to one.

---

## 5. The breaking point (stress test #08)

Ramping 50 → 300 virtual users, throughput **plateaued at ~334 req/s** and stayed
there — the extra load did **not** increase throughput, it only increased latency
(p95 climbed from ~123 ms at 50 VUs to ~773 ms at 300 VUs). There were **zero
failures**: the system degrades *gracefully* (requests queue and slow down) rather
than crashing. So the practical ceiling on this box is **~330 transactional
writes/sec**, and the "knee" is around 50 concurrent users — beyond that you only
buy latency.

---

## 6. The WebSocket gateway (Artillery)

650 authenticated Socket.IO connections were established over ~34s with **0
failures**; clients joined a market room and placed orders over the socket. Emit
acknowledgements were sub-millisecond. Connection handling and real-time fan-out
are healthy. Note: placing an order *over WebSocket* still calls the same
`placeOrder` path, so it inherits the same ~330/s DB-bound write ceiling — the
socket layer itself is not the limit.

---

## 7. Bugs these load tests uncovered (and fixed)

Load testing wasn't just about numbers — it surfaced three real defects that unit
tests missed because they only appear on the integrated, persisted path:

1. **`transactions.reference_id` was `UUID` in the live DB** but the code writes
   tag strings like `order-pending`. Every order 500'd. Fixed the column to
   `VARCHAR(255)` (matching the entity). *(Found by test #03.)*
2. **The `Trade` entity was never loaded by TypeORM** — its file was named
   `trade.entities.ts` while the entity glob matches `*.entity.ts`. Every real
   trade 500'd with "No metadata for Trade". Renamed to `trade.entity.ts`.
   *(Found by test #05.)*
3. **Short-selling threw despite the code commenting that negative positions are
   allowed.** Completed the documented behavior so a SELL can open a short.
   *(Found by test #05. Note: this permits naked shorts — revisit if the product
   rule is no-shorting.)*

---

## 8. One-line takeaway

The backend is **correctness-first**: synchronous ACID transactions and
pessimistic locks cap it at **~330 writes/sec** on this machine. That's expected
for this design — not a bug and not a hardware limit. The path to 10k+/sec is an
architecture change (in-memory state + a durable journal + async persistence),
described in `rearchitecture_implementation_plan.md`.
