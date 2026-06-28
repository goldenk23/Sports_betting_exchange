# WebSocket — Visual Map (Phase 4: Real-Time)

> Look at the trees, skip the prose. This is the whole concept at a glance.
> Built against **your** code (`OrderService`, `PubSubService`, `AuthModule`), not generic examples.

---

## ⭐ TL;DR — the whole thing in one frame

```
                              WEBSOCKET
                                 │
        ┌────────────────────────┼─────────────────────────┐
        │                        │                         │
   it's a PHONE LINE      TWO VERBS drive everything   ORGANIZED in ROOMS
   (stays open)                  │                         │
                          ┌──────┴──────┐            client.join("market:123")
                          │             │            server.to("market:123").emit(...)
                     emit = SEND    on = LISTEN
```

**One line to remember:** *socket = `emit` (send) + `on` (listen), grouped into rooms, secured once at connect.*

---

## 1. REST vs WebSocket — why you need this

```
REST (letters)                          WebSocket (phone call)
─────────────────                       ──────────────────────────
   BROWSER                                 BROWSER ═══════════ SERVER
     │  "update?" ──>                        │  ◄══ push! ═══  │
     │  ◄── (stale) ──                       │  ◄══ push! ═══  │
     │  "update?" ──>   wasteful + slow      │  ◄══ push! ═══  │  instant + efficient
     │  ◄── (stale) ──                       │  (line stays open, server talks first)
```

For a live order book, you need the phone call — every trader must see the new price **the instant** a match happens.

---

## 2. The two verbs (memorize only these)

```
   emit("trade", { price, qty })   ──►  SEND a named message
   on("trade",  (data) => {...})   ──►  LISTEN for a named message

   ↑ same two verbs on BOTH ends (browser + server), same event names ↑
```

An **event** = a name (`"trade"`) + some **data** (a JSON object). That's all a message is.

---

## 3. NestJS translation — Gateway = "controller for sockets"

```
   HTTP world                            SOCKET world (NEW in Phase 4)
   ────────────                          ───────────────────────────────
   @Controller()                 ══►     @WebSocketGateway({ cors: {...} })
   @Post('deposit')              ══►     @SubscribeMessage('join-market')
   req / res                     ══►     the client socket
   return response               ══►     client.emit(...) / server.emit(...)
   (request ends)                ══►     (connection stays open)
```

Nothing new to fear. A Gateway is just a Controller that listens for **event names** instead of **URL paths**.

---

## 4. ROOMS — the one trick that makes this easy

You have many markets. A trader watching "India vs Australia" must **only** get that market's updates.

```
                 server.to("market:123").emit("trade", data)
                              │
         ┌────────────────────┴───────────────────┐
         ▼                                        ▼
   room "market:123"                       room "market:999"
   ┌─────────────────┐                     ┌─────────────────┐
   │ Alice  Bob   ✅ │  ← gets the trade   │ Carol       🚫  │  ← gets nothing
   └─────────────────┘                     └─────────────────┘

   client.join("market:123")   → put THIS connection in the bucket
   client.leave("market:123")  → take it out
```

> Rooms turn "notify exactly the right people" into **one line of code.**
> Convention in your guide: room name = `market:${marketId}`.

---

## 5. The Full Flow — tied to code YOU ALREADY WRODE ✅

The big realization: **half the flow is already built.** Phase 4 just connects the socket end.

```
   Alice:  POST /orders   (REST)
              │
              ▼
   ┌─────────────────────────────────────────────┐
   │ OrderService.placeOrder()        ✅ EXISTS   │   src/order/order.service.ts
   │   match in engine → save trade → settle      │
   │   │                                          │
   │   ├──► pubSubService.publishTrade(...)  ✅   │   channel: market:<id>:trades
   │   └──► pubSubService.publishOrderBook(...) ✅│   channel: market:<id>:orderbook
   └─────────────────────────────────────────────┘
              │  (Redis pub/sub — you already call this!)
              ▼
   ┌─────────────────────────────────────────────┐
   │ MarketGateway  ◄── NEW (Phase 4)             │   src/gateway/market.gateway.ts
   │   subscribes to those channels               │
   │   forwards each message to the right room:   │
   │     server.to("market:<id>").emit("trade")   │
   └─────────────────────────────────────────────┘
              │
              ▼
   every browser in the room updates instantly
```

