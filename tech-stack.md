# Sports Betting Exchange — Tech Stack

## Backend

| Layer | Technology | Version | Purpose |
|-------|-----------|---------|---------|
| Runtime | Node.js | v18+ | JavaScript runtime |
| Framework | NestJS | latest | Modular server-side framework |
| Language | TypeScript | v5.x | Type-safe JavaScript |
| ORM | TypeORM | latest | Database abstraction & entity mapping |
| Database driver | pg (node-postgres) | latest | PostgreSQL client |
| Auth | Passport.js + passport-jwt | latest | Authentication middleware |
| Auth | @nestjs/jwt | latest | JWT token generation & validation |
| Password hashing | bcrypt | latest | Secure password storage |
| Validation | class-validator + class-transformer | latest | DTO validation & transformation |
| Rate limiting | @nestjs/throttler | latest | Request rate limiting |
| WebSockets | @nestjs/websockets + socket.io | latest | Real-time bidirectional communication |
| Redis client | redis (node-redis v4) | latest | Cache, pub/sub, distributed locking |
| Redis WS adapter | @socket.io/redis-adapter | latest | Horizontal WebSocket scaling |
| Config | @nestjs/config | latest | Environment variable management |
| UUID | uuid | latest | Unique ID generation |

## Database

| Technology | Version | Purpose |
|-----------|---------|---------|
| PostgreSQL | v15+ | Primary relational database |
| Redis | v7+ | Caching, pub/sub, distributed locks, rate limiting |

### PostgreSQL Features Used
- UUID primary keys (`uuid-ossp` extension)
- JSONB columns (metadata, audit data)
- Decimal precision columns (financial amounts)
- Composite & partial indexes
- `SELECT ... FOR UPDATE` pessimistic locking
- ACID transactions
- Triggers (`update_updated_at_column`)
- Foreign key constraints with `ON DELETE CASCADE`

## Frontend

| Layer | Technology | Version | Purpose |
|-------|-----------|---------|---------|
| Framework | Next.js | latest | React framework with SSR/SSG |
| Language | TypeScript | latest | Type-safe JavaScript |
| Styling | Tailwind CSS | latest | Utility-first CSS |
| HTTP client | Axios | latest | REST API calls with interceptors |
| WebSocket client | socket.io-client | latest | Real-time updates |
| State management | Zustand | latest | Lightweight global state |
| State persistence | zustand/middleware (persist) | latest | Auth state persistence |
| Date utilities | date-fns | latest | Date formatting & manipulation |
| Icons | lucide-react | latest | Icon library |
| UI utilities | clsx, tailwind-merge, class-variance-authority | latest | Conditional class merging |

## Infrastructure & DevOps

| Technology | Purpose |
|-----------|---------|
| Docker | Containerization |
| Docker Compose | Local multi-service orchestration |
| Multi-stage Dockerfile | Optimized production images |

### Docker Services
- `postgres` — PostgreSQL 15 Alpine
- `redis` — Redis 7 Alpine
- `backend` — NestJS API (Node 18 Alpine)
- `frontend` — Next.js (Node 18 Alpine, standalone output)

## Testing

| Tool | Purpose |
|------|---------|
| Jest | Unit & integration test runner |
| @nestjs/testing | NestJS test module utilities |
| ts-jest | TypeScript support for Jest |
| Supertest | HTTP E2E testing |

## Architecture Patterns

| Pattern | Where Used |
|---------|-----------|
| Price-time priority order book | Matching engine |
| Mutex / queue-based locking | Per-market concurrency control |
| Pessimistic locking (`FOR UPDATE`) | Wallet financial operations |
| Pub/Sub | Redis → WebSocket real-time broadcast |
| Repository pattern | TypeORM data access |
| DTO + validation pipe | API input validation |
| Global exception filter | Standardized error responses |
| Dependency injection | NestJS IoC container |
| Transaction wrapping | All financial mutations |
| Audit trail | `transactions` table for every balance change |
