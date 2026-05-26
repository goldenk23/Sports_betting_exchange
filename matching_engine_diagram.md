# Matching Engine Interactive Map

## First: The Basic Trading Objects

Before thinking about the matching engine, it helps to separate the real-world bet from the trading instructions people place around it.

Imagine a sports market:

> **"Will Lakers beat Warriors tonight?"**

In this exchange, users are not placing fixed-odds bets directly with a sportsbook. They are trading contracts with each other. One user wants to buy a contract, another user wants to sell it, and the matching engine pairs compatible orders.

```mermaid
flowchart TB
    Event["Real-world event<br/>Lakers vs Warriors"]
    Market["Market<br/>Will Lakers win?"]
    ContractYes["YES contract<br/>Pays out if Lakers win"]
    ContractNo["NO contract<br/>Pays out if Lakers do not win"]

    Buyer["User A<br/>wants to BUY YES<br/>price: 60<br/>quantity: 10"]
    Seller["User B<br/>wants to SELL YES<br/>price: 58<br/>quantity: 6"]
    OrderBook["OrderBook<br/>all open buy and sell orders<br/>for this market"]
    PriceLevel["PriceLevel<br/>all orders at the same price<br/>example: all BUY orders at 60"]
    Trade["Trade<br/>matched deal<br/>6 YES contracts at price 58"]

    Event --> Market
    Market --> ContractYes
    Market --> ContractNo
    Buyer -->|creates buy order / bid| OrderBook
    Seller -->|creates sell order / ask| OrderBook
    OrderBook --> PriceLevel
    OrderBook -->|best bid can pay >= best ask| Trade

    click Market "#market" "What a market means"
    click Buyer "#order" "What an order means"
    click Seller "#bid-and-ask" "Bid and ask"
    click OrderBook "#orderbook" "What the order book stores"
    click PriceLevel "#pricelevel" "Orders grouped by price"
    click Trade "#trade" "A completed match"
```

### Market

A **market** is the thing people are trading on.

Real-world example:

```txt
Market: "Will Lakers beat Warriors?"
```

This market can have contracts like:

- `YES`: wins if Lakers win.
- `NO`: wins if Lakers do not win.

The code uses `marketId` to make sure orders for one market do not mix with orders from another market.

### Order

An **order** is a user's instruction to trade.

Real-world examples:

```ts
// User wants to buy 10 YES contracts, paying up to 60 each.
{
  side: "buy",
  type: "limit",
  contractType: "yes",
  price: 60,
  quantity: 10
}
```

```ts
// User wants to sell 6 YES contracts, accepting at least 58 each.
{
  side: "sell",
  type: "limit",
  contractType: "yes",
  price: 58,
  quantity: 6
}
```

If these two orders meet, they can trade because the buyer is willing to pay `60`, and the seller is willing to accept `58`.

### Bid And Ask

A **bid** is a buy order. It says: "I am willing to pay this price."

An **ask** is a sell order. It says: "I am willing to sell at this price."

Example order book:

| Side | Meaning | Example |
| --- | --- | --- |
| Bid | Someone wants to buy | Buy YES at `60` |
| Ask | Someone wants to sell | Sell YES at `58` |

The best bid is the highest buy price. The best ask is the lowest sell price.

```txt
Best bid = 60
Best ask = 58
```

Because `60 >= 58`, the orders cross and can be matched.

### PriceLevel

A **price level** groups orders at the same price.

Example:

```txt
BUY YES at 60:
  1. User A wants 10 contracts
  2. User C wants 5 contracts
  3. User D wants 2 contracts
```

All three orders sit at the same `PriceLevel` of `60`. If a seller arrives, User A gets filled first because they arrived first. This is FIFO: first in, first out.

### OrderBook

The **order book** is the live list of all unmatched orders for one market.

Example:

| Bids: buyers | Price | Quantity |
| --- | ---: | ---: |
| Buy YES | 60 | 17 |
| Buy YES | 55 | 8 |
| Buy YES | 50 | 12 |

| Asks: sellers | Price | Quantity |
| --- | ---: | ---: |
| Sell YES | 58 | 6 |
| Sell YES | 62 | 9 |
| Sell YES | 70 | 4 |

The matching engine looks at the best available prices first:

