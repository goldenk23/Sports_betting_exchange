# Sports Betting Exchange / Prediction Market Platform
## Complete Engineering Implementation Guide

> A production-grade backend engineering handbook covering system design, matching engines, real-time systems, distributed architecture, and deployment strategies.

---

# TABLE OF CONTENTS

1. [Project Overview](#1-project-overview)
2. [System Design](#2-system-design)
3. [Tech Stack Decisions](#3-tech-stack-decisions)
4. [Complete Database Design](#4-complete-database-design)
5. [Matching Engine Implementation](#5-matching-engine-implementation)
6. [Redis Architecture](#6-redis-architecture)
7. [Real-Time Systems](#7-real-time-systems)
8. [Frontend Implementation](#8-frontend-implementation)
9. [Wallet + Balance System](#9-wallet--balance-system)
10. [Market Settlement](#10-market-settlement)
11. [Concurrency + Consistency](#11-concurrency--consistency)
12. [Scalability](#12-scalability)
13. [Low Latency Optimization](#13-low-latency-optimization)
14. [DevOps + Deployment](#14-devops--deployment)
15. [Testing Strategy](#15-testing-strategy)
16. [Security](#16-security)
17. [Advanced Features](#17-advanced-features)
18. [Project Roadmap](#18-project-roadmap)
19. [Resume + Interview Preparation](#19-resume--interview-preparation)
20. [Learning Resources](#20-learning-resources)

---

# 1. PROJECT OVERVIEW

## 1.1 What Is This Project?

This is a **centralized prediction market / sports betting exchange** where users trade binary contracts on real-world outcomes. Think of it as a hybrid between:

- **Polymarket** (prediction markets on events)
- **Probo** (Indian prediction market app)
- **Zerodha** (Indian stock broker with order books)
- **Binance** (crypto exchange with matching engines)

Users don't bet against the house. They bet **against each other** through an order book. The platform acts as the exchange, matching buyers and sellers, and taking a small commission.

## 1.2 How Prediction Markets Work

A prediction market is a financial market where participants trade contracts whose payoff is tied to the outcome of an uncertain future event.

### The Core Mechanism

```
Event: "Will India win the 2026 World Cup?"

Contract pays: Rs 100 if YES, Rs 0 if NO

Current market price: Rs 63 for YES, Rs 37 for NO

Interpretation: The market believes there is a 63% probability India wins.
```

### Why Prices Represent Probabilities

```
YES price + NO price = Rs 100 (always)

If YES = Rs 63, then NO = Rs 37

This is NOT a coincidence. It's enforced by arbitrage:

Arbitrage scenario:
- If YES = Rs 60 and NO = Rs 50, total = Rs 110
- Buy both for Rs 110, receive Rs 100 guaranteed -> Rs 10 loss
- Rational traders will SELL the overpriced side until prices converge to Rs 100

If YES = Rs 40 and NO = Rs 40, total = Rs 80
- Buy both for Rs 80, receive Rs 100 guaranteed -> Rs 20 profit
- Arbitrageurs buy until prices rise to Rs 100

Market forces ensure: YES + NO = Rs 100
```

### The Trading Flow

```
1. Alice buys 10 YES contracts at Rs 63 each -> Pays Rs 630
2. Bob sells 10 YES contracts at Rs 63 each -> Receives Rs 630

If India WINS:
- Alice receives: 10 x Rs 100 = Rs 1000
- Alice profit: Rs 1000 - Rs 630 = Rs 370
- Bob loses: Rs 370 (he must pay Rs 1000 but only received Rs 630)

If India LOSES:
- Alice receives: Rs 0
- Alice loses: Rs 630
- Bob profit: Rs 630 (he keeps the money, pays nothing)
```

## 1.3 How YES/NO Contracts Work

### Contract Lifecycle

```
Creation --> Trading --> Expiry --> Settlement --> Payout

Admin creates    Users buy/sell   Event resolves   Winners
YES + NO pair    in order book    TRUE or FALSE    paid

Initial:         Price fluctuates  YES wins -> YES=Rs 100
YES = Rs 50      based on supply   NO wins -> NO=Rs 100
NO = Rs 50       and demand        Losers get Rs 0
```

### Contract Mechanics

```
YES Contract:
- Buy at price P
- If event resolves TRUE -> receive Rs 100
- If event resolves FALSE -> receive Rs 0
- Profit if TRUE: Rs 100 - P
- Loss if FALSE: P

NO Contract:
- Buy at price P
- If event resolves FALSE -> receive Rs 100
- If event resolves TRUE -> receive Rs 0
- Profit if FALSE: Rs 100 - P
- Loss if TRUE: P

Key insight: Buying NO at Rs 37 is equivalent to selling YES at Rs 63
```

## 1.4 How Order Books Work

An order book is a real-time list of buy and sell orders for a specific contract, organized by price.

### Order Book Structure

```
Market: "RCB vs CSK - Who wins?"
Contract: YES (RCB wins)
Sellers: who wants to sell YES (bet on RCB) and desires a high price, if RCB wins they will lose money, if RCB loses they will win money
Buyers: who wants to buy YES (bet on RCB) and desires a low price, if RCB wins they will win money, if RCB loses they will lose money

+------------------------+-------------------------+
|         BIDS           |          ASKS           |
|    (Buyers want low)   |    (Sellers want high)  |
+------------------------+-------------------------+
|  Price  |  Quantity    |   Price   |  Quantity   |
+------------------------+-------------------------+
|  Rs 65  |  50          |   Rs 68   |  30         |
|  Rs 64  |  100         |   Rs 69   |  75         |
|  Rs 63  |  200         |   Rs 70   |  150        |
|  Rs 62  |  150         |   Rs 71   |  100        |
|  Rs 61  |  300         |   Rs 72   |  200        |
+------------------------+-------------------------+
|  Best Bid: Rs 65       |   Best Ask: Rs 68       |
|  Spread: Rs 3          |                         |
+------------------------+-------------------------+

Key terms:
- Bid: An order to BUY at a specific price
- Ask (Offer): An order to SELL at a specific price
- Spread: Difference between best bid and best ask (Rs 68 - Rs 65 = Rs 3)
- Depth: Total quantity available at each price level
- Top of Book: Best bid and best ask
```

### How Orders Execute

````
Scenario 1: New BUY order at Rs 68 (market order or aggressive limit)

Order: BUY 40 contracts at whatever cheapest price available 

Matching:
1. Best ask is Rs 68 with 30 quantity -> Match 30 @ Rs 68
2. Next best ask is Rs 69 with 75 quantity -> Match 10 @ Rs 69

Result:
- 30 contracts filled at Rs 68
- 10 contracts filled at Rs 69
- Average fill price: (30*68 + 10*69) / 40 = Rs 68.25
- Order book updated (Rs 68 ask fully consumed, Rs 69 ask reduced to 65)

Scenario 2: New SELL order at market price

Order: SELL 250 contracts at whatever best price available

Matching:
1. Best bid is Rs 65 with 50 quantity -> Match 50 @ Rs 65
2. Next bid is Rs 64 with 100 quantity -> Match 100 @ Rs 64
3. Next bid is Rs 63 with 200 quantity -> Match 100 @ Rs 63 (partial)

Result:
- 50 @ Rs 65, 100 @ Rs 64, 100 @ Rs 63
- Rs 63 bid reduced from 200 to 100
````

## 1.5 How Matching Engines Work

A matching engine is the core component of any exchange. It:

1. **Receives orders** from users
2. **Validates** orders (sufficient balance, valid price, etc.)
3. **Attempts to match** against existing orders in the book
4. **Executes trades** when matches are found
5. **Updates balances** and order states
6. **Broadcasts** trade events to all subscribers

### Matching Algorithm (Price-Time Priority)

```
Rule 1: Price Priority
- Best price always matches first
- Higher bids beat lower bids
- Lower asks beat higher asks

Rule 2: Time Priority
- At the same price, earlier orders match first
- FIFO (First In, First Out) within each price level

Example:
Time T1: User A places BUY 100 @ Rs 60
Time T2: User B places BUY 100 @ Rs 60
Time T3: User C places BUY 100 @ Rs 61
Time T4: User D places SELL 150 @ Rs 60

Matching:
1. Best bid is Rs 61 (User C) -> Match 100 @ Rs 61
2. Remaining 50 from User D
3. Next best bid is Rs 60, time priority -> User A (T1) before User B (T2)
4. Match 50 @ Rs 60 with User A

Result:
- User C: 100 filled @ Rs 61
- User A: 50 filled @ Rs 60, 50 remaining
- User B: 0 filled, still waiting at Rs 60
- User D: 150 filled completely
```

## 1.6 How Real Exchanges Work (Conceptual)

### Production Exchange Architecture

```
Users --> Load Balancer --> API Gateway --> Order Management System
                                                    |
                                    +---------------+---------------+
                                    |               |               |
                              Matching Engine   Risk Engine    Audit Log
                              (In-memory,      (Pre-trade
                               single-thread     checks)
                               per symbol)
                                    |               |               |
                                    +---------------+---------------+
                                                    |
                                    +---------------+---------------+
                                    |               |               |
                               Market Data      Trade          Settlement
                               Publisher       Executor        Engine
                                    |               |               |
                                    +---------------+---------------+
                                                    |
                                          Persistent Storage
                                          (Database + WAL)

 Key Components

- **Matching Engine**
  - Core of the exchange.
  - Matches buy/sell orders.
  - Usually single-threaded per market to avoid race conditions.

- **Single-Threaded Execution**
  - Orders processed one-by-one in exact order.
  - Ensures deterministic and fair execution.
  - Optimized for microsecond latency.

- **Risk Engine**
  - Validates orders before execution.
  - Checks balances, leverage, limits, positions, etc.
  - Prevents invalid trades from entering market.

- **Write-Ahead Logging (WAL)**
  - Saves every order before processing.
  - Enables crash recovery.
  - Guarantees no order loss.

- **Market Data Pipeline**
  - Publishes prices and order book updates.
  - Runs separately so matching engine stays fast.

- **Persistent Storage**
  - Stores trades, balances, logs, and history.
  - Provides durability and auditability.
```

### Why This Project Is Impressive for Backend Engineering

| Skill | Why It Matters |
|-------|---------------|
| **Matching Engine** | Core of any exchange; requires deep understanding of data structures, algorithms, and concurrency |
| **Real-time Systems** | WebSockets, pub/sub, low-latency broadcasting - skills used at Netflix, Uber, Discord |
| **Financial Consistency** | Wallet systems require ACID transactions, audit trails, and zero-tolerance for bugs |
| **Event-Driven Architecture** | Decoupled systems, async processing - used in every large-scale backend |
| **System Design** | Multiple services, data flow, scaling - exactly what FAANG interviews test |
| **Low Latency** | Optimization, profiling, in-memory systems - high-frequency trading skills |
| **Distributed Systems** | Redis, pub/sub, horizontal scaling - production engineering |

Most portfolio projects are CRUD apps. This project is a **real-time event processing system** - the kind of system that powers billion-dollar companies.

---

# 2. SYSTEM DESIGN

## 2.1 High-Level Architecture

```
+-----------------------------------------------------------------------------+
|                           HIGH-LEVEL ARCHITECTURE                            |
+-----------------------------------------------------------------------------+
|                                                                             |
|   +----------+     +----------+     +----------+     +----------+           |
|   |  Web     |     |  Mobile  |     |  Admin   |     |  Bot/API |           |
|   |  Client  |     |  App     |     |  Panel   |     |  Clients |           |
|   +----+-----+     +----+-----+     +----+-----+     +----+-----+           |
|        +                +                +                +                 |
|        +----------------+----------------+----------------+                 |
|                                 |                                           |
|                    +------------+------------+                              |
|                    |     CDN / Load Balancer |                              |
|                    |     (nginx / Cloudflare)|                              |
|                    +------------+------------+                              |
|                                 |                                           |
|              +------------------+------------------+                        |
|              |                  |                  |                        |
|         +----+----+      +-----+-----+      +-----+-----+                  |
|         |  REST   |      | WebSocket |      |  Admin    |                  |
|         |  API    |      |  Gateway  |      |  API      |                  |
|         |  Server |      |  Server   |      |  Server   |                  |
|         +----+----+      +-----+-----+      +-----+-----+                  |
|              +------------------+------------------+                        |
|                                 |                                           |
|                    +------------+------------+                              |
|                    |     Message Broker       |                             |
|                    |     (Redis Pub/Sub)      |                             |
|                    +------------+------------+                              |
|                                 |                                           |
|              +------------------+------------------+                        |
|              |                  |                  |                        |
|         +----+----+      +-----+-----+      +-----+-----+                  |
|         | Trading |      |  Wallet   |      | Settlement|                  |
|         | Engine  |      |  Service  |      |  Service  |                  |
|         +----+----+      +-----+-----+      +-----+-----+                  |
|              +------------------+------------------+                        |
|                                 |                                           |
|                    +------------+------------+                              |
|                    |     PostgreSQL            |                            |
|                    |     (Persistent Storage)  |                            |
|                    +---------------------------+                            |
|                                                                             |
+-----------------------------------------------------------------------------+
```

## 2.2 Component Breakdown

### API Gateway

**Purpose**: Single entry point for all client requests. Routes requests to appropriate services, handles authentication, rate limiting, and request validation.

**Why it exists**:
- Centralized authentication and authorization
- Request validation before hitting business logic ( invalid request should not consume resources, hence rejected at the api gateway itself )
- Rate limiting to prevent abuse ( ex. only 100requests/min allowed )
- Load balancing across multiple instances ( gateway distrubute traffic ascross all server instances )
- API versioning ( can use in all versions of app as millions of users may not update immidiately, so we can support multiple versions of API )

**Scaling considerations**:
- Stateless -> horizontally scalable
- Can run behind nginx/Cloudflare
- Multiple instances with sticky sessions for WebSocket

### Trading Engine

**Purpose**: The heart of the exchange. Manages order books, executes matches, and maintains market state.

**Why it exists**:
- In-memory (RAM access) for microsecond latency (Database is too slow for order matching due to disk access, network calls, and transaction overhead)
- Single-threaded per market for consistency (Orders in one market are processed one at a time to ensure fairness and consistency.)
- Deterministic execution for auditability (Every order results in the same outcome regardless of server load or timing.)

**Scaling considerations**:
- Each market (trading pair) runs independently -> partition by market
- Stateful -> harder to scale horizontally
- Use Redis for state sharing across instances

### WebSocket Gateway

**Purpose**: Real-time bidirectional communication with clients. Broadcasts trades, order book updates, and price changes.It Keeps continuous connections with users and instantly push live market updates to them.

**Why it exists**:
- REST is request-response only; cannot push updates
- WebSockets enable server-initiated messages
- Essential for live trading experience

**Scaling considerations**:
- Stateless connections -> horizontally scalable (Any WebSocket Gateway instance can manage client connections.)
- Need Redis adapter for cross-instance broadcasting (Redis acts like central message distributor, so all WebSocket instances can receive trade events and broadcast to their connected clients.)
- Sticky sessions required for connection affinity (Same client should continue talking to same gateway server.Otherwise client may miss messages if connected to different instance.)

### Redis

**Purpose**: In-memory data store for caching, pub/sub, rate limiting, and temporary state.

**Why it exists**:
- Sub-millisecond read/write latency
- Pub/Sub (publish/subscribe) for real-time event distribution (Redis is a super-fast shared memory system used to quickly store, share, and broadcast live data between different services in a trading platform. For example, when a trade executes, the Trading Engine publishes a message to a Redis channel. All WebSocket Gateway instances subscribe to that channel and receive the message instantly, allowing them to broadcast the update to all connected clients in real-time.)
- Data structures (sorted sets, hashes) perfect for order books
## PostgreSQL

### Purpose

PostgreSQL is the exchange’s permanent and reliable database that safely stores critical financial data like:

- Users
- Wallet balances
- Deposits
- Withdrawals
- Trades
- Transaction history

It acts like the **official financial ledger** of the system.

---

## Why not Redis or in-memory storage?

Financial data is extremely sensitive.

Example:

```text
User balance = ₹1,00,000
```

If the server crashes and this data disappears:

- Huge financial problem
- Legal issues
- Loss of trust

So exchanges need:

- Durable storage
- Correctness
- Recovery guarantees

That is PostgreSQL’s job.

---

## What does "Persistent Storage" mean?

Persistent means:

> Data survives even after restart or crash.

Example:

```text
Server shuts down
Power cut happens
Machine restarts
```

User balances and transaction history still remain safe because PostgreSQL stores data permanently on disk.

---

# ACID Transactions

ACID guarantees safe and reliable financial operations.

---

## Example: Money Transfer

Suppose:

```text
Alice sends ₹1000 to Bob
```

The system must do BOTH:

```text
Alice balance -= 1000
Bob balance += 1000
```

Now imagine the server crashes midway:

```text
Alice balance reduced
BUT
Bob balance not increased
```

Money disappears.

Very dangerous.

ACID prevents this.

Either:
- Everything succeeds
- OR everything rolls back

No partial state is allowed.

---

## A — Atomicity

> Entire operation happens fully or not at all.

Like:
- Either bank transfer completes
- Or entire transfer is cancelled

No half-completed transactions.

---

## C — Consistency

> Database rules always remain valid.

Examples:
- Balances should remain correct
- Relationships between data should stay valid

---

## I — Isolation

Suppose two withdrawals happen simultaneously.

Isolation ensures:
- Operations do not interfere with each other
- Data remains correct even under concurrency

---

## D — Durability

Once the database says:

```text
Transfer successful
```

The data is permanently saved.

Even after:
- Crash
- Restart
- Power failure

---

## Why relational databases fit exchanges well

Financial systems contain many connected entities.

Example relationships:

```text
User
  ↓
Wallet
  ↓
Transactions
  ↓
Trades
```

Relational databases naturally model these relationships.

---

## Example Tables

### Users Table

```text
user_id | name
```

### Wallet Table

```text
wallet_id | user_id | balance
```

### Trades Table

```text
trade_id | buyer_id | seller_id | amount
```

All entities are connected cleanly using relationships.

---

## Why this is useful

You can easily query:

```sql
Show all trades by user X
```

or

```sql
Find wallet balance for this user
```

Relational structure makes such operations reliable and organized.

---

## Audit Trail Requirements

Financial systems must maintain complete history of all actions.

Example questions:

```text
Who transferred money?
When?
From which account?
What balance changed?
```

The exchange must answer these even years later.

This is called an audit trail.

---

## Why audits matter

Audits are important for:

- Regulators
- Fraud detection
- Legal disputes
- Financial compliance

PostgreSQL helps because transactions are:

- Structured
- Durable
- Queryable
- Consistent

So the system can accurately reconstruct historical events.

---

# Important Architecture Insight

Different components handle different responsibilities:

| Component | Main Role |
|---|---|
| Trading Engine RAM | Ultra-fast execution |
| Redis | Fast temporary/shared data |
| PostgreSQL | Permanent financial truth |

---

# Final Intuition

Think of the architecture like this:

## Trading Engine

Like:
> A cashier handling live trades extremely quickly.

---

## Redis

Like:
> A shared whiteboard used for fast communication.

---

## PostgreSQL

Like:
> The official bank ledger permanently recording everything safely.

### Background Workers

**Purpose**: Async processing for non-critical tasks.

**Tasks**:
- Price snapshot generation (every 1s, 1m, 5m, 1h)
- Email notifications
- Trade analytics aggregation
- Market expiry monitoring
- Settlement processing

## 2.3 Order Placement Flow

```
Client                    API Gateway              Trading Engine
  |                          |                         |
  |  POST /order             |                         |
  |------------------------->|                         |
  |                          |  Validate JWT           |
  |                          |  Rate limit check       |
  |                          |  Forward order           |
  |                          |------------------------>|
  |                          |                    Check balance
  |                          |                    Lock funds
  |                          |                    Add to order book
  |                          |                    Attempt match
  |                          |                    Execute trade
  |                          |                    Publish to Redis
  |                          |<------------------------|
  |  Order response          |                         |
  |<-------------------------|                         |

WebSocket Gateway           Redis Pub/Sub           All Subscribers
  |                          |                         |
  |                    Trade event                     |
  |<-------------------------|                         |
  |  Broadcast to room       |                         |
  |--------------------------------------------------->|
  |                                       Client receives live update
```

## 2.4 Full Request Lifecycle

**Phase 1: Client Side**
1. User fills order form (side, price, quantity)
2. Client validates input (price 1-99, quantity > 0)
3. Client attaches JWT token to request
4. POST /api/v1/orders with order payload

**Phase 2: API Gateway**
5. nginx receives request, forwards to API server
6. JWT middleware validates token
7. Throttler checks rate limits
8. Validation pipe checks request schema
9. Request forwarded to OrderController

**Phase 3: Order Service**
10. OrderService receives order DTO
11. Validates market exists and is active
12. Calls WalletService to check/lock funds
13. Creates order record in database (status: PENDING)
14. Sends order to MatchingEngine

**Phase 4: Matching Engine**
15. MatchingEngine receives order
16. Gets OrderBook for this market
17. Checks if order can match (price crosses spread)
18. If matchable: find matching orders, create trade, update balances
19. If not fully matched: add remaining to order book

**Phase 5: Post-Trade**
20. Update market last price and volume
21. Publish trade event to Redis channel
22. Return order confirmation to client

**Phase 6: Real-Time Broadcast**
23. Redis pub/sub delivers event to all WebSocket instances
24. WebSocket Gateway broadcasts to market room
25. All connected clients receive updates

**Phase 7: Async Processing (Background)**
26. Background worker captures price snapshot
27. Analytics service updates volume metrics

---

# 3. TECH STACK DECISIONS

## 3.1 Backend Language: Node.js (NestJS) vs Go vs Rust

### Recommendation: Node.js with NestJS (for this project)

| Criteria | Node.js (NestJS) | Go | Rust |
|----------|-----------------|-----|------|
| Development Speed | Fast (ecosystem, npm) | Medium | Slow (borrow checker) |
| Performance | Good (V8 JIT) | Excellent | Best |
| Concurrency | Good (async/await) | Excellent (goroutines) | Excellent (async) |
| Ecosystem | Largest | Large | Growing |
| Learning Curve | Low (JS) | Medium | Steep |
| Type Safety | Good (TypeScript) | Good | Best |
| WebSocket Support | Excellent (Socket.IO) | Good | Moderate |
| Production Readiness | Proven | Proven | Proven |

### Why Node.js + NestJS

1. **Ecosystem maturity**
   - Socket.IO has the best WebSocket ecosystem
   - NestJS provides enterprise-grade architecture
   - Rich npm ecosystem for every need

2. **Development velocity**
   - You can build the full project in 2-3 months
   - Rust would take 4-6 months for equivalent functionality

3. **Interview relevance**
   - TypeScript is widely used in industry
   - NestJS demonstrates understanding of DI, modules, decorators
   - Same concepts apply to Spring Boot, .NET, etc.

### When to Choose Go

Choose Go when:
- You need raw throughput (100k+ requests/sec)
- You're building infrastructure tools
- Your team knows Go

Go would be better for the matching engine itself if building HFT-grade.

### When to Choose Rust

Choose Rust when:
- You need zero-cost abstractions
- Memory safety is critical (no GC pauses)
- Latency must be sub-microsecond

Rust would be better for production matching engine (Jane Street, HRT use Rust/C++).

### The Honest Truth for Interviews

For a portfolio project targeting placements, Node.js + NestJS is the RIGHT choice because:

1. You'll actually FINISH the project
2. You can focus on ARCHITECTURE not language fights
3. Interviewers care about SYSTEM DESIGN, not language
4. TypeScript demonstrates type-safe engineering

If asked "why not Go/Rust?" in interviews:

> "I chose Node.js for development velocity and ecosystem maturity. The bottleneck in this system is not CPU - it's I/O (database, network). Node.js handles I/O-bound workloads excellently with its async model. If this were a production HFT system with sub-microsecond requirements, I'd use Rust or C++ for the matching engine. For this scale (thousands of concurrent users), Node.js is the pragmatic choice."

## 3.2 Why Redis Is Necessary

Redis serves 5 critical roles:

1. **IN-MEMORY ORDER BOOKS** - Order books need sub-millisecond access. PostgreSQL would be too slow (disk I/O).

2. **PUB/SUB FOR REAL-TIME EVENTS** - Multiple WebSocket servers need to share events. Redis pub/sub is the standard solution.

3. **CACHING** - Market data, user profiles, order history. Reduces database load by 80-90%.

4. **RATE LIMITING** - Sliding window counters. Per-user, per-IP rate limits. Atomic increment operations.

5. **SESSION/STATE STORAGE** - WebSocket connection tracking. User session data. Distributed lock management.

Without Redis:
- Order book lookups: ~5ms (PostgreSQL) -> ~0.1ms (Redis)
- Real-time broadcasts: impossible across multiple servers
- Rate limiting: would require database hits per request

## 3.3 Why PostgreSQL

PostgreSQL is chosen for:

1. **ACID COMPLIANCE** - Financial transactions MUST be atomic. Wallet updates cannot be "eventually consistent".

2. **RELATIONAL MODEL** - Users -> Wallets -> Transactions (1:1:many). Foreign key constraints prevent orphan records.

3. **JSONB SUPPORT** - Store flexible metadata in transactions. Query within JSONB fields when needed.

4. **ADVANCED FEATURES** - Row-level locking (SELECT ... FOR UPDATE). Advisory locks. Materialized views. Partitioning.

5. **PRODUCTION RELIABILITY** - Used by every major fintech company. Point-in-time recovery. Replication.

Why not MongoDB? No ACID guarantees across documents. No foreign key constraints.

Why not MySQL? PostgreSQL has better JSONB support, better concurrent write performance, more advanced indexing.

## 3.4 Why WebSockets

WebSockets are essential because:

1. **SERVER-INITIATED COMMUNICATION**
   - REST: Client must POLL for updates
   - WebSocket: Server PUSHES updates instantly
   - Polling latency: 1-5 seconds. WebSocket latency: < 100ms

2. **BIDIRECTIONAL** - Client can send orders over WebSocket. Server can push updates over same connection.

3. **LOW OVERHEAD** - HTTP: ~500 bytes headers per request. WebSocket: 2-14 bytes per frame after handshake.

4. **PERSISTENT CONNECTION** - No connection setup per message. Server knows when client disconnects.

### Why REST + WebSockets Together

**REST for:**
- Authentication (login, register)
- Historical data (trade history, price charts)
- CRUD operations (profile, settings)
- Idempotent operations

**WebSockets for:**
- Live order book updates
- Real-time trade notifications
- Price movement streaming
- Portfolio changes

This hybrid approach is industry standard:
- Binance: REST for history, WebSocket for live data
- Zerodha: REST for orders, WebSocket for ticks
- Discord: REST for messages, WebSocket for presence

## 3.5 Scaling Architecture Evolution

```
Phase 1 (Single Server): ~1,000 concurrent users
+--------------------------------------+
|  Single Server                       |
|  |-- API Server (NestJS)             |
|  |-- WebSocket Server (Socket.IO)    |
|  |-- Matching Engine (In-memory)     |
|  |-- PostgreSQL (local)              |
|  +-- Redis (local)                   |
+--------------------------------------+

Phase 2 (Separated Services): ~10,000 concurrent users
+------------+  +------------+  +------------+
|  API Srv 1 |  |  WS Srv 1  |  |  WS Srv 2  |
|  API Srv 2 |  +------------+  +------------+
+------------+
       |                 |                 |
       +--------+--------+--------+--------+
                |                 |
         +-----+-----+     +-----+-----+
         | PostgreSQL|     |   Redis   |
         +-----------+     +-----------+

Phase 3 (Fully Distributed): ~100,000+ concurrent users
- Load Balancer (nginx)
- Multiple API instances (stateless)
- Multiple WebSocket instances (with Redis adapter)
- Redis Cluster (6 nodes: 3 primary, 3 replica)
- PostgreSQL Primary + 2 Read Replicas + PgBouncer
- Matching Engine (1 per market, partitioned)
- Background Workers (Kafka consumers)
```

---

# 4. COMPLETE DATABASE DESIGN

## 4.1 Entity Relationship Overview

The database is split into two independent sub-domains connected only through `users`:

```
┌──────────────────────────────────────────────────────────────┐
│                    DATABASE DOMAINS                          │
├─────────────────────────┬────────────────────────────────────┤
│    FINANCIAL DOMAIN     │         TRADING DOMAIN             │
│  (money in/out)         │     (betting & matching)           │
│                         │                                    │
│  users ──(1:1)── wallets│  users                             │
│                │        │    │                               │
│            (1:N)        │    │ (1:N)                         │
│                │        │    ▼                               │
│           transactions  │  markets                           │
│                         │    │                               │
│                         │    │──(1:N)── orders ──(1:N)── trades
│                         │    │              │                │
│                         │    │              │ (N:1)          │ (N:1)
│                         │    │              ▼                ▼
│                         │    │──(1:N)── price_snapshots   users
│                         │    │──(1:N)── settlements          │
└─────────────────────────┴────────────────────────────────────┘
```

### Entity Definitions

| Entity | Domain | Purpose |
|--------|--------|---------|
| **users** | Both | Central identity — connects financial & trading domains |
| **wallets** | Financial | One wallet per user; holds available & locked balances |
| **transactions** | Financial | Immutable ledger — every balance change is a row (audit trail) |
| **markets** | Trading | A specific bettable event (e.g., "India vs Pakistan — Winner") with YES/NO outcomes |
| **orders** | Trading | A user's intent to buy or sell a contract at a given price |
| **trades** | Trading | A matched pair of orders — the executed exchange |
| **price_snapshots** | Trading | Time-series price data for charting & analytics |
| **settlements** | Trading | Resolution record — which outcome won, what was paid out |

### What is a Market?

A **market** is a specific bettable event with two possible outcomes (YES / NO).

**Examples:**
- "Manchester United vs Liverpool — Match Winner" (outcomes: MU win, Draw, Liverpool win)
- "Total goals over/under 2.5" (outcomes: Over, Under)
- "Will BTC hit $100K by Dec 2026?" (outcomes: Yes, No)

Each market has a title, slug, category, expiry time, status (draft → active → settled), and tracks live prices (`yes_price`, `no_price`, `best_bid`, `best_ask`, `spread`).

### What is Settlement?

**Settlement** is the process of resolving a market after the event concludes:

1. Market closes to new orders
2. Admin (or oracle) declares the winning outcome — stored as `resolution` (boolean) in both `markets` and `settlements`
3. The system calculates payouts: winners receive ₹100 × quantity; losers receive ₹0
4. Wallet balances are updated (one `settlement_payout` or `settlement_loss` transaction per position)
5. Market status changes to `settled`

The `settlements` table tracks: which market, what won, total payout, processed vs total positions, start/completion time, and any errors — making it fully auditable.

## 4.2 Complete SQL Schema

```sql
-- ENUMS
CREATE TYPE user_status AS ENUM ('active', 'suspended', 'deleted');
CREATE TYPE market_status AS ENUM ('draft', 'active', 'paused', 'settling', 'settled', 'cancelled');
CREATE TYPE market_category AS ENUM ('sports', 'crypto', 'politics', 'entertainment', 'weather', 'finance', 'other');
CREATE TYPE order_side AS ENUM ('buy', 'sell');
CREATE TYPE order_type AS ENUM ('market', 'limit');
CREATE TYPE order_status AS ENUM ('pending', 'open', 'partially_filled', 'filled', 'cancelled', 'rejected', 'expired');
CREATE TYPE contract_type AS ENUM ('yes', 'no');
CREATE TYPE transaction_type AS ENUM (
    'deposit', 'withdrawal', 'order_placed', 'order_cancelled',
    'order_expired', 'trade_buy', 'trade_sell',
    'settlement_payout', 'settlement_loss', 'admin_adjustment', 'fee'
);

-- USERS
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    name VARCHAR(100),
    avatar_url TEXT,
    status user_status DEFAULT 'active',
    kyc_verified BOOLEAN DEFAULT FALSE,
    last_login_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_status ON users(status);

-- WALLETS
CREATE TABLE wallets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    available_balance DECIMAL(15, 2) NOT NULL DEFAULT 0.00 CHECK (available_balance >= 0),
    locked_balance DECIMAL(15, 2) NOT NULL DEFAULT 0.00 CHECK (locked_balance >= 0),
    total_deposited DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    total_withdrawn DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    total_pnl DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    version INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_wallets_user_id ON wallets(user_id);

-- TRANSACTIONS (Immutable Ledger)
CREATE TABLE transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    wallet_id UUID NOT NULL REFERENCES wallets(id),
    user_id UUID NOT NULL REFERENCES users(id),
    type transaction_type NOT NULL,
    amount DECIMAL(15, 2) NOT NULL,
    balance_before DECIMAL(15, 2) NOT NULL,
    balance_after DECIMAL(15, 2) NOT NULL,
    locked_balance_change DECIMAL(15, 2) DEFAULT 0.00,
    reference_type VARCHAR(50),
    reference_id UUID,
    metadata JSONB DEFAULT '{}',
    description TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_transactions_wallet_id ON transactions(wallet_id);
CREATE INDEX idx_transactions_user_id ON transactions(user_id);
CREATE INDEX idx_transactions_type ON transactions(type);
CREATE INDEX idx_transactions_created_at ON transactions(created_at DESC);
CREATE INDEX idx_transactions_created_at_user ON transactions(user_id, created_at DESC);

-- MARKETS
CREATE TABLE markets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(255) NOT NULL,
    slug VARCHAR(255) NOT NULL UNIQUE,
    description TEXT,
    category market_category NOT NULL DEFAULT 'other',
    image_url TEXT,
    expiry_time TIMESTAMP NOT NULL,
    status market_status DEFAULT 'draft',
    resolution BOOLEAN,
    resolved_at TIMESTAMP,
    yes_price DECIMAL(15, 2) DEFAULT 50.00,
    no_price DECIMAL(15, 2) DEFAULT 50.00,
    last_trade_price DECIMAL(15, 2),
    last_trade_at TIMESTAMP,
    volume_24h BIGINT DEFAULT 0,
    total_volume BIGINT DEFAULT 0,
    total_trades BIGINT DEFAULT 0,
    best_bid DECIMAL(15, 2),
    best_ask DECIMAL(15, 2),
    spread DECIMAL(15, 2),
    created_by UUID REFERENCES users(id),
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_markets_status ON markets(status);
CREATE INDEX idx_markets_category ON markets(category);
CREATE INDEX idx_markets_expiry ON markets(expiry_time);
CREATE INDEX idx_markets_slug ON markets(slug);
CREATE INDEX idx_markets_active_expiry ON markets(status, expiry_time) WHERE status = 'active';

-- ORDERS
CREATE TABLE orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    market_id UUID NOT NULL REFERENCES markets(id),
    user_id UUID NOT NULL REFERENCES users(id),
    side order_side NOT NULL,
    type order_type NOT NULL,
    contract_type contract_type NOT NULL,
    price DECIMAL(15, 2) NOT NULL CHECK (price >= 1 AND price <= 99),
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    filled_quantity INTEGER NOT NULL DEFAULT 0 CHECK (filled_quantity >= 0 AND filled_quantity <= quantity),
    status order_status DEFAULT 'pending',
    average_fill_price DECIMAL(15, 2) DEFAULT 0.00,
    total_filled_value DECIMAL(15, 2) DEFAULT 0.00,
    cancelled_at TIMESTAMP,
    expires_at TIMESTAMP,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_orders_market_id ON orders(market_id);
CREATE INDEX idx_orders_user_id ON orders(user_id);
CREATE INDEX idx_orders_status ON orders(status);
CREATE INDEX idx_orders_market_status ON orders(market_id, status);
CREATE INDEX idx_orders_market_side_status ON orders(market_id, side, status);
CREATE INDEX idx_orders_created_at ON orders(created_at DESC);
CREATE INDEX idx_orders_open_market ON orders(market_id, price, created_at)
    WHERE status IN ('open', 'partially_filled');

-- TRADES (Immutable)
CREATE TABLE trades (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    market_id UUID NOT NULL REFERENCES markets(id),
    buy_order_id UUID NOT NULL REFERENCES orders(id),
    sell_order_id UUID NOT NULL REFERENCES orders(id),
    buyer_id UUID NOT NULL REFERENCES users(id),
    seller_id UUID NOT NULL REFERENCES users(id),
    contract_type contract_type NOT NULL,
    price DECIMAL(15, 2) NOT NULL,
    quantity INTEGER NOT NULL,
    total_value DECIMAL(15, 2) NOT NULL,
    buyer_fee DECIMAL(15, 2) DEFAULT 0.00,
    seller_fee DECIMAL(15, 2) DEFAULT 0.00,
    taker_order_id UUID,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_trades_market_id ON trades(market_id);
CREATE INDEX idx_trades_buyer_id ON trades(buyer_id);
CREATE INDEX idx_trades_seller_id ON trades(seller_id);
CREATE INDEX idx_trades_market_created ON trades(market_id, created_at DESC);
CREATE INDEX idx_trades_user_created ON trades(buyer_id, created_at DESC);

-- SETTLEMENTS
CREATE TABLE settlements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    market_id UUID NOT NULL UNIQUE REFERENCES markets(id),
    status VARCHAR(20) DEFAULT 'pending',
    resolution BOOLEAN NOT NULL,
    total_payout DECIMAL(15, 2) DEFAULT 0.00,
    winning_contract_type contract_type NOT NULL,
    processed_positions INTEGER DEFAULT 0,
    total_positions INTEGER DEFAULT 0,
    started_at TIMESTAMP,
    completed_at TIMESTAMP,
    error_message TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- POSITIONS (For portfolio queries)
CREATE TABLE positions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id),
    market_id UUID NOT NULL REFERENCES markets(id),
    contract_type contract_type NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 0,
    average_entry_price DECIMAL(15, 2) DEFAULT 0.00,
    total_cost DECIMAL(15, 2) DEFAULT 0.00,
    realized_pnl DECIMAL(15, 2) DEFAULT 0.00,
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, market_id, contract_type)
);
CREATE INDEX idx_positions_user_id ON positions(user_id);
CREATE INDEX idx_positions_market_id ON positions(market_id);

-- PRICE SNAPSHOTS (For charts)
CREATE TABLE price_snapshots (
    id BIGSERIAL PRIMARY KEY,
    market_id UUID NOT NULL REFERENCES markets(id),
    yes_price DECIMAL(15, 2) NOT NULL,
    no_price DECIMAL(15, 2) NOT NULL,
    volume BIGINT DEFAULT 0,
    snapshot_time TIMESTAMP NOT NULL,
    interval_type VARCHAR(10) NOT NULL,
    open_price DECIMAL(15, 2),
    high_price DECIMAL(15, 2),
    low_price DECIMAL(15, 2),
    close_price DECIMAL(15, 2),
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_price_snapshots_market_time ON price_snapshots(market_id, snapshot_time DESC);
CREATE INDEX idx_price_snapshots_market_interval ON price_snapshots(market_id, interval_type, snapshot_time DESC);
```

## 4.3 Indexing Strategy

**COMPOSITE INDEXES:**

1. `idx_orders_open_market (market_id, price, created_at) WHERE status IN ('open', 'partially_filled')`
   - Purpose: Finding matching orders in the book
   - Covers the exact query pattern for matching

2. `idx_trades_market_created (market_id, created_at DESC)`
   - Purpose: Trade history for a market
   - Query: `SELECT * FROM trades WHERE market_id = ? ORDER BY created_at DESC LIMIT 50`

3. `idx_price_snapshots_market_interval (market_id, interval_type, snapshot_time DESC)`
   - Purpose: Chart data retrieval

**PARTIAL INDEXES:**

- `idx_markets_active_expiry ON markets(status, expiry_time) WHERE status = 'active'`
  - Only index active markets (smaller, faster)

**COVERING INDEXES:**

```sql
CREATE INDEX idx_orders_matching_covering ON orders(market_id, side, price, created_at)
    INCLUDE (quantity, filled_quantity, user_id)
    WHERE status IN ('open', 'partially_filled');
```
This allows index-only scans - no table lookup needed.

## 4.4 Optimization Strategies

1. **PARTITIONING FOR LARGE TABLES** - When trades exceeds 10M rows, partition by month:
```sql
CREATE TABLE trades PARTITION BY RANGE (created_at);
CREATE TABLE trades_2025_q1 PARTITION OF trades
    FOR VALUES FROM ('2025-01-01') TO ('2025-04-01');
```

2. **CONNECTION POOLING** - Use PgBouncer to manage connections. PostgreSQL has connection overhead; pooling reuses connections.

3. **READ REPLICAS** - Primary for writes + critical reads. Replica 1 for portfolio queries. Replica 2 for analytics.

4. **MATERIALIZED VIEWS** - For dashboard aggregations that don't need real-time accuracy.

## 4.5 Storage Estimates

- Per trade: ~200 bytes. 100K trades/day = 20MB/day = 7.3GB/year
- Per transaction: ~300 bytes. 500K transactions/day = 150MB/day = 55GB/year
- Price snapshots: 100 markets x 86400/day x 100 bytes = 864MB/day
- Total for 1 year at 1M trades/day: ~200GB (PostgreSQL handles this easily with partitioning)

---

# 5. MATCHING ENGINE IMPLEMENTATION

## 5.1 Core Concepts Deep Dive

### Bids and Asks

```
BID (Buy Order):
- "I want to BUY at price P or better"
- Better = higher price (willing to pay more)
- Sorted DESCENDING by price (highest first)

ASK (Sell Order):
- "I want to SELL at price P or better"
- Better = lower price (willing to accept less)
- Sorted ASCENDING by price (lowest first)

Example Order Book:

BIDS (buyers)                    ASKS (sellers)
+---------------------+          +---------------------+
| Price | Qty | Total |          | Price | Qty | Total |
+---------------------+          +---------------------+
|  65   | 100 | 100   |          |  68   |  50 |  50   |
|  64   | 200 | 300   |          |  69   | 100 | 150   |
|  63   | 150 | 450   |          |  70   | 200 | 350   |
|  62   | 300 | 750   |          |  71   | 150 | 500   |
+---------------------+          +---------------------+

Best Bid: 65 (highest price someone will pay)
Best Ask: 68 (lowest price someone will accept)
Spread: 68 - 65 = 3
```

### Market Orders vs Limit Orders

**LIMIT ORDER:** "I want to buy/sell at THIS price or better"
- BUY 100 @ 65 (limit) -> Will only execute at price 65 or lower
- Guarantees price, NOT execution

**MARKET ORDER:** "I want to buy/sell RIGHT NOW at any price"
- BUY 100 (market) -> Executes immediately against best available asks
- Guarantees execution, NOT price
- Danger: If order book is thin, slippage can be severe

### Order Priority (Price-Time Priority)

This is the GOLDEN RULE of all exchanges.

**RULE 1: PRICE PRIORITY** - Higher bids always beat lower bids. Lower asks always beat higher asks.

**RULE 2: TIME PRIORITY** - At the same price, earlier orders execute first (FIFO).

```
Time 10:00:00  Alice: BUY 100 @ 65
Time 10:00:01  Bob:   BUY 100 @ 65
Time 10:00:02  Carol: BUY 100 @ 66
Time 10:00:03  Dave:  SELL 150 @ 65

Matching:
1. Best bid is 66 (Carol) -> match 100 @ 66
2. Remaining 50 from Dave
3. Next best bid is 65, time priority -> Alice (10:00:00) before Bob (10:00:01)
4. Match 50 @ 65 with Alice

Result:
Carol: 100 filled @ 66
Alice: 50 filled @ 65, 50 still open
Bob: 0 filled, still waiting @ 65
Dave: 150 filled completely
```

### Liquidity and Spread

**LIQUIDITY:** How easily an asset can be bought/sold without moving the price.

High liquidity (good): Bids: 1000 @ 65, 2000 @ 64 -> Can trade 1000 contracts with only 1 point slippage

Low liquidity (bad): Bids: 10 @ 65, 5 @ 60 -> Trading 20 contracts moves price by 5+ points

**SPREAD:** Difference between best bid and best ask.

Tight spread (good): Bid 65, Ask 66 -> Spread = 1. Market is efficient, low trading cost.
Wide spread (bad): Bid 60, Ask 70 -> Spread = 10. Market is illiquid, high trading cost.

## 5.2 Data Structures

```
ORDER BOOK DATA STRUCTURES:

PriceLevel (each price point)
+-------------------------------------+
|  price: number                      |
|  orders: Queue<Order>  (FIFO)       |
|  totalQuantity: number              |
|  orderCount: number                 |
+-------------------------------------+

OrderBook
+---------------------------------------------------------------------+
|  bids: Map<price, PriceLevel>  (sorted descending)                  |
|  asks: Map<price, PriceLevel>  (sorted ascending)                   |
|  orderIndex: Map<orderId, Order>  (O(1) lookup)                     |
|  lastTradePrice: number                                             |
|  totalVolume: number                                                |
+---------------------------------------------------------------------+

Why these structures?
- Map<price, PriceLevel>: O(1) access to any price level
- Queue<Order> within each level: FIFO ensures time priority
- Map<orderId, Order>: O(1) lookup by order ID for cancellation
```

## 5.3 TypeScript Implementation

```typescript
// src/matching-engine/types.ts

export enum OrderSide {
  BUY = 'buy',
  SELL = 'sell',
}

export enum OrderType {
  MARKET = 'market',
  LIMIT = 'limit',
}

export enum OrderStatus {
  PENDING = 'pending',
  OPEN = 'open',
  PARTIALLY_FILLED = 'partially_filled',
  FILLED = 'filled',
  CANCELLED = 'cancelled',
  REJECTED = 'rejected',
}

export enum ContractType {
  YES = 'yes',
  NO = 'no',
}

export interface Order {
  id: string;
  marketId: string;
  userId: string;
  side: OrderSide;
  type: OrderType;
  contractType: ContractType;
  price: number;
  quantity: number;
  filledQuantity: number;
  status: OrderStatus;
  averageFillPrice: number;
  createdAt: Date;
}

export interface Trade {
  id: string;
  marketId: string;
  buyOrderId: string;
  sellOrderId: string;
  buyerId: string;
  sellerId: string;
  contractType: ContractType;
  price: number;
  quantity: number;
  totalValue: number;
  buyerFee: number;
  sellerFee: number;
  createdAt: Date;
}

export interface PriceLevel {
  price: number;
  orders: Order[];
  totalQuantity: number;
}
```

```typescript
// src/matching-engine/order-book.ts

import { Order, OrderSide, OrderStatus, PriceLevel } from './types';

export interface BookFill {
  order: Order;
  price: number;
  quantity: number;
}

export class OrderBook {
  private bids: Map<number, PriceLevel> = new Map();
  private asks: Map<number, PriceLevel> = new Map();
  private orderIndex: Map<string, Order> = new Map();
  private lastTradePrice: number | null = null;
  private totalVolume: number = 0;

  getBestBid(): number | null {
    if (this.bids.size === 0) return null;
    return Math.max(...this.bids.keys());
  }

  getBestAsk(): number | null {
    if (this.asks.size === 0) return null;
    return Math.min(...this.asks.keys());
  }

  getSpread(): number | null {
    const bestBid = this.getBestBid();
    const bestAsk = this.getBestAsk();
    if (bestBid === null || bestAsk === null) return null;
    return bestAsk - bestBid;
  }

  addOrder(order: Order): void {
    const remainingQty = order.quantity - order.filledQuantity;
    if (remainingQty <= 0) return;

    const levels = order.side === OrderSide.BUY ? this.bids : this.asks;
    if (!levels.has(order.price)) {
      levels.set(order.price, { price: order.price, orders: [], totalQuantity: 0 });
    }

    const level = levels.get(order.price)!;
    level.orders.push(order);
    level.totalQuantity += remainingQty;
    this.orderIndex.set(order.id, order);
  }

  removeOrder(orderId: string): Order | null {
    const order = this.orderIndex.get(orderId);
    if (!order) return null;

    const levels = order.side === OrderSide.BUY ? this.bids : this.asks;
    const level = levels.get(order.price);
    if (!level) return null;

    level.orders = level.orders.filter((o) => o.id !== orderId);
    level.totalQuantity = level.orders.reduce(
      (sum, o) => sum + (o.quantity - o.filledQuantity), 0
    );

    if (level.orders.length === 0) levels.delete(order.price);
    this.orderIndex.delete(orderId);
    return order;
  }

  canMatchBuy(buyPrice: number): boolean {
    const bestAsk = this.getBestAsk();
    return bestAsk !== null && bestAsk <= buyPrice;
  }

  canMatchSell(sellPrice: number): boolean {
    const bestBid = this.getBestBid();
    return bestBid !== null && bestBid >= sellPrice;
  }

  fillFromAsks(quantity: number, maxPrice: number): BookFill[] {
    const fills: BookFill[] = [];
    let remaining = quantity;

    while (remaining > 0) {
      const bestAskPrice = this.getBestAsk();
      if (bestAskPrice === null || bestAskPrice > maxPrice) break;

      const level = this.asks.get(bestAskPrice)!;
      this.fillFromLevel(level, this.asks, remaining, fills);
      remaining = quantity - fills.reduce((sum, fill) => sum + fill.quantity, 0);
    }

    return fills;
  }

  fillFromBids(quantity: number, minPrice: number): BookFill[] {
    const fills: BookFill[] = [];
    let remaining = quantity;

    while (remaining > 0) {
      const bestBidPrice = this.getBestBid();
      if (bestBidPrice === null || bestBidPrice < minPrice) break;

      const level = this.bids.get(bestBidPrice)!;
      this.fillFromLevel(level, this.bids, remaining, fills);
      remaining = quantity - fills.reduce((sum, fill) => sum + fill.quantity, 0);
    }

    return fills;
  }

  private fillFromLevel(
    level: PriceLevel,
    levels: Map<number, PriceLevel>,
    maxQuantity: number,
    fills: BookFill[]
  ): void {
    let remaining = maxQuantity;

    while (remaining > 0 && level.orders.length > 0) {
      const passiveOrder = level.orders[0];
      const availableQty = passiveOrder.quantity - passiveOrder.filledQuantity;
      const fillQty = Math.min(remaining, availableQty);

      this.applyFill(passiveOrder, fillQty, level.price);
      level.totalQuantity -= fillQty;
      fills.push({ order: passiveOrder, price: level.price, quantity: fillQty });
      remaining -= fillQty;

      if (passiveOrder.filledQuantity >= passiveOrder.quantity) {
        level.orders.shift();
        this.orderIndex.delete(passiveOrder.id);
      }
    }

    if (level.orders.length === 0) levels.delete(level.price);
  }

  private applyFill(order: Order, fillQty: number, fillPrice: number): void {
    const previousFilled = order.filledQuantity;
    const previousValue = order.averageFillPrice * previousFilled;
    const newFilled = previousFilled + fillQty;

    order.filledQuantity = newFilled;
    order.averageFillPrice = (previousValue + fillPrice * fillQty) / newFilled;
    order.status = newFilled >= order.quantity
      ? OrderStatus.FILLED
      : OrderStatus.PARTIALLY_FILLED;
  }

  getSnapshot(levels: number = 20) {
    const sortedBids = Array.from(this.bids.values())
      .sort((a, b) => b.price - a.price)
      .slice(0, levels)
      .map((l) => ({ price: l.price, totalQuantity: l.totalQuantity }));

    const sortedAsks = Array.from(this.asks.values())
      .sort((a, b) => a.price - b.price)
      .slice(0, levels)
      .map((l) => ({ price: l.price, totalQuantity: l.totalQuantity }));

    return {
      bids: sortedBids,
      asks: sortedAsks,
      spread: this.getSpread(),
      lastTradePrice: this.lastTradePrice,
      totalVolume: this.totalVolume,
    };
  }

  setLastTradePrice(price: number): void {
    this.lastTradePrice = price;
  }

  addVolume(quantity: number): void {
    this.totalVolume += quantity;
  }
}
```

## 5.4 Matching Engine Implementation

```typescript
// src/matching-engine/matching-engine.ts

import { OrderBook, BookFill } from './order-book';
import { Order, Trade, OrderSide, OrderType, OrderStatus } from './types';
import { v4 as uuidv4 } from 'uuid';

export interface MatchResult {
  trades: Trade[];
  remainingOrder: Order | null;
  remainingQuantity: number;
}

export class MatchingEngine {
  private orderBooks: Map<string, OrderBook> = new Map();
  private feeBps: number = 20; // 0.2% fee
  private maxSlippage: number = 5; // price points

  getOrderBook(marketId: string): OrderBook {
    if (!this.orderBooks.has(marketId)) {
      this.orderBooks.set(marketId, new OrderBook());
    }
    return this.orderBooks.get(marketId)!;
  }

  processOrder(order: Order): MatchResult {
    const orderBook = this.getOrderBook(order.marketId);

    if (order.type === OrderType.MARKET) {
      return this.executeMarketOrder(order, orderBook);
    }

    return this.executeLimitOrder(order, orderBook);
  }

  private executeLimitOrder(order: Order, orderBook: OrderBook): MatchResult {
    const trades: Trade[] = [];

    if (order.side === OrderSide.BUY) {
      const fills = orderBook.fillFromAsks(
        order.quantity - order.filledQuantity,
        order.price
      );
      trades.push(...this.createTradesFromFills(order, fills, OrderSide.BUY));
    } else {
      const fills = orderBook.fillFromBids(
        order.quantity - order.filledQuantity,
        order.price
      );
      trades.push(...this.createTradesFromFills(order, fills, OrderSide.SELL));
    }

    const remainingQty = order.quantity - order.filledQuantity;
    if (remainingQty > 0) {
      order.status = order.filledQuantity > 0
        ? OrderStatus.PARTIALLY_FILLED
        : OrderStatus.OPEN;
      orderBook.addOrder(order);
    } else {
      order.status = OrderStatus.FILLED;
    }

    this.recordMarketStats(orderBook, trades);

    return {
      trades,
      remainingOrder: remainingQty > 0 ? order : null,
      remainingQuantity: remainingQty,
    };
  }

  private executeMarketOrder(order: Order, orderBook: OrderBook): MatchResult {
    const trades: Trade[] = [];

    if (order.side === OrderSide.BUY) {
      const maxAcceptablePrice = order.price + this.maxSlippage;
      const fills = orderBook.fillFromAsks(order.quantity, maxAcceptablePrice);
      trades.push(...this.createTradesFromFills(order, fills, OrderSide.BUY));
    } else {
      const minAcceptablePrice = order.price - this.maxSlippage;
      const fills = orderBook.fillFromBids(order.quantity, minAcceptablePrice);
      trades.push(...this.createTradesFromFills(order, fills, OrderSide.SELL));
    }

    const remainingQty = order.quantity - order.filledQuantity;
    if (remainingQty > 0) {
      order.status = order.filledQuantity > 0
        ? OrderStatus.PARTIALLY_FILLED
        : OrderStatus.CANCELLED;
    } else {
      order.status = OrderStatus.FILLED;
    }

    this.recordMarketStats(orderBook, trades);

    return {
      trades,
      remainingOrder: null, // market orders never rest on the book
      remainingQuantity: remainingQty,
    };
  }

  private createTradesFromFills(
    activeOrder: Order,
    fills: BookFill[],
    activeSide: OrderSide
  ): Trade[] {
    const trades: Trade[] = [];

    for (const fill of fills) {
      this.applyFill(activeOrder, fill.quantity, fill.price);

      const buyOrder = activeSide === OrderSide.BUY ? activeOrder : fill.order;
      const sellOrder = activeSide === OrderSide.SELL ? activeOrder : fill.order;

      trades.push(this.createTrade(buyOrder, sellOrder, fill.price, fill.quantity));
    }

    return trades;
  }

  private applyFill(order: Order, fillQty: number, fillPrice: number): void {
    const previousFilled = order.filledQuantity;
    const previousValue = order.averageFillPrice * previousFilled;
    const newFilled = previousFilled + fillQty;

    order.filledQuantity = newFilled;
    order.averageFillPrice = (previousValue + fillPrice * fillQty) / newFilled;
    order.status = newFilled >= order.quantity
      ? OrderStatus.FILLED
      : OrderStatus.PARTIALLY_FILLED;
  }

  private createTrade(buyOrder: Order, sellOrder: Order, price: number, quantity: number): Trade {
    const fee = (price * quantity * this.feeBps) / 10000;
    return {
      id: uuidv4(),
      marketId: buyOrder.marketId,
      buyOrderId: buyOrder.id,
      sellOrderId: sellOrder.id,
      buyerId: buyOrder.userId,
      sellerId: sellOrder.userId,
      contractType: buyOrder.contractType,
      price,
      quantity,
      totalValue: price * quantity,
      buyerFee: fee,
      sellerFee: fee,
      createdAt: new Date(),
    };
  }

  private recordMarketStats(orderBook: OrderBook, trades: Trade[]): void {
    for (const trade of trades) {
      orderBook.setLastTradePrice(trade.price);
      orderBook.addVolume(trade.quantity);
    }
  }

  cancelOrder(marketId: string, orderId: string): Order | null {
    const orderBook = this.getOrderBook(marketId);
    const order = orderBook.removeOrder(orderId);
    if (order) order.status = OrderStatus.CANCELLED;
    return order;
  }
}
```

## 5.5 Step-by-Step Execution Examples

**EXAMPLE 1: Simple Match**

Initial state: Empty order book

Step 1: Alice places BUY 100 @ 65 (limit) -> No asks -> Order added to bids at 65 -> Status: OPEN

Step 2: Bob places SELL 50 @ 64 (limit) -> Best bid is 65 >= 64 -> MATCH at 65 -> Trade: 50 @ 65

Result: Alice: 50 filled @ 65, 50 remaining. Bob: 50 filled (entire order).

**EXAMPLE 2: Multi-Level Match (Sweeping the Book)**

Initial: Bids: 65x100, 64x200, 63x150 | Asks: 68x50, 69x100, 70x200

Eve places BUY 300 @ 70 (limit):
1. Best ask: 68x50 -> Match 50 @ 68. Remaining: 250
2. Best ask: 69x100 -> Match 100 @ 69. Remaining: 150
3. Best ask: 70x200 -> Match 150 @ 70. Remaining: 0

Eve average price: (50*68 + 100*69 + 150*70) / 300 = Rs 69.17

**EXAMPLE 3: Race Condition Scenario**

Time T0: Order book has ASK 100 @ 65 (User A)
Time T1: User B sends BUY 100 @ 65 AND User C sends BUY 100 @ 65

In a PROPER matching engine:
- Orders are processed SEQUENTIALLY (single-threaded per market)
- T1a: User B's order arrives first -> matches with User A
- T1b: User C's order arrives -> no ask at 65 anymore -> sits in book

This is why the matching engine MUST be single-threaded per market. In Node.js, this is natural (single-threaded event loop). In Go/Rust, use a mutex or actor model per market.

---

# 6. REDIS ARCHITECTURE

## 6.1 Redis Use Cases

Redis is not the source of truth for trades, orders, or balances. PostgreSQL is the durable source of truth, and the matching engine's in-memory `OrderBook` is the source of truth for active matching.

Redis is used for data that must be **very fast**, **shared between app instances**, or **temporary**:
- Very fast reads: latest order book snapshot, latest price, cached wallet view.
- Fan-out: one matching engine event must reach many WebSocket servers.
- Coordination: rate limits and short-lived locks need atomic operations.
- Temporary state: connected sockets, sessions, and short-lived counters.

Think of Redis as the system's shared low-latency notice board. Services write the latest state or event there so other services do not need to call each other directly.

Redis serves five distinct purposes in this architecture:

**1. ORDER BOOK CACHE**
- Key: `orderbook:{marketId}` or `orderbook:{marketId}:{contractType}` if YES and NO books are stored separately.
- Type: String containing the latest JSON snapshot from `OrderBook.getSnapshot()`.
- TTL: None for active markets. Delete the key when the market is settled/archived.
- Why: API servers and WebSocket gateways can serve the latest book without calling the matching engine directly.
- Writer: Matching engine, after every accepted order, cancellation, or trade that changes the visible book.
- Readers: REST API, WebSocket gateway, market page, admin dashboard.
- Example value:

```json
{
  "bids": [{ "price": 65, "totalQuantity": 100 }],
  "asks": [{ "price": 68, "totalQuantity": 50 }],
  "spread": 3,
  "lastTradePrice": 66,
  "totalVolume": 1000
}
```

Important insight: Redis stores a **snapshot for readers**, not the real matching queue. The real queue must stay in the matching engine because matching needs exact FIFO order at each price level.

**2. PUB/SUB FOR REAL-TIME EVENTS**
- Channels: `market:{marketId}:trade`, `market:{marketId}:orderbook`, `market:{marketId}:price`, `user:{userId}:wallet`
- Flow: Matching Engine -> Redis publish -> WebSocket gateways -> Socket.IO rooms.
- Why: Multiple WebSocket servers need to broadcast the same trade/book/wallet events to their connected clients.
- Writer: Matching engine or order service publishes events after state changes.
- Readers: WebSocket gateway instances subscribe and emit to connected clients.
- Example:
  - Trade happens on WebSocket Server A.
  - User watching the same market is connected to WebSocket Server B.
  - Redis Pub/Sub lets Server B hear about the trade instantly.

Important insight: Redis Pub/Sub is **fire-and-forget**. If a WebSocket server is down, it misses messages. That is acceptable for live UI updates because a reconnecting client can fetch the latest snapshot from `orderbook:{marketId}` and recent trades from PostgreSQL.

**3. RATE LIMITING**
- Key: `ratelimit:{userId}:{endpoint}`
- Type: String (counter)
- Algorithm: `INCR`; set `EXPIRE` only when the counter is first created.
- Why: Atomic increment operations prevent race conditions between parallel API requests.
- Writer/reader: API server checks and increments before processing sensitive endpoints.
- Example: `ratelimit:user-123:place_order = 17`, expires after 60 seconds.

Why Redis is good here: `INCR` is atomic. If the same user sends 10 requests at the same millisecond, Redis still increments the counter one request at a time.

Important insight: set `EXPIRE` only when the key is first created. If you call `EXPIRE` on every request, a busy user can keep extending the window forever.

**4. SESSION / CONNECTION TRACKING**
- Key: `ws:connections:{userId}`
- Type: Set with socket IDs as members
- TTL: Refresh while the user is connected; remove socket IDs on disconnect.
- Why: Track which users are connected across WebSocket instances.
- Writer: WebSocket gateway adds socket ID on connect and removes it on disconnect.
- Readers: Notification service, presence service, admin tools.
- Example: `SMEMBERS ws:connections:user-123` returns all active socket IDs for that user.

Important insight: one user can have many sockets: mobile app, browser tab, second browser tab, etc. A Redis Set naturally handles many connections without duplicates.

**5. DISTRIBUTED LOCKS** : Way of saying one server/process is allowed to do this task right now, and others should not. Used for market settlement, maintenance jobs, where many workers runs simultaneously.
- Key: `lock:market:{marketId}`
- Type: String token created with `SET key token PX ttl NX` 
- TTL: Always required, usually 5-30 seconds depending on the operation.
- Why: Ensure only one process settles a market or runs a market-level maintenance job at a time.
- Writer/reader: The worker that wants to run the protected operation.
- Example: `SET lock:market:market-abc123 token PX 30000 NX`

Important insight: locks must be released only by the process that acquired them. Store a random token as the lock value and delete the key only if the token matches. This prevents Worker A from accidentally deleting Worker B's lock after Worker A's old lock expired.

## 6.2 Redis Schema Design

Redis is a key-value database, so naming keys clearly matters. Good key names make debugging easy and prevent accidental collisions.

**KEY NAMING CONVENTION:** `{namespace}:{entity-or-id}:{attribute}`

Rules:
- Put the broad category first: `orderbook`, `market`, `user`, `ratelimit`, `lock`.
- Put the unique identifier near the middle: market ID, user ID, endpoint name.
- Put the specific attribute last: `wallet`, `meta`, `current`, `place_order`.
- Keep separators consistent with `:`.
- Do not store large unbounded objects under one key unless you control their size.

Examples:
- `orderbook:market-abc123` - Latest order book snapshot for a market
- `orderbook:market-abc123:yes` - Latest order book snapshot for one contract type, if books are separated by contract
- `market:market-abc123:meta` - Market metadata cache
- `price:market-abc123:current` - Current price
- `user:user-123:wallet` - User wallet cache
- `ratelimit:user-123:place_order` - Rate limit counter
- `ws:connections:user-123` - WebSocket connections
- `lock:market:market-abc123` - Distributed lock

**WHAT EACH KEY SHOULD CONTAIN:**

| Key pattern | Redis type | Owner | Purpose |
|---|---|---|---|
| `orderbook:{marketId}` | String JSON | Matching engine | Latest public book snapshot |
| `market:{marketId}:meta` | String JSON | Market service | Cached title, status, expiry, category |
| `price:{marketId}:current` | String or Hash | Matching engine | Latest traded price / yes-no price display |
| `user:{userId}:wallet` | String JSON | Wallet service | Fast read model of available/locked balances |
| `ratelimit:{userId}:{endpoint}` | String counter | API server | Request count inside current window |
| `ws:connections:{userId}` | Set | WebSocket gateway | Active socket IDs for this user |
| `lock:market:{marketId}` | String token | Worker/service | Short-lived operation ownership |

**WRITE POLICY:**
- Cache writes should happen after the source-of-truth state changes successfully.
- For order books, update Redis after the in-memory book changes.
- For wallets, update Redis after the database transaction commits.
- For trade events, publish after the trade object has been created and the book state has been updated.

This avoids showing users a state that never actually committed.

**TTL STRATEGY:**
- No TTL while active: orderbook:*, user:*:wallet
- Short TTL (5-60s): market:*:meta, price:*:current, ws:connections:*
- Medium TTL (5-15min): user:*:positions, analytics:*
- Long TTL (1 hour): ratelimit:*, session:*
- Lock TTL: lock:* must always have a short TTL set with `PX`

How to choose TTL:
- No TTL for active state that must remain available until explicitly replaced or deleted.
- Short TTL for data that changes often and can be reloaded cheaply.
- Medium TTL for expensive derived data that can be slightly stale.
- Long TTL for user/session/security state where the product expects persistence.
- Very short TTL for locks because a crashed process must not block the system forever.

Common beginner mistake: using TTL as a cleanup tool for important active data. Do not let Redis silently delete active order books or wallet caches. Delete them deliberately when the market closes or the user cache is invalidated.

**MEMORY MANAGEMENT:**
- Preferred max memory policy: `noeviction` for financial/trading services, with alerts before memory is exhausted.
- If using Redis only for disposable caches, `volatile-lru` is acceptable because it evicts only keys with TTL.
- Avoid `allkeys-lru` for this system because it can evict active order books, wallet caches, or lock keys.
- Estimated: order book snapshots and wallet caches are small, but size Redis from observed production key counts and snapshot sizes, not from fixed guesses.

**FAILURE BEHAVIOR:**
- If Redis cache is down, API servers can fall back to PostgreSQL for slower reads.
- If Redis Pub/Sub is down, live updates pause, but the matching engine should still protect correctness.
- If Redis locks are down, settlement/maintenance workers should fail closed and retry later.
- If Redis rate limiting is down, choose a conservative fallback: reject sensitive requests or apply in-process emergency limits.

Correctness rule: Redis should improve speed and coordination, but the system should not depend on Redis as the only durable record of money, orders, or trades.

## 6.3 Redis Pub/Sub Implementation

```typescript
// src/redis/pubsub.service.ts
import { Injectable } from '@nestjs/common';
import Redis from 'ioredis';
import { randomUUID } from 'crypto';

@Injectable()
export class PubSubService {
  private publisher: Redis;
  private subscriber: Redis;

  constructor() {
    this.publisher = new Redis(process.env.REDIS_URL);
    this.subscriber = new Redis(process.env.REDIS_URL);
  }

  async publishTrade(marketId: string, trade: any): Promise<void> {
    const channel = `market:${marketId}:trade`;
    await this.publisher.publish(channel, JSON.stringify({
      event: 'trade', marketId, data: trade, timestamp: Date.now(),
    }));
  }

  async publishBookUpdate(marketId: string, snapshot: any): Promise<void> {
    const channel = `market:${marketId}:orderbook`;
    await this.publisher.publish(channel, JSON.stringify({
      event: 'orderbook', marketId, data: snapshot, timestamp: Date.now(),
    }));
  }

  async cacheOrderBook(marketId: string, snapshot: any, contractType?: string): Promise<void> {
    const key = contractType
      ? `orderbook:${marketId}:${contractType}`
      : `orderbook:${marketId}`;
    await this.publisher.set(key, JSON.stringify(snapshot));
  }

  async getCachedOrderBook(marketId: string, contractType?: string): Promise<any | null> {
    const key = contractType
      ? `orderbook:${marketId}:${contractType}`
      : `orderbook:${marketId}`;
    const value = await this.publisher.get(key);
    return value ? JSON.parse(value) : null;
  }

  async checkRateLimit(key: string, limit: number, windowSeconds: number): Promise<{ allowed: boolean; remaining: number }> {
    const redisKey = `ratelimit:${key}`;
    const count = await this.publisher.incr(redisKey);
    if (count === 1) {
      await this.publisher.expire(redisKey, windowSeconds);
    }
    return { allowed: count <= limit, remaining: Math.max(0, limit - count) };
  }

  async acquireLock(key: string, ttlMs: number = 5000): Promise<string | null> {
    const redisKey = `lock:${key}`;
    const token = randomUUID();
    const result = await this.publisher.set(redisKey, token, 'PX', ttlMs, 'NX');
    return result === 'OK' ? token : null;
  }

  async releaseLock(key: string, token: string): Promise<void> {
    const redisKey = `lock:${key}`;
    const script = `if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end`;
    await this.publisher.eval(script, 1, redisKey, token);
  }
}
```

## 6.4 Redis Sorted Sets for Order Books (Alternative)

Redis Sorted Sets are useful for a **price-level read model** of the book, but they should not replace the in-memory matching engine unless you also preserve FIFO order and make all operations atomic.

```
KEY: orderbook:asks:{marketId}
TYPE: Sorted Set
SCORE: price
MEMBER: price

KEY: orderbook:level:{marketId}:ask:{price}
TYPE: String or Hash
VALUE: total remaining quantity at that price

Commands:
ZADD orderbook:asks:market-abc 68 68
SET orderbook:level:market-abc:ask:68 100
ZRANGE orderbook:asks:market-abc 0 0  (get best ask)
ZRANGE orderbook:asks:market-abc 0 9  (top 10 ask prices)
ZREM orderbook:asks:market-abc 68  (remove price level after quantity becomes zero)

Important: price-level sorted sets are good for displaying the book, but they are not enough for matching. Matching also needs the FIFO queue of individual orders at each price. You can model that with Redis lists per price level plus Lua scripts, but that adds complexity and latency. For this guide, keep FIFO queues in memory as shown in section 5.3. Use Redis for snapshots, fan-out, rate limits, and locks.

Best approach: in-memory order book in the matching engine as source of truth + Redis JSON snapshot/cache for readers.
```

---

# 7. REAL-TIME SYSTEMS

## 7.1 WebSockets Deep Dive

**WHAT IS A WEBSOCKET?**

WebSocket provides FULL-DUPLEX communication over a single TCP connection.

HTTP (Request-Response):
```
Client: GET /api/trades          ->
Server:                    <-    200 OK {trades: [...]}
Client: GET /api/trades          ->
Server:                    <-    200 OK {trades: [...]}
(Repeated polling, wasteful)
```

WebSocket (Persistent Connection):
```
Client: Upgrade to WebSocket     ->
Server: 101 Switching Protocols  <-
[Connection established]
Server: {trade: {...}}           <-    (Server-initiated)
Client: {order: {...}}           ->    (Client-initiated)
Server: {book: {...}}            <-    (Server-initiated)
(Connection stays open, bidirectional)
```

**WHY SOCKET.IO INSTEAD OF RAW WEBSOCKETS?**

Socket.IO provides: automatic reconnection, fallback to HTTP long-polling, rooms/namespaces, binary data support, acknowledgements, broadcasting, built-in heartbeat.

Raw WebSocket would require building all of this manually. For production, Socket.IO saves months of work.

## 7.2 Socket.IO Gateway Implementation

```typescript
// src/gateway/market.gateway.ts
import { WebSocketGateway, WebSocketServer, SubscribeMessage, OnGatewayConnection, OnGatewayDisconnect, MessageBody, ConnectedSocket } from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { JwtService } from '@nestjs/jwt';

@WebSocketGateway({
  cors: { origin: process.env.FRONTEND_URL || 'http://localhost:3000', credentials: true },
  namespace: '/trading',
  transports: ['websocket', 'polling'],
  pingTimeout: 60000,
  pingInterval: 25000,
})
export class MarketGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer() server: Server;

  constructor(private jwtService: JwtService) {}

  async handleConnection(client: Socket) {
    try {
      const token = client.handshake.auth.token;
      if (!token) { client.disconnect(); return; }
      const payload = this.jwtService.verify(token);
      client.data.userId = payload.sub;
      client.join(`user:${payload.sub}`);
    } catch (error) { client.disconnect(); }
  }

  handleDisconnect(client: Socket) {
    console.log(`Client disconnected: ${client.id}`);
  }

  @SubscribeMessage('join_market')
  async handleJoinMarket(@MessageBody() marketId: string, @ConnectedSocket() client: Socket) {
    client.join(`market:${marketId}`);
    const snapshot = await this.getOrderBookSnapshot(marketId);
    client.emit('orderbook_snapshot', snapshot);
    return { status: 'joined', marketId };
  }

  @SubscribeMessage('leave_market')
  handleLeaveMarket(@MessageBody() marketId: string, @ConnectedSocket() client: Socket) {
    client.leave(`market:${marketId}`);
    return { status: 'left', marketId };
  }

  @SubscribeMessage('place_order')
  async handlePlaceOrder(@MessageBody() orderData: any, @ConnectedSocket() client: Socket) {
    const userId = client.data.userId;
    try {
      const result = await this.orderService.placeOrder({ ...orderData, userId });
      client.emit('order_confirmed', result);
      if (result.trades?.length > 0) {
        for (const trade of result.trades) {
          this.server.to(`market:${trade.marketId}`).emit('trade', trade);
        }
      }
      return { status: 'success', orderId: result.order.id };
    } catch (error) {
      client.emit('order_error', { message: error.message });
      return { status: 'error', message: error.message };
    }
  }

  broadcastTrade(marketId: string, trade: any) {
    this.server.to(`market:${marketId}`).emit('trade', trade);
  }

  broadcastOrderBook(marketId: string, snapshot: any) {
    this.server.to(`market:${marketId}`).emit('orderbook', snapshot);
  }

  broadcastWalletUpdate(userId: string, wallet: any) {
    this.server.to(`user:${userId}`).emit('wallet_update', wallet);
  }
}
```

## 7.3 Frontend WebSocket Hook

```typescript
// frontend/src/hooks/useMarketWebSocket.ts
import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';

export function useMarketWebSocket(marketId: string, token: string) {
  const [trades, setTrades] = useState([]);
  const [bids, setBids] = useState([]);
  const [asks, setAsks] = useState([]);
  const [currentPrice, setCurrentPrice] = useState(50);
  const [isConnected, setIsConnected] = useState(false);
  const socketRef = useRef(null);

  useEffect(() => {
    const socket = io(`${process.env.NEXT_PUBLIC_WS_URL}/trading`, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 1000,
    });
    socketRef.current = socket;

    socket.on('connect', () => setIsConnected(true));
    socket.on('disconnect', () => setIsConnected(false));

    socket.emit('join_market', marketId);

    socket.on('trade', (data) => {
      setTrades((prev) => [data, ...prev].slice(0, 100));
      setCurrentPrice(data.price);
    });

    socket.on('orderbook', (data) => {
      setBids(data.bids || []);
      setAsks(data.asks || []);
    });

    return () => {
      socket.emit('leave_market', marketId);
      socket.disconnect();
    };
  }, [marketId, token]);

  return { trades, bids, asks, currentPrice, isConnected };
}
```

## 7.4 Scaling WebSocket Horizontally

**PROBLEM:** Multiple WebSocket servers. User A on Server 1, User B on Server 2. Trade happens on Server 1, but User B on Server 2 needs the update.

**SOLUTION: Redis Adapter for Socket.IO**

```typescript
// src/main.ts - Configure Redis adapter
import { createAdapter } from '@socket.io/redis-adapter';
import { createClient } from 'redis';

const pubClient = createClient({ url: process.env.REDIS_URL });
const subClient = pubClient.duplicate();

await Promise.all([pubClient.connect(), subClient.connect()]);

io.adapter(createAdapter(pubClient, subClient));
```

This enables cross-server broadcasting. When Server 1 publishes an event, Redis forwards it to Server 2, which broadcasts to its connected clients.

**STICKY SESSIONS** are required for WebSocket initial handshake. Configure nginx:

```nginx
upstream websocket {
    ip_hash;  # Sticky sessions based on client IP
    server ws1:3001;
    server ws2:3001;
}
```

---

# 8. FRONTEND IMPLEMENTATION

## 8.1 Next.js Architecture

```
frontend/src/
├── app/
│   ├── (auth)/
│   │   ├── login/page.tsx
│   │   └── register/page.tsx
│   ├── (dashboard)/
│   │   ├── layout.tsx
│   │   ├── page.tsx          # Home - market list
│   │   ├── market/[id]/page.tsx  # Trading page
│   │   ├── portfolio/page.tsx
│   │   └── wallet/page.tsx
│   └── layout.tsx
├── components/
│   ├── trading/
│   │   ├── OrderForm.tsx
│   │   ├── OrderBook.tsx
│   │   └── TradeHistory.tsx
│   ├── charts/
│   │   ├── PriceChart.tsx
│   │   └── DepthChart.tsx
│   ├── layout/
│   │   ├── Header.tsx
│   │   └── Sidebar.tsx
│   └── ui/                  # Reusable UI components
├── hooks/
│   ├── useMarketWebSocket.ts
│   ├── useWallet.ts
│   └── useOrders.ts
├── lib/
│   ├── socket.ts
│   ├── api.ts
│   └── utils.ts
├── store/
│   └── useStore.ts          # Zustand store
└── types/
    └── index.ts
```

## 8.2 Order Book Component

```tsx
// frontend/src/components/trading/OrderBook.tsx
'use client';

interface OrderBookLevel {
  price: number;
  totalQuantity: number;
}

interface OrderBookProps {
  bids: OrderBookLevel[];
  asks: OrderBookLevel[];
}

export default function OrderBook({ bids, asks }: OrderBookProps) {
  const maxQty = Math.max(
    ...bids.map((b) => b.totalQuantity),
    ...asks.map((a) => a.totalQuantity),
    1
  );

  return (
    <div className="border rounded-lg overflow-hidden">
      <div className="p-2 font-bold border-b bg-gray-50">Order Book</div>

      {/* Asks (reversed - lowest at bottom) */}
      <div className="flex flex-col-reverse">
        {asks.map((ask) => (
          <div key={ask.price} className="relative px-3 py-1 text-sm">
            <div
              className="absolute inset-0 bg-red-100"
              style={{ width: `${(ask.totalQuantity / maxQty) * 100}%` }}
            />
            <div className="relative flex justify-between">
              <span className="text-red-600 font-mono">{ask.price.toFixed(2)}</span>
              <span className="text-gray-600">{ask.totalQuantity}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Spread */}
      <div className="px-3 py-2 text-center font-bold border-y bg-gray-50 text-sm">
        {bids[0] && asks[0] ? `Spread: ${(asks[0].price - bids[0].price).toFixed(2)}` : 'No orders'}
      </div>

      {/* Bids */}
      {bids.map((bid) => (
        <div key={bid.price} className="relative px-3 py-1 text-sm">
          <div
            className="absolute inset-0 bg-green-100"
            style={{ width: `${(bid.totalQuantity / maxQty) * 100}%` }}
          />
          <div className="relative flex justify-between">
            <span className="text-green-600 font-mono">{bid.price.toFixed(2)}</span>
            <span className="text-gray-600">{bid.totalQuantity}</span>
          </div>
        </div>
      ))}
    </div>
  );
}
```

## 8.3 Order Form Component

```tsx
// frontend/src/components/trading/OrderForm.tsx
'use client';
import { useState } from 'react';

interface OrderFormProps {
  marketId: string;
  currentPrice: number;
  onSubmit: (order: any) => void;
}

export default function OrderForm({ marketId, currentPrice, onSubmit }: OrderFormProps) {
  const [side, setSide] = useState<'buy' | 'sell'>('buy');
  const [contractType, setContractType] = useState<'yes' | 'no'>('yes');
  const [price, setPrice] = useState(currentPrice.toString());
  const [quantity, setQuantity] = useState('10');

  const total = parseFloat(price || '0') * parseInt(quantity || '0');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({ marketId, side, contractType, price: parseFloat(price), quantity: parseInt(quantity) });
  };

  return (
    <form onSubmit={handleSubmit} className="p-4 space-y-4">
      <div className="flex gap-2">
        <button type="button" onClick={() => setSide('buy')}
          className={`flex-1 py-2 rounded ${side === 'buy' ? 'bg-green-600 text-white' : 'bg-gray-200'}`}>Buy</button>
        <button type="button" onClick={() => setSide('sell')}
          className={`flex-1 py-2 rounded ${side === 'sell' ? 'bg-red-600 text-white' : 'bg-gray-200'}`}>Sell</button>
      </div>

      <div className="flex gap-2">
        <button type="button" onClick={() => setContractType('yes')}
          className={`flex-1 py-2 rounded ${contractType === 'yes' ? 'bg-blue-600 text-white' : 'bg-gray-200'}`}>YES</button>
        <button type="button" onClick={() => setContractType('no')}
          className={`flex-1 py-2 rounded ${contractType === 'no' ? 'bg-orange-600 text-white' : 'bg-gray-200'}`}>NO</button>
      </div>

      <div>
        <label className="block text-sm font-medium">Price</label>
        <input type="number" value={price} onChange={(e) => setPrice(e.target.value)}
          min="1" max="99" className="w-full p-2 border rounded" />
      </div>

      <div>
        <label className="block text-sm font-medium">Quantity</label>
        <input type="number" value={quantity} onChange={(e) => setQuantity(e.target.value)}
          min="1" className="w-full p-2 border rounded" />
      </div>

      <div className="text-sm text-gray-600">Total: Rs {total.toFixed(2)}</div>

      <button type="submit"
        className={`w-full py-3 rounded font-bold ${side === 'buy' ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'} text-white`}>
        {side === 'buy' ? 'Buy' : 'Sell'} {contractType.toUpperCase()}
      </button>
    </form>
  );
}
```

## 8.4 Price Chart with Lightweight Charts

```tsx
// frontend/src/components/charts/PriceChart.tsx
'use client';
import { useEffect, useRef } from 'react';
import { createChart, ColorType } from 'lightweight-charts';

interface PriceChartProps {
  data: { time: string; value: number }[];
}

export default function PriceChart({ data }: PriceChartProps) {
  const chartContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!chartContainerRef.current) return;

    const chart = createChart(chartContainerRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor: '#d1d4dc',
      },
      width: chartContainerRef.current.clientWidth,
      height: 400,
      grid: {
        vertLines: { color: 'rgba(42, 46, 57, 0.5)' },
        horzLines: { color: 'rgba(42, 46, 57, 0.5)' },
      },
    });

    const lineSeries = chart.addLineSeries({
      color: '#2962FF',
      lineWidth: 2,
    });

    lineSeries.setData(data.map((d) => ({ time: d.time, value: d.value })));
    chart.timeScale().fitContent();

    return () => chart.remove();
  }, [data]);

  return <div ref={chartContainerRef} className="w-full" />;
}
```

## 8.5 State Management with Zustand

```typescript
// frontend/src/store/useStore.ts
import { create } from 'zustand';

interface MarketState {
  markets: any[];
  selectedMarket: any | null;
  setMarkets: (markets: any[]) => void;
  setSelectedMarket: (market: any) => void;
}

interface WalletState {
  balance: number;
  lockedBalance: number;
  setBalance: (balance: number, locked: number) => void;
}

interface TradingState {
  orders: any[];
  trades: any[];
  addOrder: (order: any) => void;
  addTrade: (trade: any) => void;
}

export const useMarketStore = create<MarketState>((set) => ({
  markets: [],
  selectedMarket: null,
  setMarkets: (markets) => set({ markets }),
  setSelectedMarket: (market) => set({ selectedMarket: market }),
}));

export const useWalletStore = create<WalletState>((set) => ({
  balance: 0,
  lockedBalance: 0,
  setBalance: (balance, lockedBalance) => set({ balance, lockedBalance }),
}));

export const useTradingStore = create<TradingState>((set) => ({
  orders: [],
  trades: [],
  addOrder: (order) => set((state) => ({ orders: [order, ...state.orders] })),
  addTrade: (trade) => set((state) => ({ trades: [trade, ...state.trades] })),
}));
```

---

# 9. WALLET + BALANCE SYSTEM

## 9.1 Balance Model

```
Wallet Structure:
+---------------------------------------------+
|  user_id: UUID                              |
|  available_balance: DECIMAL(15,2)           |  <- Can be used for new orders
|  locked_balance: DECIMAL(15,2)              |  <- Reserved for open orders
|  total_deposited: DECIMAL(15,2)             |
|  total_withdrawn: DECIMAL(15,2)             |
|  total_pnl: DECIMAL(15,2)                   |
|  version: INTEGER (optimistic locking)      |
+---------------------------------------------+

Total Balance = available_balance + locked_balance

When placing an order:
  available_balance -= order_value
  locked_balance += order_value

When order is filled:
  locked_balance -= filled_value (buyer)
  available_balance += sale_proceeds (seller)

When order is cancelled:
  locked_balance -= remaining_value
  available_balance += remaining_value
```

## 9.2 Transaction Ledger (Immutable)

Every balance change creates an immutable transaction record:

```sql
-- Example: User deposits Rs 1000
INSERT INTO transactions (wallet_id, user_id, type, amount, balance_before, balance_after)
VALUES ('wallet-1', 'user-1', 'deposit', 1000.00, 0.00, 1000.00);

-- Example: User places order (lock funds)
INSERT INTO transactions (wallet_id, user_id, type, amount, balance_before, balance_after, locked_balance_change, reference_type, reference_id)
VALUES ('wallet-1', 'user-1', 'order_placed', -650.00, 1000.00, 350.00, 650.00, 'order', 'order-123');

-- Example: Order filled (trade executed)
-- Buyer side:
INSERT INTO transactions (wallet_id, user_id, type, amount, balance_before, balance_after, locked_balance_change)
VALUES ('wallet-1', 'user-1', 'trade_buy', -650.00, 350.00, 350.00, -650.00);

-- Seller side:
INSERT INTO transactions (wallet_id, user_id, type, amount, balance_before, balance_after)
VALUES ('wallet-2', 'user-2', 'trade_sell', 650.00, 500.00, 1150.00);
```

## 9.3 Wallet Service Implementation

```typescript
// src/wallet/wallet.service.ts
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { Wallet } from './entities/wallet.entity';
import { Transaction } from './entities/transaction.entity';

@Injectable()
export class WalletService {
  constructor(
    @InjectRepository(Wallet) private walletRepo: Repository<Wallet>,
    @InjectRepository(Transaction) private txRepo: Repository<Transaction>,
    private dataSource: DataSource,
  ) {}

  async getWallet(userId: string): Promise<Wallet> {
    const wallet = await this.walletRepo.findOne({ where: { user: { id: userId } } });
    if (!wallet) throw new Error('Wallet not found');
    return wallet;
  }

  async deposit(userId: string, amount: number): Promise<Wallet> {
    if (amount <= 0) throw new Error('Deposit amount must be positive');

    return this.dataSource.transaction(async (manager) => {
      const wallet = await manager.findOne(Wallet, {
        where: { user: { id: userId } },
        lock: { mode: 'pessimistic_write' },
      });
      if (!wallet) throw new Error('Wallet not found');

      const balanceBefore = wallet.availableBalance;
      wallet.availableBalance += amount;
      wallet.totalDeposited += amount;
      await manager.save(wallet);

      await manager.save(Transaction, {
        wallet, user: { id: userId }, type: 'deposit',
        amount, balanceBefore, balanceAfter: wallet.availableBalance,
      });

      return wallet;
    });
  }

  async lockFunds(userId: string, amount: number, referenceId: string): Promise<void> {
    return this.dataSource.transaction(async (manager) => {
      const wallet = await manager.findOne(Wallet, {
        where: { user: { id: userId } },
        lock: { mode: 'pessimistic_write' },
      });
      if (!wallet || wallet.availableBalance < amount) {
        throw new Error('Insufficient balance');
      }

      const balanceBefore = wallet.availableBalance;
      wallet.availableBalance -= amount;
      wallet.lockedBalance += amount;
      await manager.save(wallet);

      await manager.save(Transaction, {
        wallet, user: { id: userId }, type: 'order_placed',
        amount: -amount, balanceBefore, balanceAfter: wallet.availableBalance,
        lockedBalanceChange: amount, referenceType: 'order', referenceId,
      });
    });
  }

  async unlockFunds(userId: string, amount: number, referenceId: string): Promise<void> {
    return this.dataSource.transaction(async (manager) => {
      const wallet = await manager.findOne(Wallet, {
        where: { user: { id: userId } },
        lock: { mode: 'pessimistic_write' },
      });
      if (!wallet || wallet.lockedBalance < amount) {
        throw new Error('Insufficient locked balance');
      }

      const balanceBefore = wallet.availableBalance;
      wallet.availableBalance += amount;
      wallet.lockedBalance -= amount;
      await manager.save(wallet);

      await manager.save(Transaction, {
        wallet, user: { id: userId }, type: 'order_cancelled',
        amount, balanceBefore, balanceAfter: wallet.availableBalance,
        lockedBalanceChange: -amount, referenceType: 'order', referenceId,
      });
    });
  }
}
```

## 9.4 Why Financial Systems Are Difficult

1. **No tolerance for bugs** - A single decimal error can cost real money
2. **Race conditions** - Simultaneous withdrawals can overdraw accounts
3. **Audit requirements** - Every change must be traceable
4. **Rollback complexity** - Partial failures must not corrupt state
5. **Precision** - Floating point arithmetic causes rounding errors (use DECIMAL, not FLOAT)

**Key principles:**
- Always use database transactions (ACID)
- Use pessimistic locking for balance updates
- Maintain an immutable transaction ledger
- Never trust client-side balance calculations
- Always verify: `balance_before + amount = balance_after`

---

# 10. MARKET SETTLEMENT

## 10.1 Settlement Flow

```
1. Market expires (expiry_time reached)
2. Admin resolves market (YES wins or NO wins)
3. System enters "settling" state (no new orders)
4. Cancel all open orders (unlock funds)
5. Calculate payouts for winning contract holders
6. Distribute payouts to winners
7. Market status -> "settled"
```

## 10.2 Settlement Algorithm

```
For each user with positions in the market:

IF resolution = TRUE (YES wins):
  winning_contract = YES
  losing_contract = NO
ELSE:
  winning_contract = NO
  losing_contract = YES

For each position:
  IF position.contract_type == winning_contract:
    payout = position.quantity * 100
    credit user wallet with payout
    record settlement_payout transaction
  ELSE:
    position becomes worthless (Rs 0)
    record settlement_loss transaction (for audit)

Open orders:
  Cancel all open orders
  Unlock remaining locked funds
```

## 10.3 Settlement Service Implementation

```typescript
// src/settlement/settlement.service.ts
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { Market } from '../market/entities/market.entity';
import { Order, OrderStatus } from '../order/entities/order.entity';
import { WalletService } from '../wallet/wallet.service';
import { PubSubService } from '../redis/pubsub.service';

@Injectable()
export class SettlementService {
  constructor(
    @InjectRepository(Market) private marketRepo: Repository<Market>,
    @InjectRepository(Order) private orderRepo: Repository<Order>,
    private walletService: WalletService,
    private pubSub: PubSubService,
    private dataSource: DataSource,
  ) {}

  async settleMarket(marketId: string, resolution: boolean): Promise<void> {
    return this.dataSource.transaction(async (manager) => {
      const market = await manager.findOne(Market, {
        where: { id: marketId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!market) throw new Error('Market not found');
      if (market.status === 'settled') throw new Error('Market already settled');

      market.status = 'settling';
      market.resolution = resolution;
      await manager.save(market);

      // Cancel all open orders
      const openOrders = await manager.find(Order, {
        where: { market: { id: marketId }, status: In(['open', 'partially_filled']) },
      });

      for (const order of openOrders) {
        const remaining = order.quantity - order.filledQuantity;
        const refundAmount = order.price * remaining;
        await this.walletService.unlockFunds(order.userId, refundAmount, order.id);
        order.status = OrderStatus.CANCELLED;
        await manager.save(order);
      }

      // Calculate payouts
      const winningContract = resolution ? 'yes' : 'no';
      const positions = await manager.find(Position, {
        where: { market: { id: marketId }, contractType: winningContract },
      });

      let totalPayout = 0;
      for (const position of positions) {
        const payout = position.quantity * 100;
        totalPayout += payout;

        // Credit winner
        const wallet = await manager.findOne(Wallet, {
          where: { user: { id: position.userId } },
          lock: { mode: 'pessimistic_write' },
        });
        wallet.availableBalance += payout;
        wallet.totalPnl += payout - position.totalCost;
        await manager.save(wallet);

        // Record payout transaction
        await manager.save(Transaction, {
          wallet, user: { id: position.userId }, type: 'settlement_payout',
          amount: payout, balanceBefore: wallet.availableBalance - payout,
          balanceAfter: wallet.availableBalance,
          referenceType: 'settlement', referenceId: marketId,
        });
      }

      market.status = 'settled';
      market.resolvedAt = new Date();
      await manager.save(market);

      // Broadcast
      this.pubSub.publishPriceUpdate(marketId, resolution ? 100 : 0);
    });
  }
}
```

## 10.4 Edge Cases

1. **Market expires but no resolution set** - Market stays in "settling" until admin resolves
2. **User has no wallet** - Create wallet before crediting
3. **Concurrent settlement attempts** - Use distributed lock (Redis SET NX)
4. **Settlement failure mid-process** - Transaction rollback ensures consistency
5. **Positions with zero quantity** - Skip (no payout needed)

---

# 11. CONCURRENCY + CONSISTENCY

## 11.1 Race Conditions Explained

**PROBLEM 1: Double Spending**

```
Wallet balance: Rs 1000
User places two orders simultaneously:
  Order A: BUY 100 @ 60 (needs Rs 600)
  Order B: BUY 100 @ 50 (needs Rs 500)

Without locking:
  Thread 1 checks balance: Rs 1000 >= Rs 600? YES
  Thread 2 checks balance: Rs 1000 >= Rs 500? YES  <- STALE READ!
  Thread 1 locks Rs 600
  Thread 2 locks Rs 500
  Total locked: Rs 1100, but balance was only Rs 1000 -> BUG!

Solution: Pessimistic locking (SELECT ... FOR UPDATE)
  Thread 1: SELECT * FROM wallets WHERE user_id = ? FOR UPDATE
  Thread 2: BLOCKS until Thread 1 commits
  Thread 1: Updates balance, commits
  Thread 2: Reads NEW balance (Rs 400), checks: Rs 400 >= Rs 500? NO -> reject
```

**PROBLEM 2: Stale Order Book**

```
Thread 1: Reading order book to find matches
Thread 2: Adding new order to book

Without synchronization:
  Thread 1 reads book: best ask = 68
  Thread 2 adds new ask at 67
  Thread 1 matches against 68 (missed the better 67!)

Solution: Single-threaded processing per market.
All orders for a market go through ONE event loop.
In Node.js, this is natural (single-threaded event loop).
```

**PROBLEM 3: Trade Settlement Race**

```
Trade executes: Buyer pays Rs 650, Seller receives Rs 650

Without atomicity:
  Step 1: Debit buyer Rs 650
  Step 2: Credit seller Rs 650
  CRASH between steps -> Buyer lost money, seller didn't receive -> BUG!

Solution: Database transactions (ACID). Either both succeed or both rollback.
```

## 11.2 Locking Strategies

**Pessimistic Locking (SELECT ... FOR UPDATE)**

```typescript
// Locks the row until transaction completes
const wallet = await manager.findOne(Wallet, {
  where: { user: { id: userId } },
  lock: { mode: 'pessimistic_write' },
});
// Other transactions trying to lock this row will BLOCK

Pros: Guaranteed consistency
Cons: Can cause deadlocks, reduces throughput
When to use: Financial operations (wallet updates)
```

**Optimistic Locking (Version Column)**

```typescript
// wallet entity has a version column
@VersionColumn()
version: number;

// On update:
// UPDATE wallets SET balance = ?, version = version + 1
// WHERE id = ? AND version = ?
// If no rows affected -> someone else modified it -> retry

Pros: No blocking, higher throughput
Cons: Requires retry logic, can starve under high contention
When to use: Non-critical updates, low-conflict scenarios
```

## 11.3 ACID Transactions

```
A - Atomicity: All operations succeed or all fail (no partial state)
C - Consistency: Database moves from one valid state to another
I - Isolation: Concurrent transactions don't interfere
D - Durability: Committed data survives crashes

PostgreSQL Isolation Levels:

READ UNCOMMITTED: Can see uncommitted changes (rarely used)
READ COMMITTED: Default. Sees only committed data. May see different data within same transaction.
REPEATABLE READ: Same query returns same result within transaction.
SERIALIZABLE: Strongest. Transactions appear to run sequentially.

For this project:
- Wallet operations: Use default (READ COMMITTED) + FOR UPDATE locking
- Trade execution: Use database transactions
- Settlement: Use SERIALIZABLE or explicit locking
```

## 11.4 Debugging Concurrency Issues

```
SYMPTOM: Balance doesn't add up
DEBUG: Query transaction ledger and sum all amounts
  SELECT SUM(amount) FROM transactions WHERE wallet_id = ?
  Compare with current balance. They should match.

SYMPTOM: Duplicate trades
DEBUG: Check for unique constraints on trade creation
  Add UNIQUE constraint on (buy_order_id, sell_order_id, price)

SYMPTOM: Orders stuck in "pending"
DEBUG: Check if matching engine processed the order
  Log order state transitions. Add timeout for stuck orders.

SYMPTOM: Deadlocks
DEBUG: PostgreSQL logs deadlock info automatically
  Check pg_stat_activity for blocked queries
  Ensure consistent lock ordering (always lock wallet before order)
```

---

# 12. SCALABILITY

## 12.1 Scaling Bottlenecks

```
BOTTLENECK 1: Database Connections
Problem: Each request needs a DB connection. 1000 concurrent requests = 1000 connections.
PostgreSQL default max: 100 connections.
Solution: PgBouncer connection pooling. Transaction mode reuses connections.

BOTTLENECK 2: WebSocket Connections per Server
Problem: Each WS connection uses memory. Node.js handles ~10K connections per server.
Solution: Multiple WS servers + Redis adapter for broadcasting.

BOTTLENECK 3: Matching Engine Single Thread
Problem: One market = one thread. All orders for that market are sequential.
Solution: Partition markets across multiple engine instances. Each instance handles a subset of markets.

BOTTLENECK 4: Redis Single Thread
Problem: Redis is single-threaded. All operations are sequential.
Solution: Redis Cluster for horizontal scaling. Partition keys across nodes.
```

## 12.2 Horizontal Scaling Strategy

```
Phase 1 (0-10K users): Single server, everything co-located
Phase 2 (10K-100K users):
  - Separate API servers (2-3 instances)
  - Separate WS servers (2-3 instances)
  - Single PostgreSQL with read replica
  - Single Redis

Phase 3 (100K-1M users):
  - API servers: 5-10 instances behind load balancer
  - WS servers: 5-10 instances with Redis adapter
  - PostgreSQL: Primary + 2 read replicas + PgBouncer
  - Redis: Redis Cluster (6 nodes)
  - Matching Engine: Partitioned by market (10 instances, each handling 10% of markets)

Phase 4 (1M+ users):
  - Sharded PostgreSQL (by user_id or market_id)
  - CDN for static assets
  - Kafka for event streaming
  - Dedicated analytics pipeline
```

## 12.3 How Real Exchanges Scale

```
Binance handles 1.4 million orders/second:
- Matching engine in C++ (not Node.js)
- Each trading pair has dedicated matching engine
- In-memory order books (no database in hot path)
- Write-ahead log for durability
- Market data published via separate pipeline
- Database only used for settlement and history

Key insight: The HOT PATH (order -> match -> trade) never touches the database.
Database is used for:
- Pre-trade balance check (cached in memory)
- Post-trade persistence (async, batched)
- Historical queries (read replicas)

For our project:
- Matching engine is in-memory (fast)
- Database writes are async (after trade execution)
- Balance checks use cached wallet data
- This achieves similar architecture at smaller scale
```

## 12.4 Architecture Evolution Roadmap

```
Start Simple -> Scale When Needed

DO NOT over-engineer from day one.

Month 1-2: Single server, everything works
Month 3-4: Add Redis, separate WS servers
Month 5-6: Add read replicas, connection pooling
Month 7+: Partition matching engine, add Kafka

Rule of thumb: Scale when you have PROOF of bottleneck, not speculation.
Use monitoring (APM, metrics) to identify actual bottlenecks.
```

---

# 13. LOW LATENCY OPTIMIZATION

## 13.1 Why Low Latency Matters

In a betting exchange, users expect instant feedback. If placing an order takes 2 seconds, users will leave. Professional traders (market makers) demand sub-100ms execution.

**Latency Budget for Order Placement:**
```
Network (client -> server):     20-50ms
API Gateway processing:          5-10ms
Balance check:                   1-5ms   (cached in memory)
Matching engine:                 0.1-1ms (in-memory)
Database write (async):          N/A     (doesn't block response)
Response to client:              20-50ms
TOTAL:                           50-120ms
```

## 13.2 Reducing Database Hits

**BAD: Hit database for every order**
```typescript
// Every order placement hits DB for balance check
const wallet = await this.walletRepo.findOne({ where: { userId } });
// Latency: 5-10ms per query
```

**GOOD: Cache wallet in memory/Redis**
```typescript
// Check cached balance first
const cached = await this.redis.get(`user:${userId}:wallet`);
if (cached) {
  const wallet = JSON.parse(cached);
  if (wallet.availableBalance < requiredAmount) throw new Error('Insufficient');
}
// Latency: 0.1-0.5ms (Redis) vs 5-10ms (PostgreSQL)
```

**BETTER: In-memory wallet cache with async sync**
```typescript
// Wallet balances kept in memory
// Updated synchronously on every transaction
// Periodically flushed to database (every 1s or batch of 100)
class WalletCache {
  private balances: Map<string, number> = new Map();

  getBalance(userId: string): number {
    return this.balances.get(userId) || 0;
  }

  updateBalance(userId: string, change: number): void {
    const current = this.getBalance(userId);
    this.balances.set(userId, current + change);
  }

  async flushToDatabase(): Promise<void> {
    // Batch update all changed balances
    // Called every 1 second by timer
  }
}
```

## 13.3 Batching Database Writes

Instead of writing each trade immediately:

```typescript
// Collect trades in memory
private tradeBuffer: Trade[] = [];

async onTradeExecuted(trade: Trade): Promise<void> {
  this.tradeBuffer.push(trade);

  // Flush when buffer reaches threshold or timeout
  if (this.tradeBuffer.length >= 100) {
    await this.flushTrades();
  }
}

async flushTrades(): Promise<void> {
  if (this.tradeBuffer.length === 0) return;
  const trades = [...this.tradeBuffer];
  this.tradeBuffer = [];

  // Bulk insert
  await this.tradeRepo.insert(trades);
}

// Trade-off:
// Pros: 100x fewer database writes, much faster
// Cons: Up to 1s of trades could be lost on crash
// Mitigation: Write-ahead log (append to file before processing)
```

## 13.4 Async Processing

```
SYNC PATH (critical, must be fast):
Order -> Validate -> Match -> Execute -> Respond to client
Latency: < 100ms

ASYNC PATH (can be slow):
Trade -> Save to database -> Update analytics -> Send notification -> Price snapshot
Latency: 1-5 seconds (doesn't affect user experience)

Implementation with NestJS Event Emitter:
```typescript
// In matching engine (sync path)
this.eventEmitter.emit('trade.executed', trade);

// Separate listener (async path)
@OnEvent('trade.executed')
async handleTrade(trade: Trade) {
  await this.tradeRepo.save(trade);        // Database
  await this.analytics.record(trade);      // Analytics
  await this.notification.send(trade);     // Email/push
  await this.priceSnapshot.capture(trade); // Chart data
}
```

## 13.5 Efficient Serialization

```
JSON serialization is a hidden cost.

For 10,000 trades/second:
- JSON.stringify(trade): ~0.01ms per trade
- Total: 100ms/second just on serialization

Optimization: Use binary protocols for internal communication
- MessagePack: 30% smaller, 2x faster than JSON
- Protocol Buffers: 50% smaller, 3x faster than JSON

For WebSocket broadcasts to browsers, JSON is fine (browsers need JSON).
For internal service-to-service, consider MessagePack.
```

## 13.6 Profiling Strategies

```
1. Node.js built-in profiler:
   node --prof dist/main.js
   node --prof-process isolate-*.log > profile.txt

2. Clinic.js for production profiling:
   clinic doctor -- node dist/main.js

3. APM tools:
   - Datadog APM: Distributed tracing
   - New Relic: Performance monitoring
   - OpenTelemetry: Open-source alternative

4. Custom metrics:
   - Track order processing time (p50, p95, p99)
   - Track matching engine latency
   - Track WebSocket broadcast latency

Key metrics to monitor:
- Order placement latency (p99 < 200ms)
- Trade execution latency (p99 < 50ms)
- WebSocket broadcast latency (p99 < 100ms)
- Database query latency (p99 < 10ms)
```

---

# 14. DEVOPS + DEPLOYMENT

## 14.1 Docker Setup

```dockerfile
# backend/Dockerfile
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:20-alpine AS runner
WORKDIR /app
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./
ENV NODE_ENV=production
EXPOSE 3001
CMD ["node", "dist/main"]
```

```dockerfile
# frontend/Dockerfile
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:20-alpine AS runner
WORKDIR /app
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/public ./public
ENV NODE_ENV=production
EXPOSE 3000
CMD ["npm", "start"]
```

## 14.2 Docker Compose

```yaml
# docker-compose.yml
version: '3.8'

services:
  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: exchange_user
      POSTGRES_PASSWORD: exchange_pass
      POSTGRES_DB: betting_exchange
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U exchange_user"]
      interval: 10s
      timeout: 5s
      retries: 5

  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"
    volumes:
      - redis_data:/data
    command: redis-server --appendonly yes
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 10s
      timeout: 5s
      retries: 5

  backend:
    build: ./backend
    ports:
      - "3001:3001"
    environment:
      DATABASE_HOST: postgres
      DATABASE_PORT: 5432
      DATABASE_USER: exchange_user
      DATABASE_PASSWORD: exchange_pass
      DATABASE_NAME: betting_exchange
      REDIS_URL: redis://redis:6379
      JWT_SECRET: ${JWT_SECRET}
      NODE_ENV: production
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_healthy

  frontend:
    build: ./frontend
    ports:
      - "3000:3000"
    environment:
      NEXT_PUBLIC_API_URL: http://localhost:3001
      NEXT_PUBLIC_WS_URL: http://localhost:3001
    depends_on:
      - backend

volumes:
  postgres_data:
  redis_data:
```

## 14.3 Nginx Configuration

```nginx
upstream backend {
    server backend:3001;
}

upstream frontend {
    server frontend:3000;
}

server {
    listen 80;
    server_name your-domain.com;

    # WebSocket support
    location /socket.io/ {
        proxy_pass http://backend;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }

    # API routes
    location /api/ {
        proxy_pass http://backend;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }

    # Frontend
    location / {
        proxy_pass http://frontend;
        proxy_set_header Host $host;
    }
}
```

## 14.4 Environment Variables

```env
# .env.production
NODE_ENV=production
PORT=3001

# Database
DATABASE_HOST=postgres
DATABASE_PORT=5432
DATABASE_USER=exchange_user
DATABASE_PASSWORD=strong-password-here
DATABASE_NAME=betting_exchange
DATABASE_POOL_SIZE=20

# Redis
REDIS_URL=redis://redis:6379

# JWT
JWT_SECRET=use-a-cryptographically-secure-random-string
JWT_EXPIRES_IN=7d

# Frontend
NEXT_PUBLIC_API_URL=https://api.yourdomain.com
NEXT_PUBLIC_WS_URL=wss://api.yourdomain.com

# Rate Limiting
RATE_LIMIT_TTL=60
RATE_LIMIT_MAX=100

# Trading
TRADING_FEE_BPS=20
MAX_SLIPPAGE=5

# Monitoring
SENTRY_DSN=https://xxx@sentry.io/xxx
LOG_LEVEL=info
```

## 14.5 Deployment Platforms

**Railway (easiest):**
1. Connect GitHub repo
2. Add PostgreSQL and Redis services
3. Deploy backend and frontend as separate services
4. Set environment variables
5. Railway handles SSL, domains, scaling

**Render:**
1. Create Web Service for backend
2. Create Web Service for frontend
3. Add PostgreSQL managed database
4. Add Redis managed instance
5. Configure environment variables

**VPS (most control):**
1. Ubuntu server (4GB+ RAM, 2+ cores)
2. Install Docker + Docker Compose
3. Clone repo, set .env
4. `docker compose up -d`
5. Setup nginx reverse proxy
6. Setup Let's Encrypt SSL
7. Setup monitoring (Prometheus + Grafana)

## 14.6 Monitoring Setup

```typescript
// src/monitoring/health.controller.ts
@Controller('health')
export class HealthController {
  constructor(
    private db: HealthIndicatorService,
    private redis: HealthIndicatorService,
  ) {}

  @Get()
  async check() {
    const dbHealth = await this.db.pingCheck('database');
    const redisHealth = await this.redis.pingCheck('redis');
    return {
      status: dbHealth.status === 'up' && redisHealth.status === 'up' ? 'ok' : 'error',
      database: dbHealth,
      redis: redisHealth,
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    };
  }

  @Get('metrics')
  async metrics() {
    return {
      memory: process.memoryUsage(),
      cpu: process.cpuUsage(),
      uptime: process.uptime(),
      nodeVersion: process.version,
    };
  }
}
```

**Logging:**
```typescript
// Use Winston or Pino for structured logging
import { LoggerModule } from 'nestjs-pino';

LoggerModule.forRoot({
  pinoHttp: {
    transport: {
      target: 'pino-pretty',
      options: { singleLine: true },
    },
    level: process.env.NODE_ENV === 'production' ? 'info' : 'debug',
  },
});

// Log every request automatically
// Log every trade execution
// Log every error with stack trace
```

---

# 15. TESTING STRATEGY

## 15.1 Unit Tests - Matching Engine

```typescript
// src/matching-engine/__tests__/order-book.spec.ts
import { OrderBook } from '../order-book';
import { Order, OrderSide, OrderStatus, ContractType } from '../types';

describe('OrderBook', () => {
  let orderBook: OrderBook;

  beforeEach(() => { orderBook = new OrderBook(); });

  it('should return null for empty book', () => {
    expect(orderBook.getBestBid()).toBeNull();
    expect(orderBook.getBestAsk()).toBeNull();
  });

  it('should add and retrieve bids', () => {
    const order: Order = {
      id: '1', marketId: 'm1', userId: 'u1',
      side: OrderSide.BUY, price: 65, quantity: 100,
      filledQuantity: 0, status: OrderStatus.OPEN,
      contractType: ContractType.YES, averageFillPrice: 0, createdAt: new Date(),
    };
    orderBook.addOrder(order);
    expect(orderBook.getBestBid()).toBe(65);
  });

  it('should calculate spread correctly', () => {
    const buyOrder: Order = {
      id: '1', marketId: 'm1', userId: 'u1',
      side: OrderSide.BUY, price: 65, quantity: 100,
      filledQuantity: 0, status: OrderStatus.OPEN,
      contractType: ContractType.YES, averageFillPrice: 0, createdAt: new Date(),
    };
    const sellOrder: Order = {
      id: '2', marketId: 'm1', userId: 'u2',
      side: OrderSide.SELL, price: 68, quantity: 50,
      filledQuantity: 0, status: OrderStatus.OPEN,
      contractType: ContractType.YES, averageFillPrice: 0, createdAt: new Date(),
    };
    orderBook.addOrder(buyOrder);
    orderBook.addOrder(sellOrder);
    expect(orderBook.getSpread()).toBe(3);
  });

  it('should detect matchable orders', () => {
    const sellOrder: Order = {
      id: '2', marketId: 'm1', userId: 'u2',
      side: OrderSide.SELL, price: 65, quantity: 50,
      filledQuantity: 0, status: OrderStatus.OPEN,
      contractType: ContractType.YES, averageFillPrice: 0, createdAt: new Date(),
    };
    orderBook.addOrder(sellOrder);
    expect(orderBook.canMatchBuy(66)).toBe(true);
    expect(orderBook.canMatchBuy(64)).toBe(false);
  });

  it('should remove orders correctly', () => {
    const order: Order = {
      id: '1', marketId: 'm1', userId: 'u1',
      side: OrderSide.BUY, price: 65, quantity: 100,
      filledQuantity: 0, status: OrderStatus.OPEN,
      contractType: ContractType.YES, averageFillPrice: 0, createdAt: new Date(),
    };
    orderBook.addOrder(order);
    const removed = orderBook.removeOrder('1');
    expect(removed).not.toBeNull();
    expect(orderBook.getBestBid()).toBeNull();
  });
});
```

## 15.2 Integration Tests - Wallet

```typescript
// src/wallet/__tests__/wallet.service.spec.ts
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { WalletService } from '../wallet.service';
import { Wallet } from '../entities/wallet.entity';

describe('WalletService', () => {
  let service: WalletService;

  const mockWallet = {
    id: 'w1', availableBalance: 1000, lockedBalance: 0,
    totalDeposited: 1000, totalWithdrawn: 0, totalPnl: 0, version: 0,
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WalletService,
        { provide: getRepositoryToken(Wallet), useValue: { findOne: jest.fn().mockResolvedValue(mockWallet), save: jest.fn().mockImplementation(w => Promise.resolve(w)) } },
        { provide: 'DataSource', useValue: { transaction: jest.fn().mockImplementation(cb => cb({ findOne: jest.fn().mockResolvedValue(mockWallet), save: jest.fn() })) } },
      ],
    }).compile();
    service = module.get<WalletService>(WalletService);
  });

  it('should deposit funds', async () => {
    const wallet = await service.deposit('u1', 500);
    expect(wallet.availableBalance).toBe(1500);
  });

  it('should reject negative deposit', async () => {
    await expect(service.deposit('u1', -100)).rejects.toThrow();
  });
});
```

## 15.3 E2E Tests - Order Flow

```typescript
// test/order.e2e-spec.ts
import { Test, TestingModule } from '@nestjs/testing';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';

describe('Order Flow (e2e)', () => {
  let app: any;
  let token: string;

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    await app.init();

    await request(app.getHttpServer()).post('/auth/register').send({ email: 'test@test.com', password: 'pass123' });
    const res = await request(app.getHttpServer()).post('/auth/login').send({ email: 'test@test.com', password: 'pass123' });
    token = res.body.token;
  });

  afterAll(async () => { await app.close(); });

  it('should place a limit order', () => {
    return request(app.getHttpServer())
      .post('/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({ marketId: 'test-market', side: 'buy', type: 'limit', contractType: 'yes', price: 60, quantity: 10 })
      .expect(201)
      .expect((res) => {
        expect(res.body.status).toBe('open');
        expect(res.body.price).toBe(60);
      });
  });
});
```

## 15.4 Stress Testing

```
Use k6 or Artillery for load testing:

import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  vus: 100,        // 100 virtual users
  duration: '60s', // Run for 60 seconds
};

export default function () {
  const res = http.post('http://localhost:3001/orders', JSON.stringify({
    marketId: 'test-market',
    side: 'buy',
    type: 'limit',
    contractType: 'yes',
    price: 60,
    quantity: 10,
  }), {
    headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer token' },
  });

  check(res, {
    'status is 201': (r) => r.status === 201,
    'response time < 200ms': (r) => r.timings.duration < 200,
  });

  sleep(1);
}

Run: k6 run load-test.js

Target metrics:
- p95 latency < 200ms
- p99 latency < 500ms
- 0% error rate
- 1000+ requests/second
```

---

# 16. SECURITY

## 16.1 Authentication Security

```
JWT Best Practices:
- Use strong secret (256+ bits, cryptographically random)
- Short expiry (15min access token + 7d refresh token)
- Never store JWT in localStorage (use httpOnly cookies)
- Validate issuer and audience claims
- Implement token revocation (blacklist on logout)

Password Security:
- bcrypt with cost factor >= 12
- Never log or transmit passwords
- Implement rate limiting on login attempts
- Add account lockout after 5 failed attempts
```

## 16.2 API Security

```
1. Rate Limiting:
   - 100 requests/minute per user for trading
   - 10 requests/minute for login
   - 1000 requests/minute for public data

2. Input Validation:
   - Validate all input with class-validator
   - Sanitize strings (prevent XSS)
   - Validate price range (1-99)
   - Validate quantity (positive integer)

3. CORS:
   - Whitelist specific origins
   - Don't use wildcard (*) in production

4. HTTPS:
   - Force HTTPS in production
   - HSTS headers
   - TLS 1.2+ only

5. SQL Injection Prevention:
   - Use TypeORM parameterized queries (automatic)
   - Never concatenate user input into SQL
   - Use repository methods, not raw queries

6. WebSocket Security:
   - Authenticate on connection (JWT in handshake)
   - Validate all incoming messages
   - Rate limit per connection
   - Disconnect on invalid messages
```

## 16.3 DDoS Protection

```
1. Cloudflare (recommended):
   - Free tier: Basic DDoS protection
   - Pro tier: WAF, bot management
   - Rate limiting rules

2. Application-level:
   - Rate limiting per IP and per user
   - Request size limits
   - Connection limits per IP
   - Timeout on slow requests

3. Infrastructure:
   - Auto-scaling groups
   - Load balancer health checks
   - Circuit breakers for downstream services
```

---

# 17. ADVANCED FEATURES

## 17.1 Market Makers

Market makers provide liquidity by placing both buy and sell orders.

```typescript
// Simple market maker bot
class MarketMaker {
  async provideLiquidity(marketId: string, spread: number, quantity: number) {
    const midPrice = await this.getMidPrice(marketId);

    // Place buy order below mid
    await this.placeOrder({
      marketId, side: 'buy', type: 'limit',
      price: midPrice - spread / 2, quantity,
    });

    // Place sell order above mid
    await this.placeOrder({
      marketId, side: 'sell', type: 'limit',
      price: midPrice + spread / 2, quantity,
    });
  }

  // Continuously adjust orders based on price movement
  async run() {
    setInterval(async () => {
      await this.cancelStaleOrders();
      await this.provideLiquidity(this.marketId, this.spread, this.quantity);
    }, 5000);
  }
}
```

## 17.2 Kafka Integration (Event Streaming)

For production-scale event processing:

```
Order Placed -> Kafka Topic: orders -> Consumers:
  -> Matching Engine (process order)
  -> Audit Logger (record event)
  -> Analytics (update metrics)

Trade Executed -> Kafka Topic: trades -> Consumers:
  -> Wallet Service (update balances)
  -> Notification Service (send alerts)
  -> Price Service (update charts)
  -> Settlement Service (track positions)
```

## 17.3 CQRS + Event Sourcing

```
COMMAND SIDE (Writes):
- PlaceOrderCommand -> OrderAggregate -> OrderPlacedEvent
- CancelOrderCommand -> OrderAggregate -> OrderCancelledEvent
- ExecuteTradeCommand -> TradeAggregate -> TradeExecutedEvent

QUERY SIDE (Reads):
- OrderPlacedEvent -> Project to OrderReadModel
- TradeExecutedEvent -> Project to TradeReadModel
- Separate read database optimized for queries

Benefits:
- Read and write scales independently
- Audit trail is automatic (all events stored)
- Can replay events to rebuild state
- Complex queries don't block writes
```

## 17.4 Trade Analytics

```sql
-- Top traders by volume
SELECT buyer_id, SUM(quantity) as total_volume
FROM trades
WHERE created_at > NOW() - INTERVAL '7 days'
GROUP BY buyer_id
ORDER BY total_volume DESC
LIMIT 10;

-- Market activity heatmap
SELECT
  DATE_TRUNC('hour', created_at) as hour,
  COUNT(*) as trade_count,
  SUM(total_value) as total_value
FROM trades
WHERE market_id = ?
GROUP BY hour
ORDER BY hour;

-- User win rate
SELECT
  user_id,
  COUNT(CASE WHEN pnl > 0 THEN 1 END) as wins,
  COUNT(*) as total_trades,
  ROUND(COUNT(CASE WHEN pnl > 0 THEN 1 END) * 100.0 / COUNT(*), 2) as win_rate
FROM trade_results
GROUP BY user_id;
```

## 17.5 Notifications

```typescript
// src/notifications/notification.service.ts
@Injectable()
export class NotificationService {
  async sendTradeConfirmation(userId: string, trade: Trade) {
    // WebSocket (instant)
    this.gateway.broadcastWalletUpdate(userId, trade);

    // Email (async)
    await this.emailService.send({
      to: user.email,
      subject: 'Trade Executed',
      template: 'trade-confirmation',
      data: { trade },
    });

    // Push notification (mobile)
    await this.pushService.send(userId, {
      title: 'Trade Executed',
      body: `${trade.contractType.toUpperCase()} x${trade.quantity} @ ${trade.price}`,
    });
  }
}
```

---

# 18. PROJECT ROADMAP

## Phase 1: MVP (Weeks 1-3)

**Goals:** Core functionality works end-to-end

**Deliverables:**
- User authentication (register, login, JWT)
- Wallet system (deposit, balance check)
- Market creation (admin)
- Order placement (limit orders)
- Basic matching engine (in-memory)
- Trade execution
- Database schema + PostgreSQL
- REST API for all operations

**Learning Outcomes:**
- NestJS architecture
- TypeORM + PostgreSQL
- JWT authentication
- Database design
- Basic matching algorithms

## Phase 2: Real-Time Systems (Weeks 4-6)

**Goals:** Live trading experience

**Deliverables:**
- WebSocket gateway (Socket.IO)
- Real-time order book updates
- Live trade broadcasting
- Market subscriptions (join/leave rooms)
- Frontend trading page
- Order book visualization
- Price chart (Lightweight Charts)
- Redis pub/sub integration

**Learning Outcomes:**
- WebSocket architecture
- Real-time event distribution
- Redis pub/sub
- Frontend state management
- Chart integration

## Phase 3: Production Readiness (Weeks 7-9)

**Goals:** Reliable, scalable, secure

**Deliverables:**
- Market settlement system
- Portfolio dashboard
- Trade history
- Rate limiting
- Error handling + validation
- Unit + integration tests
- Docker + docker-compose
- CI/CD pipeline
- Monitoring + logging

**Learning Outcomes:**
- Testing strategies
- Containerization
- CI/CD
- Production deployment
- Monitoring

## Phase 4: Scaling + Advanced (Weeks 10-12)

**Goals:** Handle real-world load

**Deliverables:**
- Horizontal WebSocket scaling (Redis adapter)
- Database read replicas
- Connection pooling (PgBouncer)
- Performance optimization
- Load testing
- Market maker bots
- Advanced analytics
- Admin dashboard

**Learning Outcomes:**
- Horizontal scaling
- Performance profiling
- Load testing
- Advanced system design

---

# 19. RESUME + INTERVIEW PREPARATION

## 19.1 Resume Bullets

```
Strong resume bullets (pick 3-4):

- Built a real-time sports betting exchange with centralized order book and matching engine,
  handling 1000+ concurrent users with sub-100ms trade execution latency

- Designed and implemented a price-time priority matching engine with in-memory order books,
  Redis pub/sub for real-time broadcasting, and PostgreSQL for ACID-compliant financial transactions

- Architected an event-driven microservices system with WebSocket gateways, background workers,
  and Redis caching, achieving 99.9% uptime under load

- Implemented a wallet system with pessimistic locking, immutable transaction ledger, and
  atomic settlement processing, ensuring zero-balance-discrepancy across 100K+ transactions

- Built real-time trading UI with Next.js, Socket.IO, and TradingView charts, featuring
  live order book visualization, price charts, and portfolio tracking
```

## 19.2 Expected Interview Questions

**System Design:**
1. "How would you design a betting exchange for 1 million users?"
2. "How do you ensure no double-spending in the wallet system?"
3. "How does your matching engine handle concurrent orders?"
4. "How would you scale the WebSocket layer?"
5. "What happens if the matching engine crashes mid-trade?"
6. "How would you design idempotent order placement to handle network retries?"
7. "If you had to support 10,000 markets simultaneously, how would you partition the matching engine?"
8. "How would you design a rate limiter that works across multiple API server instances?"
9. "What happens if Redis goes down? How does your system degrade?"
10. "How would you handle a flash crash scenario where prices drop 50% in seconds?"
11. "Design a system to detect wash trading (users trading with themselves to inflate volume)"
12. "How would you implement a circuit breaker pattern for the database connection?"
13. "If you needed to migrate the database schema with zero downtime, how would you do it?"
14. "How would you design the system to support multiple currencies (USD, INR, EUR)?"
15. "What's your strategy for handling clock skew across distributed servers?"

**Backend Engineering:**
1. "Explain price-time priority matching"
2. "How do you handle race conditions in financial systems?"
3. "What isolation level would you use for wallet transactions and why?"
4. "How does Redis pub/sub work under the hood?"
5. "What's the difference between pessimistic and optimistic locking?"
6. "How does Node.js handle concurrency despite being single-threaded?"
7. "Explain the event loop and how it affects your matching engine design"
8. "What happens when you run out of database connections? How do you prevent it?"
9. "How would you implement a distributed transaction across two PostgreSQL databases?"
10. "Why did you choose DECIMAL over FLOAT for financial calculations?"
11. "How does a B-tree index work, and why is it the default in PostgreSQL?"
12. "What is connection pooling, and why doesn't PostgreSQL have it built-in?"
13. "How would you debug a memory leak in a Node.js production server?"
14. "Explain the difference between horizontal and vertical scaling with examples from your project"
15. "How do you handle database migrations in a zero-downtime deployment?"
16. "What is the N+1 query problem and how did you avoid it in this project?"
17. "How would you implement soft deletes vs hard deletes for user accounts?"
18. "What is a covering index and when would you use one?"

**Deep Dives:**
1. "Walk me through the full lifecycle of an order"
2. "How do you ensure data consistency between in-memory order book and database?"
3. "What metrics would you monitor in production?"
4. "How would you implement a circuit breaker for this system?"
5. "How do you handle a market that needs to be cancelled after trading started?"
6. "If a user reports their balance is wrong, how would you debug and fix it?"
7. "How do you prevent a user from placing an order that exceeds their balance?"
8. "What happens if two settlement processes try to settle the same market simultaneously?"
9. "How would you replay all trades from a specific day to rebuild the order book state?"
10. "If the WebSocket server crashes, how do clients recover and resync their state?"
11. "How do you handle partial fills when an order is only 60% matched?"
12. "What's your strategy for handling slow database queries in production?"
13. "How would you implement a feature to allow users to set stop-loss orders?"
14. "If you needed to add a new order type (e.g., stop-limit), what components would change?"
15. "How do you ensure that the order book snapshot sent to a new client is consistent?"
16. "What happens if a trade is executed but the WebSocket broadcast fails?"
17. "How would you implement a leaderboard of top traders by P&L?"
18. "If you had to add real-time push notifications for price alerts, how would you design it?"

**Behavioral + Architecture Decisions:**
1. "Why did you choose Node.js over Go or Rust for the matching engine?"
2. "What was the hardest technical challenge you faced building this?"
3. "If you had to rebuild this project from scratch, what would you do differently?"
4. "How did you decide between Socket.IO and raw WebSockets?"
5. "What tradeoffs did you make between consistency and availability?"
6. "How did you test the matching engine for correctness?"
7. "What would you do if a production bug caused incorrect payouts?"
8. "How did you prioritize features for the MVP vs later phases?"

## 19.3 Key Concepts to Master

```
Must-know for interviews:
- ACID properties and when to use each isolation level
- Index types (B-tree, hash, GIN) and when to use each
- Redis data structures and use cases
- WebSocket vs HTTP vs HTTP/2 vs gRPC
- Event-driven architecture patterns
- Load balancing strategies
- Caching strategies (write-through, write-back, cache-aside)
- Distributed locking algorithms
- CAP theorem and tradeoffs
- Message queue vs pub/sub vs event streaming
```

---

# 20. LEARNING RESOURCES

## 20.1 Matching Engines & Exchanges

**Books:**
- "Trading and Exchanges" by Larry Harris - The definitive book on market microstructure
- "Designing Data-Intensive Applications" by Martin Kleppmann - Essential for system design

**Videos:**
- "How Stock Exchanges Work" - YouTube (ColdFusion)
- "Building a Trading Engine" - Various tech conference talks
- "System Design: Stock Exchange" - YouTube (Gaurav Sen, System Design Interview)

**Open Source:**
- OpenDAX (github.com/openware/opendax) - Open-source exchange
- Peatio (github.com/openware/peatio) - Crypto exchange engine
- Hodl Hodl order book implementation

## 20.2 Redis

**Documentation:**
- Official: redis.io/docs
- Redis University: university.redis.io (free courses)

**Videos:**
- "Redis Explained" - YouTube (Hussein Nasser)
- "Redis Pub/Sub Deep Dive" - RedisConf talks

**Books:**
- "Redis in Action" by Josiah Carlson

## 20.3 WebSockets & Real-Time Systems

**Documentation:**
- Socket.IO: socket.io/docs
- MDN WebSocket API: developer.mozilla.org/en-US/docs/Web/API/WebSockets_API

**Videos:**
- "WebSockets vs Server-Sent Events vs Long Polling" - YouTube
- "Building Real-Time Apps with Socket.IO" - Traversy Media

## 20.4 PostgreSQL

**Documentation:**
- Official: postgresql.org/docs
- Use The Index, Luke!: use-the-index-luke.com (index optimization)

**Videos:**
- "PostgreSQL Performance Tuning" - YouTube
- "Understanding PostgreSQL Indexes" - Various

**Books:**
- "PostgreSQL: Up and Running" by Regina Obe

## 20.5 System Design

**Books:**
- "Designing Data-Intensive Applications" by Martin Kleppmann (MUST READ)
- "System Design Interview" by Alex Xu (Vol 1 & 2)

**Videos:**
- "System Design Primer" - GitHub (donnemartin/system-design-primer)
- Gaurav Sen's System Design series - YouTube
- "ByteByteGo" channel - YouTube

**Practice:**
- leetcode.com/discuss/interview-question/system-design
- github.com/donnemartin/system-design-primer

## 20.6 Go/Rust Backend

**Go:**
- "Let's Go" by Alex Edwards (book)
- Go by Example: gobyexample.com
- "Building Microservices with Go" - YouTube

**Rust:**
- "The Rust Programming Language" (official book)
- "Rust for Rustaceans" by Jon Gjengset
- Tokio runtime docs: docs.rs/tokio

## 20.7 Event-Driven Architecture

**Videos:**
- "Event-Driven Architecture Explained" - YouTube
- "Kafka vs RabbitMQ vs Redis Pub/Sub" - Hussein Nasser

**Articles:**
- Martin Fowler: martinfowler.com/articles/event-sourcing.html
- Confluent: confluent.io/blog (Kafka blog)

**Books:**
- "Building Event-Driven Microservices" by Adam Bellemare
```
