# 🏗️ Sports Betting Exchange - Architecture

## 📐 System Architecture Diagram

```
╔═════════════════════════════════════════════════════════════════════════════╗
║                           🖥️  CLIENT LAYER                                  ║
╠═════════════════════════════════════════════════════════════════════════════╣
║                                                                             ║
║    ┌─────────────────────┐              ┌─────────────────────┐           ║
║    │   📱 Next.js App    │◄────HTTP────►│  🔌 Socket.IO       │           ║
║    │   (React Frontend)  │              │     Client          │           ║
║    └─────────────────────┘              └─────────────────────┘           ║
║                                                                             ║
╚═════════════════════════════════════════════════════════════════════════════╝
                 │                                │
                 │ REST API                       │ WebSocket
                 ▼                                ▼
╔═════════════════════════════════════════════════════════════════════════════╗
║                        🚀 NESTJS APPLICATION                                ║
╠═════════════════════════════════════════════════════════════════════════════╣
║                                                                             ║
║  ┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓  ║
║  ┃                    🛡️  API GATEWAY LAYER                            ┃  ║
║  ┣━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┫  ║
║  ┃                                                                       ┃  ║
║  ┃   🔐 JWT Auth  │  ⏱️  Rate Limiter  │  ⚠️  Exception Filter         ┃  ║
║  ┃                                                                       ┃  ║
║  ┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛  ║
║                                                                             ║
║  ┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓  ║
║  ┃                      📡 CONTROLLER LAYER                             ┃  ║
║  ┣━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┫  ║
║  ┃                                                                       ┃  ║
║  ┃   👤 Auth    💰 Wallet    📊 Market    📝 Order    💱 Trade          ┃  ║
║  ┃   📈 Position    ⚖️  Settlement    ❤️  Health                        ┃  ║
║  ┃                                                                       ┃  ║
║  ┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛  ║
║                                                                             ║
║  ┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓  ║
║  ┃                    ⚙️  SERVICE LAYER (Business Logic)                ┃  ║
║  ┣━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┫  ║
║  ┃                                                                       ┃  ║
║  ┃   AuthService  │  WalletService  │  MarketService                    ┃  ║
║  ┃   OrderService │  TradeService   │  PositionService                  ┃  ║
║  ┃   SettlementService                                                   ┃  ║
║  ┃                                                                       ┃  ║
║  ┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛  ║
║                                                                             ║
║  ┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓  ║
║  ┃                    🎯 MATCHING ENGINE (In-Memory)                    ┃  ║
║  ┣━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┫  ║
║  ┃                                                                       ┃  ║
║  ┃   • Order Book (Price-Time Priority)                                 ┃  ║
║  ┃   • Trade Execution                                                   ┃  ║
║  ┃   • Mutex Locks (Concurrency)                                        ┃  ║
║  ┃   • Market Cleanup                                                    ┃  ║
║  ┃                                                                       ┃  ║
║  ┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛  ║
║                                                                             ║
║  ┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓  ║
║  ┃                    💾 PERSISTENCE LAYER (TypeORM)                    ┃  ║
║  ┣━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┫  ║
║  ┃                                                                       ┃  ║
║  ┃   📦 Entities:                                                        ┃  ║
║  ┃   User │ Wallet │ Transaction │ Market │ Order                       ┃  ║
║  ┃   Trade │ Position │ Settlement                                      ┃  ║
║  ┃                                                                       ┃  ║
║  ┃   🔧 Features:                                                        ┃  ║
║  ┃   • CRUD Operations                                                   ┃  ║
║  ┃   • Transaction Management                                            ┃  ║
║  ┃   • Pessimistic Locking (SELECT FOR UPDATE)                          ┃  ║
║  ┃                                                                       ┃  ║
║  ┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛  ║
║                                                                             ║
╚═════════════════════════════════════════════════════════════════════════════╝
                                    │
                                    ▼
╔═════════════════════════════════════════════════════════════════════════════╗
║                        🗄️  INFRASTRUCTURE LAYER                             ║
╠═════════════════════════════════════════════════════════════════════════════╣
║                                                                             ║
║  ┌───────────────────────────┐        ┌───────────────────────────┐       ║
║  │   🐘 PostgreSQL           │        │   🔴 Redis                │       ║
║  ├───────────────────────────┤        ├───────────────────────────┤       ║
║  │                           │        │                           │       ║
║  │  📋 Tables:               │        │  ⚡ Features:             │       ║
║  │  • users                  │        │  • Pub/Sub (Real-time)    │       ║
║  │  • wallets                │        │  • Caching                │       ║
║  │  • transactions           │        │  • Distributed Locks      │       ║
║  │  • markets                │        │  • Rate Limiting          │       ║
║  │  • orders                 │        │  • Socket.IO Adapter      │       ║
║  │  • trades                 │        │                           │       ║
║  │  • positions              │        │                           │       ║
║  │  • settlements            │        │                           │       ║
║  │                           │        │                           │       ║
║  │  ✅ ACID Transactions     │        │  🔄 Horizontal Scaling    │       ║
║  │  🔒 Pessimistic Locking   │        │                           │       ║
║  └───────────────────────────┘        └───────────────────────────┘       ║
║                                                                             ║
╚═════════════════════════════════════════════════════════════════════════════╝

╔═════════════════════════════════════════════════════════════════════════════╗
║                    🔌 REAL-TIME COMMUNICATION LAYER                         ║
╠═════════════════════════════════════════════════════════════════════════════╣
║                                                                             ║
║  ┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓  ║
║  ┃                    🌐 WebSocket Gateway (Socket.IO)                  ┃  ║
║  ┣━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┫  ║
║  ┃                                                                       ┃  ║
║  ┃   🔐 JWT Authentication                                               ┃  ║
║  ┃   🏠 Room Management (join-market, leave-market)                     ┃  ║
║  ┃   📡 Event Broadcasting:                                              ┃  ║
║  ┃      • orderbook-update                                               ┃  ║
║  ┃      • trade                                                          ┃  ║
║  ┃      • market-update                                                  ┃  ║
║  ┃                                                                       ┃  ║
║  ┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛  ║
║                                                                             ║
║  ┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓  ║
║  ┃                    📢 PubSub Service (Redis)                         ┃  ║
║  ┣━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┫  ║
║  ┃                                                                       ┃  ║
║  ┃   • publishTrade()                                                    ┃  ║
║  ┃   • publishOrderBook()                                                ┃  ║
║  ┃   • subscribe() / unsubscribe()                                       ┃  ║
║  ┃                                                                       ┃  ║
║  ┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛  ║
║                                                                             ║
╚═════════════════════════════════════════════════════════════════════════════╝
```

