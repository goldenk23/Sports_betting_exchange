# Learn WebSockets — A Beginner Session (for the Real-Time Phase)

> Goal: by the end of this, you can read and write the `MarketGateway` in Phase 4 without feeling lost.
> Style: small ideas, one at a time. Read top to bottom. No need to memorize — just understand.

---

## 0. The one-sentence idea

> A WebSocket is a phone line that stays open between the browser and your server, so **either side can talk at any time** — instead of the browser having to ask again and again.

That's it. Everything else is detail.

---

## 1. Why you need this (the problem)

Your order book changes the instant someone places an order. You want every viewer of that market to see the new price **immediately**.

Two ways to do that:

| Approach | How it works | Problem |
|---|---|---|
| **REST polling** (what you have now) | Browser asks "any updates?" every 2 seconds | Slow, wasteful, always a bit stale |
| **WebSocket** (this phase) | Server *pushes* the update the moment it happens | Instant, efficient |

**Analogy:**
- REST = sending letters. You mail a question, wait for a reply. Repeat.
- WebSocket = a phone call. The line is open; talk whenever you want.

For a live trading screen, you need the phone call.

---

## 2. The mental model (memorize this picture)

```
   BROWSER  <===== open connection (stays alive) =====>  SERVER
      |                                                     |
      |  emit("join-market", {...})  ----------------->     |   (browser speaks)
      |                                                     |
      |  <----------------  emit("trade", {...})            |   (server speaks)
```

- The connection opens **once** and stays open.
- Messages are called **events**. An event has a **name** (a string) and some **data**.
- **Both sides** use the same two verbs:
  - `emit(name, data)` = **send** a message
  - `on(name, handler)` = **listen** for a message

If you remember only `emit` (send) and `on` (listen), you already understand 80% of it.

---

## 3. Socket.IO (the tool you're using)

Raw WebSockets are low-level. You installed **Socket.IO**, which adds the comfy features you actually want:

- **Named events** — `emit("trade", data)` instead of parsing raw text.
- **Auto-reconnect** — if the network blips, it reconnects on its own.
- **Rooms** — group connections so you can message many clients at once (huge for you — see §5).
- **Fallbacks** — works even on networks that block raw WebSockets.

You use it on both ends:
- Backend: `socket.io` (via NestJS)
- Frontend: `socket.io-client`

They speak the same language, so `emit`/`on` match up across the wire.

---

## 4. The same idea, in NestJS terms

You already know **Controllers** (handle HTTP routes). A **Gateway** is the exact same idea, but for sockets.

| HTTP world | Socket world |
|---|---|
| `@Controller()` | `@WebSocketGateway()` |
| `@Post('deposit')` (a route) | `@SubscribeMessage('join-market')` (an event) |
| `req` / `res` | the `client` socket |
| return a response | `client.emit(...)` or `server.emit(...)` |

So a Gateway is "a controller that listens for socket events instead of URLs." Nothing new to fear.

Tiny example (this is the shape of your `MarketGateway`):

```typescript
@WebSocketGateway({ cors: { origin: '...' } })
export class MarketGateway {
  @WebSocketServer()
  server: Server;            // the whole server — used to broadcast to everyone

  @SubscribeMessage('join-market')             // listen for "join-market"
  handleJoin(@ConnectedSocket() client: Socket, @MessageBody() data: any) {
    client.join(`market:${data.marketId}`);    // put this client in a room (see §5)
    return { success: true };                  // optional reply back to that client
  }
}
```

**What this means in plain words:** "When a browser sends `join-market`, grab that browser's socket and add it to a group named after the market."
---

## 5. Rooms — the key idea for your project

You have many markets. A user watching "India vs Australia" should **only** get updates for that market, not every trade on the platform.

A **room** is just a named bucket of connections. Socket.IO lets you:

- `client.join("market:123")` → add this connection to the bucket
- `server.to("market:123").emit("trade", data)` → send to **everyone in that bucket only**

```
                 room "market:123"          room "market:999"
                 ┌───────────────┐          ┌───────────────┐
   trade on 123  │  Alice  Bob   │   <--     │   Carol       │
   ───────────>  │  (get update) │          │ (gets nothing)│
                 └───────────────┘          └───────────────┘
```

Your room naming convention (from the guide): `market:${marketId}`.

**Why this matters:** rooms turn "notify the right people" from a hard problem into one line of code.

---

## 6. Authentication — who is connecting?

HTTP requests carry a JWT in the `Authorization` header. Sockets do it slightly differently: the browser sends the token **when the connection opens**, and you verify it once in a connection handler.

```typescript
async handleConnection(client: Socket) {
  try {
    const token = client.handshake.auth.token;        // browser sent this on connect
    const payload = this.jwtService.verify(token);     // reuse your existing JwtService
    client.data.user = payload;                        // remember who this socket belongs to
  } catch {
    client.disconnect();                               // bad/no token → kick them out
  }
}
```

**Key reuse:** this is exactly why your guide says *"Export `JwtService` from AuthModule for the gateway."* The gateway verifies tokens with the **same** `JwtService` your REST login already uses. No new auth system.