- Buyers are sorted high to low.
- Sellers are sorted low to high.
- If the best bid is greater than or equal to the best ask, a trade can happen.

### Trade

A **trade** is the completed match between a buy order and a sell order.

Example:

```txt
Buyer wanted: buy 10 YES for up to 60
Seller wanted: sell 6 YES for at least 58

Trade created:
6 YES contracts at price 58
```

After that:

- The seller's 6 contracts are fully filled.
- The buyer still wants 4 more contracts.
- If the buyer used a limit order, the remaining 4 can stay on the order book.
- If the buyer used a market order, the remaining 4 never stay on the order book.

## How The Basic Objects Fit Together

```mermaid
classDiagram
    direction TB

    class Market {
        +string marketId
        +string eventId
        +string status
    }

    class Order {
        +string id
        +string userId
        +OrderSide side
        +OrderType type
        +ContractType contractType
        +number price
        +number quantity
        +number filledQuantity
        +OrderStatus status
    }

    class OrderBook {
        +Map bids
        +Map asks
        +Map orderIndex
    }

    class PriceLevel {
        +number price
        +Order[] orders
        +number totalQuantity
    }

    class Trade {
        +string buyOrderId
        +string sellOrderId
        +number price
        +number quantity
        +number buyerFee
        +number sellerFee
    }

    Market "1" --> "many" Order : receives
    Market "1" --> "1" OrderBook : has
    OrderBook "1" --> "many" PriceLevel : groups by price
    PriceLevel "1" --> "many" Order : queues
    Order "buy" --> Trade : matched into
    Order "sell" --> Trade : matched into
```

Now that those objects are clear, the rest of this page explains how the engine moves an incoming order through the order book.

---

This document is a navigable walkthrough of how an order moves through the exchange. It is designed to answer three questions quickly:

- **Who owns each decision?** `MatchingEngine` handles intent, trade creation, fees, and market stats. `OrderBook` handles liquidity discovery, FIFO matching, resting orders, and snapshots.
- **What can happen to an order?** Limit orders may rest; market orders never rest. Both can fully fill, partially fill, or fail to fill remaining quantity.
- **What state changes when a match happens?** Passive orders mutate inside `OrderBook`; the active order mutates inside `MatchingEngine`; market stats update only after trades are created.

Use the Mermaid diagrams in a Markdown preview that supports Mermaid. The node labels are clickable in many viewers and jump to the matching section.

## System At A Glance

```mermaid
flowchart LR
    Client([Client / API caller])
    ME["MatchingEngine<br/>processOrder(order)"]
    Books[("Map&lt;marketId, OrderBook&gt;")]
    OB["OrderBook<br/>one per market"]
    Bids["bids Map<br/>price -> PriceLevel"]
    Asks["asks Map<br/>price -> PriceLevel"]
    Index["orderIndex Map<br/>orderId -> Order"]
    Trades["Trade[]<br/>UUID, buyer/seller, fees"]
    Snapshot["Snapshot<br/>bids, asks, spread,<br/>lastTradePrice, totalVolume"]

    Client -->|new Order| ME
    ME -->|getOrderBook(marketId)| Books
    Books --> OB
    ME -->|fillFromAsks / fillFromBids| OB
    OB --> Bids
    OB --> Asks
    OB --> Index
    OB -->|BookFill[]| ME
    ME -->|createTradesFromFills| Trades
    Trades -->|recordMarketStats| OB
    OB --> Snapshot

    click ME "#matchingengine-responsibilities" "MatchingEngine responsibilities"
    click OB "#orderbook-responsibilities" "OrderBook responsibilities"
    click Trades "#trade-and-fee-model" "Trade and fee model"
    click Snapshot "#read-model-snapshot" "Snapshot read model"
```

## OrderBook Internal Architecture

The `OrderBook` is the in-memory market state for one `marketId`. It does not create trades by itself. Its job is to hold resting liquidity, find the best available price, consume orders in the correct order, and return raw `BookFill[]` records to the `MatchingEngine`.