---

## 📊 Data Flow: Order Placement (Critical Path)

```
┌──────────┐
│  Client  │
└────┬─────┘
     │ POST /orders
     ▼
┌─────────────────┐
│ OrderController │
└────┬────────────┘
     │
     ▼
┌─────────────────┐
│  OrderService   │──────────────────────────────────────┐
└────┬────────────┘                                      │
     │                                                    │
     │ 1. Validate Market                                │
     ▼                                                    │
┌─────────────────┐                                      │
│ MarketService   │                                      │
└─────────────────┘                                      │
     │                                                    │
     │ 2. Lock Funds                                     │
     ▼                                                    │
┌─────────────────┐                                      │
│ WalletService   │ (Transaction Start)                  │
└─────────────────┘                                      │
     │                                                    │
     │ 3. Create Order                                   │
     ▼                                                    │
┌─────────────────┐                                      │
│ Order Entity    │                                      │
└─────────────────┘                                      │
     │                                                    │
     │ 4. Process Order                                  │
     ▼                                                    │
┌──────────────────┐                                     │
│ Matching Engine  │ (In-Memory, Mutex Lock)             │
└────┬─────────────┘                                     │
     │                                                    │
     │ 5. Execute Trades (if matched)                    │
     ▼                                                    │
┌─────────────────┐                                      │
│  TradeService   │                                      │
└────┬────────────┘                                      │
     │                                                    │
     │ 6. Settle Funds                                   │
     ▼                                                    │
┌─────────────────┐                                      │
│ WalletService   │ (settleTrade)                        │
└─────────────────┘                                      │
     │                                                    │
     │ 7. Update Positions                               │
     ▼                                                    │
┌─────────────────┐                                      │
│ PositionService │                                      │
└─────────────────┘                                      │
     │                                                    │
     │ 8. Update Market Stats                            │
     ▼                                                    │
┌─────────────────┐                                      │
│ MarketService   │                                      │
└─────────────────┘                                      │
     │                                                    │
     │ 9. Broadcast Updates                              │
     ▼                                                    │
┌─────────────────┐                                      │
│ PubSubService   │──► Redis ──► WebSocket Gateway ──►  │
└─────────────────┘                                      │
     │                                                    │
     │ (Transaction Commit)                              │
     ▼                                                    │
┌─────────────────┐                                      │
│   PostgreSQL    │◄─────────────────────────────────────┘
└─────────────────┘
```

---

## 🔄 Module Dependencies