```
   YOU ALREADY BUILT (Phase 3)          │   PHASE 4 (the new part)
   ───────────────────────────────────  │  ──────────────────────────────
   OrderService.placeOrder()            │   MarketGateway
   PubSubService.publishTrade()         │   handleConnection() (JWT check)
   PubSubService.publishOrderBook()     │   join-market / leave-market
   Redis channels (trades + orderbook)  │   broadcastTrade / broadcastOrderBook
                                        │   RedisIoAdapter in main.ts
```

> So the gateway's real job is small: **(a)** put clients in the right room, **(b)** subscribe to your existing Redis channels, **(c)** `emit` each message to that room.

---

## 6. Auth — same JWT, checked ONCE (at connect)

```
   browser connects, sending token at handshake
              │
              ▼
   handleConnection(client)
              │
       ┌──────┴───────────────────────────────┐
       │ this.jwtService.verify(token)        │   ◄── REUSE the same JwtService
       └──────┬───────────────────────────────┘     as REST login (no new auth!)
              │
              ├─ valid   ──►  client.data.user = payload    (remember who)
              └─ invalid ──►  client.disconnect()           (kick them out)
```

```
   WHERE THE TOKEN LIVES
   ─────────────────────
   REST:        Authorization: Bearer eyJhbGc...    (every request)
   SOCKET:      handshake.auth.token                 (ONCE, at connect)
```

### ⚠️ REAL GAP in your repo right now

```
   AuthModule.exports  (src/auth/auth.module.ts)
   ─────────────────────────────────────────────
   ✅ AuthService      (logic: login, register)
   ✅ JwtStrategy      (validates token + loads user from DB)
   ❌ JwtService       ← NOT exported yet → gateway can't call verify()
```

**Phase 4 action:** add `JwtService` to `AuthModule.exports` so the `MarketGateway` can call `jwtService.verify()` the same way REST does. (It's already provided internally via `JwtModule.registerAsync(...)` — just not re-exported yet.)

---

## 7. Event cheat sheet (names match on both ends)

```
   EVENT             DIRECTION         MEANING
   ────────────────  ───────────────── ──────────────────────────────
   join-market       client → server   "send me this market's updates"
   leave-market      client → server   "stop sending me this market"
   orderbook-update  server → client   new order book snapshot
   trade             server → client   a trade just executed
   place-order       client → server   (optional) order over socket
```

> The frontend `socket.io-client` and backend `socket.io` use the **same names** — that's how `emit` finds the matching `on` across the wire.

---

## 8. Redis adapter — multi-server scale (wire once, forget)

Problem: 2 servers behind a load balancer. Alice on Server A, Bob on Server B. A trade on A must reach Bob on B.

```
   Alice ── Server A ──┐                       ┌── Server B ── Bob
                       │                       │
                       └──►  REDIS  ◄──────────┘
                          (shared megaphone)
```

```
   The adapter (@socket.io/redis-adapter) shares rooms across instances.
   After wiring it in main.ts (RedisIoAdapter):
       server.to("market:123").emit(...)
   "just works" for Bob on Server B too — even though he's on a different box.
   Your GATEWAY CODE does not change. That's the whole point.
```

---

## 9. Phase 4 checklist (with your real to-dos)

```
   [ ] AuthModule: add JwtService to exports   ← REAL GAP, see §6
   [ ] src/gateway/market.gateway.ts  @WebSocketGateway({ cors })
   [ ] handleConnection() → verify JWT, store on client.data, disconnect if bad
   [ ] @SubscribeMessage('join-market') → client.join('market:'+id) + send current book
   [ ] @SubscribeMessage('leave-market') → client.leave('market:'+id)
   [ ] subscribe to PubSubService channels (market:<id>:trades / :orderbook)
       → forward via server.to(room).emit(...)
   [ ] GatewayModule registered in AppModule
   [ ] RedisIoAdapter wired in main.ts
   [ ] test-websocket.html: connect → join a market → watch events arrive
```

---

## 10. Mini-glossary

```
   WebSocket      open, two-way browser↔server connection
   Socket.IO      lib making WebSockets pleasant (named events, rooms, reconnect)
   event          a named message: emit("trade", data) / on("trade", fn)
   emit / on      send / listen — the only two verbs you really need
   Gateway        NestJS class handling socket events ("controller for sockets")
   Room           named group of connections you message all at once (market:<id>)
   Broadcast      sending one message to many clients (usually a whole room)
   Handshake      the moment a connection opens — where you check the JWT
   Redis adapter  shares rooms across server instances so broadcasts reach everyone
```

---

*Start with §2 (`emit`/`on`) and §4 (rooms). Everything else is plumbing for those two ideas.
Your `OrderService` + `PubSubService` already feed the data — Phase 4 is the last hop to the browser.*