```mermaid
flowchart TB
    Incoming["Incoming active order<br/>from MatchingEngine"]
    Router{"Which side is incoming?"}

    BidsRoot["bids Map<br/>buy liquidity<br/>price -> PriceLevel"]
    AsksRoot["asks Map<br/>sell liquidity<br/>price -> PriceLevel"]
    BestBid["getBestBid()<br/>highest bid price"]
    BestAsk["getBestAsk()<br/>lowest ask price"]

    BidLevel["Bid PriceLevel<br/>example price: 60<br/>FIFO queue + totalQuantity"]
    AskLevel["Ask PriceLevel<br/>example price: 58<br/>FIFO queue + totalQuantity"]

    BidQueue["orders[] FIFO<br/>oldest buy first"]
    AskQueue["orders[] FIFO<br/>oldest sell first"]

    Index["orderIndex Map<br/>orderId -> resting Order"]
    Fills["BookFill[]<br/>passive order + price + quantity"]
    Snapshot["getSnapshot()<br/>sorted levels + spread + stats"]

    Incoming --> Router
    Router -->|incoming BUY consumes sellers| BestAsk
    Router -->|incoming SELL consumes buyers| BestBid

    AsksRoot --> BestAsk
    BidsRoot --> BestBid
    BestAsk --> AskLevel
    BestBid --> BidLevel

    AskLevel --> AskQueue
    BidLevel --> BidQueue
    AskQueue -->|fill level.orders[0]| Fills
    BidQueue -->|fill level.orders[0]| Fills

    BidsRoot -. resting buy orders .-> Index
    AsksRoot -. resting sell orders .-> Index
    Index -. cancelOrder lookup .-> BidLevel
    Index -. cancelOrder lookup .-> AskLevel

    BidsRoot --> Snapshot
    AsksRoot --> Snapshot

    click BidsRoot "#bids-and-asks" "How bids and asks are organized"
    click AsksRoot "#bids-and-asks" "How bids and asks are organized"
    click BidLevel "#price-levels-and-fifo" "Price levels and FIFO"
    click AskLevel "#price-levels-and-fifo" "Price levels and FIFO"
    click Index "#order-index" "Why orderIndex exists"
    click Fills "#bookfill-output" "What the book returns"
    click Snapshot "#read-model-snapshot" "Snapshot read model"
```

### Bids And Asks

The book keeps two separate maps:

| Map | Contains | Best price rule | Consumed by |
| --- | --- | --- | --- |
| `bids` | resting buy orders | highest price wins | incoming sell orders |
| `asks` | resting sell orders | lowest price wins | incoming buy orders |

Example:

```txt
bids
  60 -> buyers willing to pay 60
  55 -> buyers willing to pay 55

asks
  58 -> sellers willing to accept 58
  62 -> sellers willing to accept 62
```

If a buy order arrives, it looks at `asks` because it needs sellers. If a sell order arrives, it looks at `bids` because it needs buyers.

### Price Levels And FIFO

A `PriceLevel` is one bucket of orders at the same price:

```txt
PriceLevel 58
  totalQuantity: 11
  orders:
    1. User B sells 6 YES at 58
    2. User C sells 5 YES at 58
```

When an incoming buy order reaches price `58`, the book fills User B before User C. This preserves time priority inside the same price.

The matching priority is:

1. Best price first.
2. Oldest order first within that price.
3. Continue until the incoming quantity is filled or the next price no longer crosses the limit.

### Order Index

`orderIndex` is a shortcut for finding resting orders by ID.

Without it, cancellation would need to scan every bid level, every ask level, and every order queue. With it, the book can jump straight to the order, then update the corresponding price level.

Important detail: `orderIndex` only represents orders currently resting on the book. Once a passive order is fully filled, it is removed from both its FIFO queue and `orderIndex`.

### BookFill Output

The `OrderBook` does not create final `Trade` objects. It returns lower-level fill records:

```ts
{
  order: passiveOrder,
  price: level.price,
  quantity: fillQty
}
```

Then `MatchingEngine` uses those fills to:

- update the active order,
- decide which side is buyer or seller,
- create `Trade` records,
- calculate fees,
- update market stats.

### What Changes During A Fill

