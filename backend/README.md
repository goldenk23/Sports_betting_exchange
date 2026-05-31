# Sports Betting Exchange - Backend

A high-performance, real-time sports betting exchange backend built with NestJS, TypeScript, PostgreSQL, and Redis.

## 📋 Table of Contents

- [Overview](#overview)
- [Architecture](#architecture)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Core Components](#core-components)
- [Database Schema](#database-schema)
- [Getting Started](#getting-started)
- [Testing](#testing)
- [What Has Been Implemented](#what-has-been-implemented)

---

## 🎯 Overview

This backend powers a peer-to-peer sports betting exchange where users can:
- Place buy and sell orders on sports event outcomes (YES/NO contracts)
- Match orders in real-time using a sophisticated matching engine
- Manage wallets and transactions with ACID compliance
- Receive real-time updates via WebSocket connections
- Experience low-latency order matching with distributed locking

The system is designed for **high concurrency**, **financial accuracy**, and **real-time performance**.

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         CLIENT LAYER                             │
│                    (WebSocket + REST API)                        │
└────────────────────────┬────────────────────────────────────────┘
                         │
┌────────────────────────▼────────────────────────────────────────┐
│                      NestJS BACKEND                              │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐          │
│  │   Orders     │  │   Markets    │  │   Wallets    │          │
│  │   Module     │  │   Module     │  │   Module     │          │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘          │
│         │                  │                  │                  │
│         └──────────────────┼──────────────────┘                  │
│                            │                                     │
│         ┌──────────────────▼──────────────────┐                 │
│         │     MATCHING ENGINE (Core)          │                 │
│         │  - Order Book Management            │                 │
│         │  - Price-Time Priority Matching     │                 │
│         │  - Trade Execution                  │                 │
│         │  - Distributed Locking              │                 │
│         └──────────────────┬──────────────────┘                 │
│                            │                                     │
└────────────────────────────┼─────────────────────────────────────┘
                             │
        ┌────────────────────┼────────────────────┐
        │                    │                    │
┌───────▼────────┐  ┌────────▼────────┐  ┌───────▼────────┐
│   PostgreSQL   │  │     Redis       │  │   WebSocket    │
│   (Primary DB) │  │  - Pub/Sub      │  │   (Real-time)  │
│                │  │  - Caching      │  │                │
│  - Users       │  │  - Locking      │  │  - Order Book  │
│  - Wallets     │  │  - Rate Limit   │  │  - Trades      │
│  - Orders      │  │                 │  │  - Updates     │
│  - Trades      │  │                 │  │                │
│  - Markets     │  │                 │  │                │
└────────────────┘  └─────────────────┘  └────────────────┘
```

### Data Flow

1. **Order Placement**: Client → REST API → Matching Engine → PostgreSQL
2. **Order Matching**: Matching Engine → Trade Execution → Database Update
3. **Real-time Updates**: Trade → Redis Pub/Sub → WebSocket → All Clients
4. **Caching**: Frequently accessed data cached in Redis (60s for order books, 5min for markets)

---

## 🛠️ Tech Stack

| Technology | Purpose | Why? |
|------------|---------|------|
| **NestJS** | Backend Framework | Modular architecture, TypeScript support, built-in DI |
| **TypeScript** | Programming Language | Type safety, better developer experience |
| **PostgreSQL** | Primary Database | ACID compliance, complex queries, financial transactions |
| **Redis** | Caching & Pub/Sub | Real-time messaging, distributed locking, rate limiting |
| **Socket.IO** | WebSocket | Real-time bidirectional communication |
| **TypeORM** | ORM | Database abstraction, migrations, type-safe queries |
| **Jest** | Testing Framework | Unit and integration testing |
| **Passport JWT** | Authentication | Secure token-based auth |

---

## 📁 Project Structure

```
backend/
├── src/
│   ├── matching-engine/          # Core order matching logic
│   │   ├── matching_engine.ts    # Main matching engine
│   │   ├── order-book.ts         # Order book data structure
│   │   ├── types.ts              # Type definitions
│   │   └── test/                 # Unit tests
│   │       ├── matching_engine.test.ts
│   │       ├── order-book.test.ts
│   │       └── types.test.ts
│   │
│   └── redis/                    # Redis integration
│       ├── pubsub.service.ts     # Pub/Sub & caching service
│       └── test/
│           └── pubsub.service.test.ts
│
├── database/
│   ├── schema.sql                # Complete database schema
│   └── README.md                 # Database documentation
│
├── package.json                  # Dependencies
├── tsconfig.json                 # TypeScript config
├── nest-cli.json                 # NestJS CLI config
└── README.md                     # This file
```

---

## 🧩 Core Components

### 1. Matching Engine (`src/matching-engine/`)

The heart of the betting exchange. Handles order matching with **price-time priority**.

#### **Features:**
- ✅ **Price-Time Priority**: Best price gets matched first, then earliest timestamp
- ✅ **Distributed Locking**: Prevents race conditions using queue-based mutex locks
- ✅ **Partial Fills**: Orders can be partially filled across multiple trades
- ✅ **Order Book Management**: Separate books for YES/NO contracts
- ✅ **Trade Execution**: Atomic trade creation and order updates
- ✅ **Crash Recovery**: Order book persistence and restoration support

#### **Key Classes:**

**`MatchingEngine`** - Main orchestrator
```typescript
class MatchingEngine {
  processOrder(order: Order): Promise<MatchResult>
  cancelOrder(marketId: string, orderId: string): boolean
  getOrderBook(marketId: string, contractType?: ContractType): any
  clearOrderBook(marketId: string): void
  cleanupMarket(marketId: string): void
}
```

**`OrderBook`** - Manages bids and asks
```typescript
class OrderBook {
  addOrder(order: Order): void
  removeOrder(orderId: string): Order | null
  getBestBid(): Order | undefined
  getBestAsk(): Order | undefined
  getSnapshot(): { bids: OrderBookLevel[], asks: OrderBookLevel[] }
}
```

#### **Matching Algorithm:**

1. **Incoming Order** arrives (e.g., BUY YES @ ₹60, Qty: 10)
2. **Acquire Lock** for the market (prevents concurrent modifications)
3. **Find Match**:
   - For BUY: Find best ASK where `askPrice ≤ buyPrice`
   - For SELL: Find best BID where `bidPrice ≥ sellPrice`
4. **Execute Trade**:
   - Trade quantity = `min(remainingBuyQty, remainingSellQty)`
   - Trade price = **maker order price** (order already in book)
5. **Update Orders**:
   - Increment `filledQuantity`
   - Update status: `PENDING` → `PARTIAL` → `FILLED`
   - Remove fully filled orders from book
6. **Repeat** until no more matches or order fully filled
7. **Release Lock**

#### **Example:**

```typescript
// Order Book State:
// BIDS: [₹60 (10 qty), ₹58 (5 qty)]
// ASKS: [₹62 (8 qty), ₹65 (3 qty)]

// New SELL order: ₹59, 12 qty
// Matches with BID ₹60 (10 qty) → Trade: 10 @ ₹60
// Remaining: 2 qty @ ₹59
// Matches with BID ₹58 (5 qty) → No match (₹58 < ₹59)
// Add remaining 2 qty to ASK side @ ₹59
```

---

### 2. Redis Pub/Sub Service (`src/redis/`)

Handles real-time messaging, caching, and distributed operations.

#### **Features:**
- ✅ **Pub/Sub Messaging**: Broadcast trades and order book updates
- ✅ **Caching**: Order books (60s TTL), Market data (5min TTL)
- ✅ **Distributed Locking**: Prevent concurrent access to shared resources
- ✅ **Rate Limiting**: Protect APIs from abuse (e.g., 60 requests/minute)

#### **Key Methods:**

```typescript
class PubSubService {
  // Pub/Sub
  publishTrade(data: {marketId: string, trade: any}): Promise<void>
  publishOrderBook(marketId: string, orderBook: any): Promise<void>
  subscribe(channel: string, callback: Function): Promise<void>
  
  // Caching
  cacheOrderBook(marketId: string, orderBook: any): Promise<void>
  getCachedOrderBook(marketId: string): Promise<any | null>
  
  // Locking
  acquireLock(key: string, ttl: number): Promise<boolean>
  releaseLock(key: string): Promise<void>
  
  // Rate Limiting
  checkRateLimit(key: string, limit: number, window: number): Promise<boolean>
}
```

#### **Usage Example:**

```typescript
// Publish trade to all subscribers
await pubSubService.publishTrade({
  marketId: 'market-123',
  trade: { price: 60, quantity: 10, timestamp: new Date() }
});

// Subscribe to market updates
await pubSubService.subscribe('market:market-123:trades', (message) => {
  console.log('New trade:', JSON.parse(message));
});

// Rate limiting (5 requests per 60 seconds)
const allowed = await pubSubService.checkRateLimit('user-123', 5, 60);
if (!allowed) {
  throw new Error('Rate limit exceeded');
}
```

---

## 🗄️ Database Schema

### **Tables Overview:**

| Table | Purpose | Key Features |
|-------|---------|--------------|
| `users` | User accounts | Email, password, status |
| `wallets` | User balances | Balance, locked_balance, constraints |
| `transactions` | Audit trail | All wallet movements with metadata |
| `markets` | Betting markets | Title, category, expiry, resolution |
| `orders` | User orders | Side, price, quantity, status, idempotency |
| `trades` | Executed trades | Buyer, seller, price, quantity |
| `positions` | User holdings | Quantity, avg price, PnL |
| `settlements` | Market resolutions | Final outcome, payouts |

### **Key Design Decisions:**

1. **ACID Compliance**: PostgreSQL ensures atomic transactions
2. **Idempotency**: `UNIQUE(user_id, idempotency_key)` prevents duplicate orders
3. **Self-Trade Prevention**: `CHECK (buyer_id != seller_id)`
4. **Balance Constraints**: `CHECK (balance >= 0)` prevents negative balances
5. **Indexes**: Optimized for matching engine queries
   ```sql
   CREATE INDEX idx_orders_matching ON orders(
     market_id, contract_type, side, price, status
   ) WHERE status IN ('pending', 'partial');
   ```

### **Entity Relationships:**

```
users (1) ──→ (1) wallets
  │
  ├──→ (N) orders
  ├──→ (N) trades (as buyer/seller)
  ├──→ (N) positions
  └──→ (N) transactions

markets (1) ──→ (N) orders
         │
         └──→ (N) trades
```

---

## 🚀 Getting Started

### **Prerequisites:**

- Node.js 18+
- PostgreSQL 14+
- Redis 7+
- Docker (optional)

### **Installation:**

```bash
# Navigate to backend directory
cd backend

# Install dependencies
npm install

# Set up environment variables
cp .env.example .env
# Edit .env with your database and Redis credentials

# Run PostgreSQL (Docker)
docker run -d -p 5432:5432 \
  -e POSTGRES_USER=exchange_user \
  -e POSTGRES_PASSWORD=exchange_password \
  -e POSTGRES_DB=betting_exchange \
  postgres:14

# Run Redis (Docker)
docker run -d -p 6379:6379 redis:latest

# Initialize database
psql -U exchange_user -d betting_exchange -h localhost -f database/schema.sql
```

### **Running the Application:**

```bash
# Development mode
npm run start:dev

# Production mode
npm run build
npm run start:prod
```

---

## 🧪 Testing

### **Run Tests:**

```bash
# Matching Engine tests
npx ts-node src/matching-engine/test/matching_engine.test.ts
npx ts-node src/matching-engine/test/order-book.test.ts
npx ts-node src/matching-engine/test/types.test.ts

# Redis Pub/Sub tests (requires Redis running)
npx ts-node src/redis/test/pubsub.service.test.ts
```

### **Test Coverage:**

| Component | Test File | Status |
|-----------|-----------|--------|
| Matching Engine | `matching_engine.test.ts` | ✅ Implemented |
| Order Book | `order-book.test.ts` | ✅ Implemented |
| Types | `types.test.ts` | ✅ Implemented |
| Redis Pub/Sub | `pubsub.service.test.ts` | ✅ Implemented |

---

## ✅ What Has Been Implemented

### **1. Core Matching Engine** ✅
- [x] Order book data structure with price-time priority
- [x] Buy/Sell order matching algorithm
- [x] Partial order fills
- [x] Trade execution and recording
- [x] Distributed locking (queue-based mutex)
- [x] Order cancellation
- [x] Order book snapshots
- [x] Market cleanup and memory management
- [x] Crash recovery support (persistence hooks)

### **2. Redis Integration** ✅
- [x] Pub/Sub service for real-time messaging
- [x] Trade broadcasting
- [x] Order book broadcasting
- [x] Caching layer (order books, market data)
- [x] Distributed locking
- [x] Rate limiting
- [x] Cache invalidation

### **3. Database Schema** ✅
- [x] Complete PostgreSQL schema with 8 tables
- [x] ACID-compliant transaction design
- [x] Idempotency support
- [x] Self-trade prevention
- [x] Balance constraints
- [x] Optimized indexes for matching engine
- [x] Audit trail (transactions table)
- [x] Auto-updating timestamps (triggers)

### **4. Type System** ✅
- [x] Order types and enums
- [x] Trade types
- [x] Order book types
- [x] Match result types
- [x] Full TypeScript type safety

### **5. Testing** ✅
- [x] Matching engine unit tests
- [x] Order book unit tests
- [x] Redis service integration tests
- [x] Type validation tests

---

## 🔜 Next Steps (Not Yet Implemented)

### **Backend Services:**
- [ ] REST API endpoints (NestJS controllers)
- [ ] WebSocket gateway for real-time updates
- [ ] Authentication & authorization (JWT)
- [ ] User management service
- [ ] Wallet management service
- [ ] Market management service
- [ ] Settlement service
- [ ] Transaction service

### **Infrastructure:**
- [ ] Docker Compose setup
- [ ] CI/CD pipeline
- [ ] Monitoring and logging
- [ ] Load balancing
- [ ] Database migrations
- [ ] API documentation (Swagger)

### **Advanced Features:**
- [ ] Order expiration
- [ ] Stop-loss orders
- [ ] Market maker incentives
- [ ] Analytics and reporting
- [ ] Admin dashboard

---

## 📚 Key Concepts

### **Price-Time Priority**
Orders are matched based on:
1. **Price**: Best price gets priority (highest bid, lowest ask)
2. **Time**: Among same price, earliest order gets priority (FIFO)

### **Order Lifecycle**
```
PENDING → PARTIAL → FILLED
   ↓
CANCELLED
```

### **Trade Execution**
- **Maker**: Order already in the book (provides liquidity)
- **Taker**: Incoming order (takes liquidity)
- **Trade Price**: Always the maker's price

### **Distributed Locking**
Prevents race conditions when multiple orders arrive simultaneously for the same market. Uses a queue-based mutex instead of busy-wait loops.

---

## 🤝 Contributing

When adding new features:
1. Follow existing code structure
2. Add TypeScript types
3. Write unit tests
4. Update this README
5. Document complex logic with comments

---

## 📄 License

ISC

---

## 📞 Support

For questions or issues, please refer to the main project README or create an issue in the repository.

---

**Built with ❤️ for high-performance, real-time betting exchanges**
