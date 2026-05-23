# Sports Betting Exchange

A real-time prediction market / sports betting exchange inspired by platforms like Probo and Polymarket.

Users can trade on outcomes such as:

- Will RCB win today?
- Will India win the World Cup?
- Will Bitcoin cross $100k?
- Will Team A score more than 200?

This project simulates a low-latency exchange system where users buy and sell YES/NO contracts through a centralized order book.

---

# Why This Project?

This project demonstrates strong backend engineering skills including:

- Real-time systems
- Order matching engines
- Event-driven architecture
- Low latency backend systems
- WebSockets
- Distributed systems concepts
- Exchange architecture
- System design
- Scalability engineering

This is NOT a CRUD project.

It resembles actual engineering systems used in:
- trading firms
- exchanges
- real-time analytics systems
- high-scale backend infrastructure

---

# Inspiration

Inspired by:
- Probo
- Polymarket
- Zerodha
- Binance order books

---

# Core Concepts

## Prediction Market

Each market contains:
- YES token
- NO token

Example:

| Market | YES Price | NO Price |
|---|---|---|
| RCB vs CSK | ₹63 | ₹37 |

YES + NO = 100

The price represents probability.

If user buys YES at ₹63:
- and event resolves TRUE
- user receives ₹100

Profit = ₹37

If event resolves FALSE:
- YES token value becomes ₹0

---

# Core Features

## 1. Authentication

Users can:
- Sign up
- Login
- Manage profile
- View wallet balance

### Features
- JWT authentication
- OAuth (optional)
- Session management

---

## 2. Market Creation

Admin can create markets such as:
- sports matches
- elections
- crypto predictions
- weather predictions

Each market includes:
- title
- expiry time
- YES/NO contracts
- current market status

---

## 3. Wallet System

Users have:
- INR balance
- locked balance
- trade history
- portfolio

### Required Features
- deposit simulation
- withdrawal simulation
- transaction ledger
- balance consistency

---

## 4. Order Book

The heart of the exchange.

Users place:
- BUY orders
- SELL orders

Order book stores:
- bids
- asks
- quantities
- prices

### Example

BUY SIDE

| Price | Quantity |
|---|---|
| 65 | 10 |
| 64 | 20 |

SELL SIDE

| Price | Quantity |
|---|---|
| 66 | 5 |
| 67 | 8 |

---

## 5. Matching Engine

Core backend system.

Responsibilities:
- match buyers and sellers
- execute trades
- maintain consistency
- update balances
- update order books
- emit real-time events

### Supported Order Types
- Market Orders
- Limit Orders

### Matching Rules
- highest bidder matches lowest seller
- price-time priority

---

## 6. Real-Time Market Updates

All users should receive:
- live price updates
- live trades
- order book changes
- market movements

### Technologies
- WebSockets
- Socket.IO

---

## 7. Live Charts

Trading-style charts for:
- price history
- market trends
- volume

### Chart Types
- line charts
- candlestick charts
- depth charts

---

## 8. Portfolio Dashboard

Users can view:
- active positions
- P&L
- trade history
- current holdings

---

## 9. Market Settlement

After event completion:

Admin resolves market:
- YES wins
or
- NO wins

System automatically:
- settles trades
- updates balances
- closes market

---

# Technical Challenges Discussed in Video

## 1. Low Latency Systems

Market makers expect:
- extremely fast execution
- low response times
- fast updates

### Optimization Goals
- in-memory order books
- async processing
- event-driven systems
- minimal database hits

---

## 2. Concurrency

Must handle:
- simultaneous orders
- race conditions
- double spending
- consistency issues

---

## 3. Async Architecture

Required for:
- order execution
- event broadcasting
- chart updates
- notifications

---

## 4. Real-Time Communication

Users should see:
- instant price movement
- instant trades
- instant portfolio updates

---

## 5. Scalability

System should support:
- multiple markets
- thousands of concurrent users
- high order throughput

---

# Recommended Tech Stack

# Frontend

## Framework
- Next.js
- React
- TypeScript

## Styling
- Tailwind CSS

## Charts
- TradingView Lightweight Charts
- Recharts

## Real-Time
- Socket.IO Client

---

# Backend

## Recommended Languages
### Best
- Go
or
- Rust

### Alternative
- Node.js + NestJS

---

# Database

## PostgreSQL
Used for:
- users
- transactions
- market metadata
- trade history

## Redis
Used for:
- order books
- caching
- pub/sub
- real-time events

---

# Infrastructure

## Object Storage
- AWS S3 (optional)

## Deployment
- Docker
- Railway
- Render
- Fly.io

---

# Backend Architecture

```txt
Frontend
   ↓
API Gateway
   ↓
Trading Engine
   ↓
Order Book Manager
   ↓
Redis Pub/Sub
   ↓
WebSocket Gateway
   ↓
Clients receive live updates