```mermaid
flowchart LR
    Before["Before fill<br/>PriceLevel 58<br/>totalQuantity: 11<br/>orders: B(6), C(5)"]
    Fill["Incoming BUY<br/>wants 8 contracts"]
    Step1["Fill B for 6<br/>B becomes FILLED<br/>remove B from queue<br/>delete B from orderIndex"]
    Step2["Fill C for 2<br/>C becomes PARTIALLY_FILLED<br/>C stays at front"]
    After["After fill<br/>PriceLevel 58<br/>totalQuantity: 3<br/>orders: C(3 remaining)"]

    Before --> Fill
    Fill --> Step1
    Step1 --> Step2
    Step2 --> After
```

Key insight: the book mutates passive liquidity immediately, but it only returns `BookFill[]`. The economic meaning of those fills is created one layer up by the `MatchingEngine`.

## Execution Timeline

```mermaid
sequenceDiagram
    autonumber
    actor Client
    participant ME as MatchingEngine
    participant OB as OrderBook
    participant PL as Best PriceLevel
    participant OI as orderIndex

    Note over Client,ME: 1. Route by market and order type
    Client->>ME: processOrder(order)
    ME->>ME: getOrderBook(order.marketId)

    alt order.type == MARKET
        Note over ME: Market orders use order.price as the slippage anchor.
        alt order.side == BUY
            ME->>ME: maxAcceptablePrice = order.price + 5
            ME->>OB: fillFromAsks(order.quantity, maxAcceptablePrice)
        else order.side == SELL
            ME->>ME: minAcceptablePrice = order.price - 5
            ME->>OB: fillFromBids(order.quantity, minAcceptablePrice)
        end
    else order.type == LIMIT
        Note over ME: Limit price is both the execution boundary and resting price.
        alt order.side == BUY
            ME->>OB: fillFromAsks(remainingQty, order.price)
        else order.side == SELL
            ME->>OB: fillFromBids(remainingQty, order.price)
        end
    end

    Note over OB,PL: 2. Consume price levels by price priority, then FIFO
    loop while remaining > 0 and best price crosses boundary
        OB->>OB: getBestAsk() or getBestBid()
        OB->>PL: level.orders[0]
        PL-->>OB: passiveOrder
        OB->>OB: fillQty = min(remaining, passive remaining)
        OB->>OB: applyFill(passiveOrder, fillQty, level.price)
        OB->>PL: level.totalQuantity -= fillQty
        OB-->>ME: append BookFill { order, price, quantity }
        opt passive order fully filled
            OB->>PL: level.orders.shift()
            OB->>OI: delete(passiveOrder.id)
        end
        opt level empty
            OB->>OB: levels.delete(level.price)
        end
    end

    Note over ME: 3. Convert book fills into economic trades
    loop for each BookFill
        ME->>ME: applyFill(activeOrder, fill.quantity, fill.price)
        ME->>ME: createTrade(buyOrder, sellOrder, price, quantity)
        Note right of ME: fee = price * quantity * 20 / 10000
    end

    alt LIMIT and remainingQty > 0
        ME->>ME: status = OPEN or PARTIALLY_FILLED
        ME->>OB: addOrder(activeOrder)
        OB->>PL: push active order at order.price
        OB->>OI: set(activeOrder.id, activeOrder)
    else MARKET and remainingQty > 0
        ME->>ME: status = PARTIALLY_FILLED or CANCELLED
        Note right of ME: remainingOrder is always null for market orders
    else fully filled
        ME->>ME: status = FILLED
    end

    opt trades.length > 0
        ME->>OB: setLastTradePrice(trade.price)
        ME->>OB: addVolume(trade.quantity)
    end

    ME-->>Client: MatchResult { trades, remainingOrder, remainingQuantity }
```

## Decision Matrix

| Incoming order | Matching boundary | Matching source | If quantity remains | Returned `remainingOrder` |
| --- | --- | --- | --- | --- |
| Buy limit | `ask <= order.price` | lowest asks first | rests on bids at `order.price` | the same order |
| Sell limit | `bid >= order.price` | highest bids first | rests on asks at `order.price` | the same order |
| Buy market | `ask <= order.price + maxSlippage` | lowest asks first | cancelled or partially filled, never rests | `null` |
| Sell market | `bid >= order.price - maxSlippage` | highest bids first | cancelled or partially filled, never rests | `null` |

## Interactive Playbooks

<details>
<summary><strong>Playbook: Buy limit crosses the spread</strong></summary>