---

## 7. The full flow — tying it to code you already wrote

Here's the moment a trade happens, end to end. You already built the left half (Phase 3). Phase 4 is the right half.

```
 Alice places an order (REST: POST /orders)
        │
        ▼
 OrderService.placeOrder()  ← you already wrote this
        │  matches in the engine, saves trade, settles wallets
        │
        ▼
 pubSubService.publishTrade({ marketId, trade })   ← you already call this!
        │     (publishes to Redis channel "market:<id>:trades")
        ▼
 MarketGateway hears it  ──►  server.to("market:<id>").emit("trade", trade)
        │
        ▼
 Every browser in room "market:<id>" instantly shows the new trade
```

The big realization: **your `OrderService` already announces trades via `PubSubService`.** The gateway's job is mostly to (a) put clients in the right room and (b) forward those announcements out to the sockets. You're connecting two things you already have.

> Note: in the simplest version, the gateway can also expose `broadcastTrade()` / `broadcastOrderBook()` methods that `OrderService` calls directly. Redis (next section) is the scalable version of the same idea.

---

## 8. Where Redis fits (don't overthink it)

Question: what if you run **two** server instances behind a load balancer? Alice's browser is connected to Server A, Bob's to Server B. A trade processed on Server A needs to reach Bob on Server B.

```
   Alice ── Server A ──┐                 ┌── Server B ── Bob
                       │                 │
                       └──►  REDIS  ◄─────┘
                         (shared megaphone)
```

The **Redis adapter** (`@socket.io/redis-adapter`) makes all server instances share their rooms through Redis. When Server A does `server.to("market:123").emit(...)`, Redis relays it so Bob on Server B gets it too.

**What you need to know for now:** you wire it up once in `main.ts` (the `RedisIoAdapter` step in the guide), and then `server.to(room).emit(...)` "just works" across all instances. That's the whole point — your gateway code doesn't change.

---

## 9. The events your project uses (cheat sheet)

| Event name | Direction | Meaning |
|---|---|---|
| `join-market` | client → server | "Start sending me updates for this market" (joins the room) |
| `leave-market` | client → server | "Stop sending me this market's updates" (leaves the room) |
| `orderbook-update` | server → client | New order book snapshot |
| `trade` | server → client | A trade just executed |
| `place-order` | client → server | (optional) place an order over the socket instead of REST |

Same names on frontend and backend — that's how `emit` and `on` find each other.

---

## 10. Check yourself (no coding — just answer in your head)

1. What two verbs does every socket use? *(answer: `emit` to send, `on` to listen)*
2. A user opens market `abc`. Which event does the browser emit, and what does the server do with that socket? *(emit `join-market`; server does `client.join("market:abc")`)*
3. A trade executes on market `abc`. How does only the right users get it? *(`server.to("market:abc").emit("trade", ...)` — rooms)*
4. Where does the gateway get the trade data from? *(your `PubSubService` / `OrderService` already publishes it)*
5. Why export `JwtService` from `AuthModule`? *(so the gateway verifies tokens the same way REST does)*

If you can answer these, you're ready to read Phase 4 and implement it.

---

## 11. Your implementation checklist for Phase 4

- [ ] `AuthModule` exports `JwtService` (so the gateway can verify tokens).
- [ ] Create `MarketGateway` with `@WebSocketGateway({ cors: ... })`.
- [ ] `handleConnection` → verify JWT, store user on `client.data`, disconnect if invalid.
- [ ] `@SubscribeMessage('join-market')` → `client.join('market:' + marketId)` and send the current order book back.
- [ ] `@SubscribeMessage('leave-market')` → `client.leave('market:' + marketId)`.
- [ ] `broadcastTrade()` / `broadcastOrderBook()` → `server.to(room).emit(...)`, fed by your existing trade/order-book events.
- [ ] Register `GatewayModule` in `AppModule`.
- [ ] Wire the `RedisIoAdapter` in `main.ts` for multi-instance support.
- [ ] Test with the simple `test-websocket.html` page (connect, join a market, watch events arrive).

---

## 12. Mini-glossary

- **WebSocket** — an always-open, two-way connection between browser and server.
- **Socket.IO** — the library that makes WebSockets pleasant (named events, rooms, reconnect).
- **Event** — a named message: `emit("trade", data)` / `on("trade", handler)`.
- **emit / on** — send / listen. The only two verbs you really need.
- **Gateway** — NestJS class that handles socket events (a "controller for sockets").
- **Room** — a named group of connections you can message all at once (`market:<id>`).
- **Broadcast** — sending one message to many clients (usually a whole room).
- **Handshake** — the moment a connection opens; where you check the JWT.
- **Redis adapter** — shares rooms across multiple server instances so broadcasts reach everyone.

---

*You don't need to understand the whole exchange to understand this — sockets are just `emit` and `on`, organized into rooms, secured at the handshake. Start there, and the rest of Phase 4 is filling in that skeleton.*