```
AppModule
├── ConfigModule (Global)
├── TypeOrmModule (Database)
├── ThrottlerModule (Rate Limiting)
│
├── UserModule
│   └── User Entity
│
├── AuthModule
│   ├── User Entity
│   ├── Wallet Entity
│   ├── JwtModule
│   └── PassportModule
│
├── WalletModule
│   ├── Wallet Entity
│   ├── Transaction Entity
│   └── WalletService (lockFunds, unlockFunds, settleTrade, credit)
│
├── MarketModule
│   ├── Market Entity
│   ├── MarketService
│   └── SettlementModule (forwardRef)
│
├── OrderModule
│   ├── Order Entity
│   ├── OrderService
│   ├── MarketModule
│   ├── WalletModule
│   ├── TradeModule
│   ├── PositionModule
│   └── MatchingEngine (Injected)
│
├── TradeModule
│   ├── Trade Entity
│   └── TradeService
│
├── PositionModule
│   ├── Position Entity
│   └── PositionService
│
├── SettlementModule
│   ├── Settlement Entity
│   ├── Order Entity
│   ├── Position Entity
│   ├── SettlementService
│   ├── MarketModule
│   ├── PositionModule
│   ├── WalletModule
│   └── MatchingEngine (Injected)
│
├── GatewayModule
│   ├── MarketGateway (WebSocket)
│   ├── AuthModule
│   └── OrderModule
│
├── HealthModule
│   └── HealthController
│
└── Providers (Global)
    ├── MatchingEngine
    └── PubSubService
```

---

## 🔐 Security & Middleware Flow

```
Incoming Request
      │
      ▼
┌─────────────────┐
│  CORS Middleware│
└────┬────────────┘
     │
     ▼
┌─────────────────┐
│ Validation Pipe │ (class-validator)
└────┬────────────┘
     │
     ▼
┌─────────────────┐
│ Throttler Guard │ (Rate Limiting)
└────┬────────────┘
     │
     ▼
┌─────────────────┐
│ JWT Auth Guard  │ (Protected Routes)
└────┬────────────┘
     │
     ▼
┌─────────────────┐
│   Controller    │
└────┬────────────┘
     │
     ▼
┌─────────────────┐
│    Service      │
└────┬────────────┘
     │
     ▼
┌─────────────────┐
│   Response      │
└────┬────────────┘
     │
     ▼
┌─────────────────┐
│ Exception Filter│ (Error Handling)
└─────────────────┘
```

---

## 💾 Database Transaction Flow

```
┌─────────────────────────────────────────────────────────┐
│              Order Placement Transaction                 │
│                                                          │
│  BEGIN TRANSACTION                                       │
│    │                                                     │
│    ├─► SELECT wallet FOR UPDATE (Pessimistic Lock)      │
│    │                                                     │
│    ├─► UPDATE wallet (Lock Funds)                       │
│    │                                                     │
│    ├─► INSERT transaction (Audit)                       │
│    │                                                     │
│    ├─► INSERT order                                     │
│    │                                                     │
│    ├─► [If Trade Executed]                              │
│    │   ├─► INSERT trade                                 │
│    │   ├─► SELECT buyer_wallet FOR UPDATE               │
│    │   ├─► SELECT seller_wallet FOR UPDATE              │
│    │   ├─► UPDATE buyer_wallet (Deduct locked)          │
│    │   ├─► UPDATE seller_wallet (Credit + Unlock)       │
│    │   ├─► INSERT buyer_transaction                     │
│    │   ├─► INSERT seller_transaction                    │
│    │   ├─► UPSERT buyer_position                        │
│    │   ├─► UPSERT seller_position                       │
│    │   └─► UPDATE market (Stats)                        │
│    │                                                     │
│  COMMIT                                                  │
│    │                                                     │
│    └─► [On Error: ROLLBACK - All changes reverted]      │
│                                                          │
└─────────────────────────────────────────────────────────┘
```

---

## 🎯 Key Architectural Decisions

### 1. **In-Memory Matching Engine**
- **Why**: Ultra-low latency for order matching
- **Trade-off**: Requires crash recovery mechanism
- **Solution**: Persist order books to Redis periodically

### 2. **Pessimistic Locking**
- **Why**: Prevent race conditions in financial operations
- **Trade-off**: Slightly lower concurrency
- **Solution**: Lock only critical sections, use row-level locks

### 3. **Redis Pub/Sub**
- **Why**: Real-time updates, horizontal scaling
- **Trade-off**: Additional infrastructure
- **Solution**: Fallback to polling if Redis unavailable

### 4. **Transaction Wrapping**
- **Why**: ACID guarantees for financial operations
- **Trade-off**: Performance overhead
- **Solution**: Optimize query patterns, use connection pooling

### 5. **WebSocket for Real-time**
- **Why**: Instant order book updates
- **Trade-off**: Connection management complexity
- **Solution**: Automatic reconnection, heartbeat mechanism

---

This architecture ensures:
✅ **Correctness**: No money lost/created  
✅ **Performance**: <50ms order processing  
✅ **Scalability**: Horizontal scaling with Redis  
✅ **Reliability**: Transaction rollback on errors  
✅ **Real-time**: WebSocket updates <10ms  