Example setup:

| Side | Price | Quantity | Queue |
| --- | ---: | ---: | --- |
| Ask | 51 | 3 | `A1` |
| Ask | 52 | 4 | `A2`, `A3` |
| Bid | 49 | 5 | `B1` |

Incoming order:

```ts
{ side: "buy", type: "limit", price: 52, quantity: 6 }
```

Expected path:

1. `MatchingEngine.executeLimitOrder` calls `orderBook.fillFromAsks(6, 52)`.
2. `OrderBook` consumes ask `51` first, then ask `52`.
3. Passive orders fill FIFO inside each `PriceLevel`.
4. The active buy receives a rolling `averageFillPrice`.
5. If only 5 contracts are available, the remaining 1 rests as a bid at `52`.

Why it matters: aggressive limit orders can both take liquidity and become resting liquidity in the same call.
</details>

<details>
<summary><strong>Playbook: Market order meets slippage protection</strong></summary>

Example setup:

| Side | Price | Quantity |
| --- | ---: | ---: |
| Ask | 50 | 2 |
| Ask | 54 | 2 |
| Ask | 60 | 5 |

Incoming order:

```ts
{ side: "buy", type: "market", price: 50, quantity: 10 }
```

Expected path:

1. The buy market boundary is `50 + maxSlippage`, currently `55`.
2. Asks at `50` and `54` can fill.
3. Ask `60` is outside the boundary, so matching stops.
4. The remaining quantity does not rest on the book.
5. Status becomes `PARTIALLY_FILLED` if anything filled, otherwise `CANCELLED`.

Why it matters: this implementation treats market orders as bounded immediate-or-cancel orders, using `order.price` as the protection anchor.
</details>

<details>
<summary><strong>Playbook: Cancel a resting order</strong></summary>

Expected path:

1. `MatchingEngine.cancelOrder(marketId, orderId)` loads the market's `OrderBook`.
2. `OrderBook.removeOrder(orderId)` checks `orderIndex` first.
3. The order is removed from its price level.
4. `level.totalQuantity` is recomputed from remaining orders.
5. Empty price levels are deleted.
6. The removed order status becomes `CANCELLED`.

Why it matters: `orderIndex` avoids scanning every price level to find the order, while the price level remains the source of queue order.
</details>

## State Machine

```mermaid
stateDiagram-v2
    [*] --> PENDING: order constructed
    PENDING --> OPEN: limit order rests with zero fills
    PENDING --> PARTIALLY_FILLED: any partial execution
    PENDING --> FILLED: full execution
    PENDING --> CANCELLED: market order has zero executable quantity

    OPEN --> PARTIALLY_FILLED: passive or active partial fill
    OPEN --> CANCELLED: cancelOrder()
    OPEN --> FILLED: passive or active full fill

    PARTIALLY_FILLED --> FILLED: remaining quantity filled
    PARTIALLY_FILLED --> CANCELLED: cancelOrder() or market remainder expires

    FILLED --> [*]
    CANCELLED --> [*]
```

## Data Ownership

| Data | Owner | Mutated by | Notes |
| --- | --- | --- | --- |
| `orderBooks` | `MatchingEngine` | `getOrderBook` | Lazy-creates one `OrderBook` per `marketId`. |
| Active order fill fields | `MatchingEngine` | `createTradesFromFills -> applyFill` | Active side is updated after `BookFill[]` returns. |
| Passive order fill fields | `OrderBook` | `fillFromLevel -> applyFill` | Passive side is updated while walking price levels. |
| `bids` / `asks` | `OrderBook` | `addOrder`, `fillFromLevel`, `removeOrder` | Price levels are deleted once their queues are empty. |
| `orderIndex` | `OrderBook` | `addOrder`, `removeOrder`, `fillFromLevel` | Index contains resting orders only. Filled passive orders are removed. |
| Trade IDs and fees | `MatchingEngine` | `createTrade` | Each trade receives a UUID and symmetric buyer/seller fees. |
| `lastTradePrice` / `totalVolume` | `OrderBook` | `recordMarketStats` | Updated once per trade after trade creation. |

## MatchingEngine Responsibilities

```mermaid
flowchart TD
    A["processOrder(order)"] --> B["getOrderBook(marketId)"]
    B --> C{order.type}
    C -->|market| D["executeMarketOrder"]
    C -->|limit| E["executeLimitOrder"]
    D --> F["derive slippage boundary"]
    E --> G["use limit price boundary"]
    F --> H["request BookFill[]"]
    G --> H
    H --> I["apply fills to active order"]
    I --> J["create Trade objects"]
    J --> K["record market stats"]
    K --> L["return MatchResult"]
```

Key insight: the engine does not choose individual passive orders. It asks the book for fills, then turns those mechanical fills into user-facing trades.

## OrderBook Responsibilities

```mermaid
flowchart TD
    A["fillFromAsks(quantity, maxPrice)"] --> C["best ask = min(asks.keys())"]
    B["fillFromBids(quantity, minPrice)"] --> D["best bid = max(bids.keys())"]
    C --> E{best price crosses boundary?}
    D --> E
    E -->|yes| F["fillFromLevel"]
    E -->|no| G["return fills"]
    F --> H["take level.orders[0]"]
    H --> I["fill FIFO passive order"]
    I --> J["update level.totalQuantity"]
    J --> K{passive filled?}
    K -->|yes| L["shift queue and delete index entry"]
    K -->|no| M["keep order at front with remaining qty"]
    L --> N{level empty?}
    M --> O["continue if incoming qty remains"]
    N -->|yes| P["delete price level"]
    N -->|no| O
    P --> O
    O --> E
```

Key insight: price priority is recomputed each loop with `getBestBid` / `getBestAsk`; time priority is preserved by `level.orders[0]`.

## Trade And Fee Model

```mermaid
flowchart LR
    Fill["BookFill<br/>{ passive order, price, quantity }"]
    Active["activeOrder"]
    Side{"activeSide"}
    Buy["buyOrder"]
    Sell["sellOrder"]
    Trade["Trade<br/>totalValue = price * quantity<br/>fee = totalValue * 20 / 10000"]

    Fill --> Side
    Active --> Side
    Side -->|active BUY| Buy
    Side -->|passive SELL| Sell
    Side -->|active SELL| Sell
    Side -->|passive BUY| Buy
    Buy --> Trade
    Sell --> Trade
```

The trade price is always the passive price level's price. That means an aggressive order can receive price improvement if it crosses multiple better levels before hitting its limit.

## Read Model Snapshot

`OrderBook.getSnapshot(levels = 20)` returns a compact read model:

```ts
{
  bids: [{ price, totalQuantity }], // sorted high to low
  asks: [{ price, totalQuantity }], // sorted low to high
  spread,
  lastTradePrice,
  totalVolume
}
```

The snapshot intentionally hides individual orders. It exposes visible liquidity by price level, not queue membership.

## Invariants Worth Protecting

- A market order never calls `addOrder`; its `remainingOrder` is always `null`.
- `orderIndex` should only contain resting orders.
- `PriceLevel.totalQuantity` should equal the sum of unfilled quantity for the orders in that level.
- Empty price levels should be deleted from `bids` / `asks`.
- Passive fills and active fills both use the same rolling average formula.
- `lastTradePrice` should reflect the latest created trade, and `totalVolume` should increase by filled quantity, not notional value.

## Complexity Notes

| Operation | Current shape | Practical implication |
| --- | --- | --- |
| Find best bid / ask | `Math.max(...keys)` / `Math.min(...keys)` | Simple, but scans price levels each time. |
| Match across levels | loop over best price levels | Work grows with crossed levels and filled orders. |
| Fill within one level | FIFO array front with `shift()` | Clear semantics; `shift()` can become costly for very long queues. |
| Cancel by id | `orderIndex.get(orderId)` then level filter | Fast lookup, but removal still filters the level queue. |
| Snapshot | sort all visible levels, slice top N | Good for reads, but sorting cost grows with level count. |

## Source Pointers

- `backend/src/matching-engine/matching_engine.ts`: routing, slippage boundary, active fills, trade creation, fees, market stats, cancellation.
- `backend/src/matching-engine/order-book.ts`: bids/asks, FIFO queues, fill loops, snapshots, order removal.
- `backend/src/matching-engine/types.ts`: order, trade, status, side, type, and price-level contracts.
