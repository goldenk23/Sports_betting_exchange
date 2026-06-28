# BUILD THE FRONTEND — Velocity Exchange Trading Terminal

> **Role:** You are a senior frontend engineer. Build a complete, production-quality, **fully working** frontend for a real-time sports prediction-market exchange, and wire every screen to the backend that is **already built and running**. Pixel-faithful to the provided Google Stitch design.

---

## 0. TL;DR (read first)

- **Product:** A real-time prediction-market trading terminal (binary YES/NO contracts, fixed ₹100 payout). Think Polymarket, dark "trading-desk" aesthetic.
- **Stack:** **Next.js 16** (App Router) + **React 19** + **TypeScript** + **Tailwind CSS v4** (CSS-based config, NO `tailwind.config.js`) + **`socket.io-client`**.
- **Three screens:** Auth (login/register), Trading dashboard (the main app), Portfolio.
- **Backend is done.** Connect to it exactly as specified in §4 (REST) and §5 (WebSocket). Do NOT invent endpoints or event names — they are all listed below.
- **Design source:** Four self-contained HTML mockups + a `DESIGN.md` live in `frontend_desktop/`. Reimplement them as React components, **do not** copy the Tailwind-v3-CDN classes verbatim — convert to Tailwind v4 `@theme` tokens (see §3.2).

---

## 1. What you are building

A **desktop-first** (then responsive-down) trading terminal for a binary-options/prediction market. Users:

1. Register / log in (JWT).
2. See a list of active markets; pick one (e.g. *"Will India win the T20 World Cup?"*).
3. View a **live order book** (depth ladder) that updates in real time via WebSocket.
4. Place **BUY/SELL** orders on **YES/NO** contracts at a chosen price (₹1–₹99) and quantity.
5. Watch **their own open orders & positions** update live.
6. Manage a **wallet** (deposit / withdraw / transaction history) and view **portfolio** PnL.

Every price/qty/figure uses a monospace font with `tabular-nums` so the order book doesn't "shimmer" on updates.

---

## 2. Tech stack & hard rules

| Concern | Choice | Rule |
|---|---|---|
| Framework | **Next.js 16**, App Router | The repo already scaffolds this in `frontend/`. Use it. |
| React | **19** | Server Components by default; **client components** (`'use client'`) for anything touching sockets/state/forms. |
| Styling | **Tailwind CSS v4** | Config is in CSS via `@theme`, **not** a JS file. See §3.2 — the Stitch mockups use Tailwind v3 CDN + a `tailwind.config` JS blob; you MUST port those tokens to Tailwind v4 `@theme inline { … }` in `globals.css`. |
| Realtime | **`socket.io-client`** | The backend is Socket.IO (not raw WS). Same event names both sides. |
| Data fetching | `fetch` + React state | No data library required. A thin typed `apiFetch` wrapper + a `useSocket` hook is enough. |
| Auth token | JWT in `localStorage` | Sent as `Authorization: Bearer <token>` on REST; as `{ auth: { token } }` at socket connect. |
| Icons | **Material Symbols Outlined** (Google) | The design uses these. Load via `next/font/google` or the stylesheet. |
| Fonts | **Inter** (UI) + **JetBrains Mono** (all numbers/financial data) | Load via `next/font/google`, expose as CSS vars. |

**Hard rules:**
- **Do not change the backend.** It is fixed. Match its contracts exactly (field names, casing, types).
- Numbers from the API arrive as **strings or decimals** (Postgres `numeric`). Always coerce with `Number()` before math, and format currency with `Intl.NumberFormat('en-IN', { style:'currency', currency:'INR', minimumFractionDigits:2 })` (₹, Indian grouping).
- All financial figures render in JetBrains Mono with `tabular-nums`.
- Keep the **dark glassmorphism** look — translucency + `backdrop-blur`, no heavy shadows (see §3.4).

---

## 3. Design system (port this faithfully)

### 3.1 Brand
- **Name:** "Velocity Exchange" (the login + `DESIGN.md` say *Velocity*; the dashboard nav mockup says *TradeX* — **use "Velocity" / "Velocity Exchange" everywhere**, it's the canonical brand). Logo glyph: Material Symbol `speed`.
- **Tagline:** "The Next Generation of Prediction Markets."
- **Personality:** professional, high-performance, analytically focused, "Technical-Premium" trading-terminal feel.

### 3.2 Tailwind v4 token setup
In `frontend/app/globals.css`, replace the default scaffold with:

```css
@import "tailwindcss";

@theme {
  /* ---- Surface ramp (Midnight Zinc dark base) ---- */
  --color-background: #131315;
  --color-surface: #131315;
  --color-surface-dim: #131315;
  --color-surface-bright: #39393b;
  --color-surface-lowest: #0e0e10;
  --color-surface-low: #1c1b1d;
  --color-surface-container: #201f22;
  --color-surface-high: #2a2a2c;
  --color-surface-highest: #353437;
  --color-surface-variant: #353437;

  /* ---- Text ---- */
  --color-on-surface: #e5e1e4;
  --color-on-surface-variant: #bbcabf;
  --color-on-background: #e5e1e4;

  /* ---- Primary (Emerald — YES/BUY/positive) ---- */
  --color-primary: #4edea3;
  --color-primary-container: #10b981;
  --color-on-primary: #003824;
  --color-primary-fixed: #6ffbbe;

  /* ---- Secondary (Rose — NO/SELL/negative) ---- */
  --color-secondary: #ffb2b7;
  --color-secondary-container: #b50036;

  /* ---- Lines / misc ---- */
  --color-outline: #86948a;
  --color-outline-variant: #3c4a42;
  --color-error: #ffb4ab;

  /* raw action colors used directly in mockups */
  --color-emerald: #10b981;   /* YES/BUY */
  --color-rose:    #f43f5e;   /* NO/SELL */

  /* radii */
  --radius-sm: 0.125rem;  /* buttons/inputs 4px */
  --radius-lg: 0.25rem;
  --radius-xl: 0.5rem;    /* cards 8px */
  --radius-full: 9999px;  /* status chips */

  /* fonts */
  --font-sans: "Inter", ui-sans-serif, system-ui;
  --font-mono: "JetBrains Mono", ui-monospace, monospace;
}

body {
  background: var(--color-background);
  color: var(--color-on-surface);
  font-family: var(--font-sans);
  -webkit-font-smoothing: antialiased;
}
```

> The mockups define font-size *roles* (`body-md` 14/1.5, `headline-md` 20/1.4/600, `display-lg` 32/1.2/700/-0.02em, `data-lg` 18/1/600 mono, `data-md` 14/1/500 mono, `label-xs` 11/1/600/+0.05em uppercase). Recreate these as plain Tailwind utility combos or small `@utility`/component classes — e.g. a `.label-xs { font-size:11px; line-height:1; font-weight:600; letter-spacing:0.05em; text-transform:uppercase; font-family:var(--font-sans); }` helper, and a `.mono { font-family:var(--font-mono); font-variant-numeric: tabular-nums; }` for all numbers.

Load the fonts in `layout.tsx`:
```ts
import { Inter, JetBrains_Mono } from "next/font/google";
const inter = Inter({ subsets:["latin"], variable:"--font-sans", display:"swap" });
// override the var name Next generates:
```
(Simplest: set `variable: "--font-sans"` on Inter and `variable:"--font-mono"` on JetBrains_Mono so the `@theme` vars resolve.) Add the Material Symbols stylesheet `<link>` in the layout `<head>` (or via `next/font/google` if supported) so `material-symbols-outlined` glyphs render.

### 3.3 Layout & spacing
- **4px base unit.** Dense, high-information layout. Minimal vertical gaps (8px) in lists/tables.
- **Desktop:** fixed left sidebar **280px** (wallet card + market category nav), fixed top nav **56px** (`h-14`), fluid center, fixed right panel **360px** (order form) on the trading page.
- **Mobile:** 4-col grid, 16px margins; sidebar collapses into the top nav / a drawer.
- Container max-width ~`max-w-7xl` with `px-4` (16px) gutters.

### 3.4 Elevation (glassmorphism — important)
Depth = **translucent tonal layers + backdrop blur**, NOT big shadows.
- **Level 1 (cards/panels):** `background: rgba(28,27,29,0.5)` (surface-low @ 50%) + `backdrop-filter: blur(12px)` + `1px solid rgba(60,74,66,0.3)` (outline-variant). Use a `.glass-panel` utility class.
- **Level 2 (modals/popovers):** `rgba(39,39,42,0.8)` + 24px blur, subtle `0 24px 48px -12px rgba(0,0,0,0.5)`.
- Hover/interaction feedback = **border-color shift** (outline-variant → primary / surface-high), not shadow growth.

### 3.5 Component rules (from DESIGN.md — match these)
- **YES/BUY button:** bg Emerald (`#10b981`), text Zinc-950 (`#0e0e10`), **bold**.
- **NO/SELL button:** bg Rose (`#f43f5e`), text white.
- **Segmented YES/NO toggle:** split 50/50; active side fills with Emerald or Rose, inactive = surface-lowest. The submit button + label recolor to match the selected side (`PLACE YES ORDER` / `PLACE NO ORDER`).
- **Order book rows:** tight (24–28px). Behind each row, a horizontal **depth bar**: Emerald at 10% opacity for bids, Rose at 10% for asks, width = that level's cumulative depth %. Text sits on top (`z-10`).
- **Financial inputs:** fixed `₹` prefix (zinc-400), number in JetBrains Mono, `+`/`−` stepper buttons on the right for price/qty nudging.
- **Contract/position cards:** payout "₹100" anchored bottom-right in `label-xs` zinc-400. **Flash** the row briefly on price change: Emerald-500/20 up, Rose-500/20 down.
- **Chips/badges:** full pill shape for status only (e.g. "YES"/"NO" tags, "Pending", "Connected").

---

## 4. REST API contract (backend is LIVE)

**Base URL:** `http://localhost:3001/api/v1`
**Swagger (reference only):** `http://localhost:3001/api/v1/docs`
**Auth:** all protected routes require header `Authorization: Bearer <jwt>`.
**Global pipe behavior:** extra/unknown fields are **rejected** (`forbidNonWhitelisted`) — send exactly the fields listed. Bodies are validated; bad input → `400`.

### 4.1 Auth
| Method | Path | Auth | Body | Returns |
|---|---|---|---|---|
| POST | `/auth/register` | – | `{ email, password, username }` | `{ token, user }` |
| POST | `/auth/login` | – | `{ email, password }` | `{ token, user }` |
| GET | `/auth/profile` | ✅ | – | `user` |

**Register validation (mirror client-side):**
- `email`: valid email (server lowercases + trims).
- `password`: 8–20 chars, **must contain** ≥1 uppercase, ≥1 lowercase, ≥1 digit, ≥1 of `@$!%*?&`. Show live check-marks in the register form (length / upper+lower / number+special) like the mockup.
- `username`: 3–20 chars.

**`user` shape:**
```ts
type User = { id: string; email: string; name: string; status: "active"|"suspended"|"banned"; createdAt: string; updatedAt: string };
```
(`name` holds the username/handle chosen at registration. `password` is never returned.)

On success: store `token` + `user` and redirect to `/trade` (dashboard).

### 4.2 Wallet
All require auth. Returns the **updated Wallet** for mutations.
```ts
type Wallet = { id: string; userId: string; balance: number; lockedBalance: number; createdAt: string; updatedAt: string };
type Transaction = { id: string; userId: string; type: string; amount: number; balanceBefore: number; balanceAfter: number; referenceId: string|null; metadata: any; createdAt: string };
```
| Method | Path | Body | Returns | Notes |
|---|---|---|---|---|
| GET | `/wallet` | – | `Wallet` | available = `balance`, locked = `lockedBalance` |
| POST | `/wallet/deposit` | `{ amount }` | `Wallet` | amount 1–1,000,000; **rate-limited 10/60s** |
| POST | `/wallet/withdraw` | `{ amount }` | `Wallet` | 1–1,000,000; rejects if `balance < amount`; rate-limited |
| GET | `/wallet/transactions` | – | `Transaction[]` | newest first, ~50 |

> The dashboard top nav shows **Available** (`balance`) and **Locked** (`lockedBalance`). The sidebar has a **"Deposit Funds"** button → opens a small modal calling `/wallet/deposit`.

**Transaction `type` values** (for icons/labels in Wallet History): `deposit`, `withdrawal`, `order_lock`, `order_unlock`, `trade_settlement`, `market_settlement`, `fee`. Positive `amount` = credit (green ↓), negative `amount` = debit (red ↑).

### 4.3 Markets
| Method | Path | Auth | Query/Body | Returns |
|---|---|---|---|---|
| GET | `/markets` | – | `?status=active` (optional) | `Market[]` |
| GET | `/markets/:id` | – | – | `Market` |
| POST | `/markets` | ✅ | `CreateMarketDto` | `Market` (admin; you can omit a UI for this) |
| PATCH | `/markets/:id/activate` | ✅ | – | `Market` |
| PATCH | `/markets/:id/resolve` | ✅ | `{ winningOutcome: "YES"|"NO" }` | `Market` (admin) |
| DELETE | `/markets/:id` | ✅ | – | – (draft only) |

```ts
type Market = {
  id: string; title: string; description: string; category: string;
  status: "draft"|"active"|"suspended"|"resolved";
  expirationDate: string; resolutionDate: string|null; isResolved: boolean|null;
  lastTradePrice: number|null; totalVolume: number; totalLiquidity: number;
  metadata: any; createdAt: string; updatedAt: string;
};
```
- **List page / sidebar:** fetch `/markets?status=active`. Group/filter by `category` (Cricket, Football, Basketball, Tennis, Politics, Crypto…). Show `title`, `category`, `lastTradePrice` (as the live %), `expirationDate` countdown.
- **Selecting a market** loads its order book + recent trades and joins its socket room (§5).

### 4.4 Orders (the core action)
| Method | Path | Auth | Body/Query | Returns |
|---|---|---|---|---|
| POST | `/orders` | ✅ | `PlaceOrderDto` | `{ order, trades }` |
| GET | `/orders/my-orders` | ✅ | `?marketId=` | `Order[]` (with `market` relation) |
| GET | `/orders/orderbook/:marketId` | – | – | order book snapshot (§6.2) |
| GET | `/orders/:id` | ✅ | – | `Order` |
| DELETE | `/orders/:id` | ✅ | – | `Order` (cancelled) |

**`PlaceOrderDto`** (send EXACTLY these fields):
```ts
{ marketId: string; side: "BUY"|"SELL"; contractType: "YES"|"NO"; price: number; quantity: number }
```
- `price`: integer/decimal **1–99**.
- `quantity`: integer **1–10000**.
- The order form's **Total Cost** preview:
  - `BUY`  → `price × quantity`
  - `SELL` → `(100 − price) × quantity`  *(selling a YES = selling the right to ₹100)*
- **Potential Payout** preview: `100 × quantity` (fixed ₹100 per contract).
- Submit via REST `POST /orders` **or** socket `place-order` (§5). Prefer REST for the submit button; the socket path is optional. Either way, optimistically reflect the result, then trust the `orderBook-update` / `order-update` events to reconcile.

```ts
type Order = {
  id: string; userId: string; marketId: string; market?: Market;
  side: "BUY"|"SELL"; contractType: "YES"|"NO";
  price: number; quantity: number; filledQuantity: number;
  status: "pending"|"partial"|"filled"|"cancelled"|"expired";
  createdAt: string; updatedAt: string;
};
```
**"My Open Orders"** panel: `GET /orders/my-orders?marketId=<id>`, show status `pending`/`partial`; **Cancel** button → `DELETE /orders/:id`. Filled/cancelled are hidden (or moved to a tab).

### 4.5 Positions
```ts
type Position = {
  id: string; userId: string; marketId: string; market?: Market;
  contractType: "YES"|"NO"; quantity: number; averageEntryPrice: number;
  totalCost: number; realizedPnl: number; createdAt: string; updatedAt: string;
};
```
| Method | Path | Auth | Returns |
|---|---|---|---|
| GET | `/positions` | ✅ | `Position[]` (with `market`) |
| GET | `/positions/market/:marketId` | ✅ | `Position[]` for that market |

- **"My Positions" panel** (dashboard right column): `GET /positions/market/:marketId`. Show YES/NO tag, qty, avg entry, total cost, and unrealized PnL vs the market's `lastTradePrice` (or best bid/ask).
  - Unrealized PnL (long): `(currentPrice − averageEntryPrice) × quantity`. Note positions can be **negative (shorts)** — `quantity` may be `< 0`; color/treat accordingly.
- **Portfolio page** active-positions table: `GET /positions`; columns Market / Type(YES|NO) / Qty / Entry(`averageEntryPrice`) / Market(current) / PnL.

### 4.6 Trades
```ts
type Trade = { id:string; marketId:string; buyOrderId:string; sellOrderId:string; buyerId:string; sellerId:string; contractType:"YES"|"NO"; price:number; quantity:number; createdAt:string };
```
| Method | Path | Auth | Returns |
|---|---|---|---|
| GET | `/trades/market/:marketId?limit=` | – | `Trade[]` (recent prints for the market) |
| GET | `/trades/my-trades?limit=` | ✅ | `Trade[]` (current user's fills) |

Use `GET /trades/market/:id` for a "Recent Trades / Time & Sales" strip if you add one (the mockup omits it — optional).

### 4.7 Settlements (reference; mostly read-only UI)
| Method | Path | Auth | Returns |
|---|---|---|---|
| GET | `/settlements` | ✅ | all settlements |
| GET | `/settlements/market/:marketId` | ✅ | one settlement |

---

## 5. WebSocket contract (Socket.IO) — the real-time heart

**URL:** `ws://localhost:3001` (same host as REST). Use `socket.io-client` (`io(url, opts)`).

**Auth at connect (once):**
```ts
const socket = io("http://localhost:3001", { auth: { token: jwt }, transports:["websocket"] });
```
The backend reads `handshake.auth.token` (falls back to `Authorization` header). **Invalid/missing token → the server disconnects you immediately.** Reconnect with auto-reconnect enabled; re-`join-Market` after each reconnect.

**Rooms:** join `market-<id>` to receive that market's broadcasts. On connect the server also auto-places the socket in a per-user room `user-<userId>` so personal `order-update` events reach all your tabs.

### 5.1 Client → Server (`emit`)
| Event | Payload | Effect |
|---|---|---|
| `join-Market` | `{ marketId }` | Join the market's room. **Server immediately replies with `orderBook-update`** (initial snapshot) — use this to seed the book. |
| `leave-Market` | `{ marketId }` | Leave the room (call when switching markets / unmounting). |
| `place-order` | `PlaceOrderDto` | (optional) place order over socket → `order-placed` / `order-error` |

> ⚠️ **Exact event-name casing matters:** it's `join-Market` / `leave-Market` (capital M), `place-order`, `orderBook-update` (camelCase, capital B).

### 5.2 Server → Client (`on`)
| Event | Payload | Use it to |
|---|---|---|
| `orderBook-update` | `{ marketId, orderBook }` | **Re-render the entire order book** for that market (see §6.2 for `orderBook` shape). This is the authoritative live feed — replace, don't merge. |
| `trade` | `{ marketId, trade }` | Append to "recent trades" / flash the last price. `trade` = the `Trade` shape from §4.6. |
| `order-update` | `{ type, order }` | Update **your** order's state. `type ∈ "new"|"partial"|"filled"|"cancelled"`. Refetch `my-orders` or patch the cached order. |
| `order-placed` | `{ order, trades }` | (only if you `place-order` over socket) confirmation of your placed order. |
| `order-error` | `{ message }` | (socket order path) show a toast/error. |

**Lifecycle wiring (critical):**
1. On market selection: `socket.emit('join-Market', { marketId })` → listen for `orderBook-update` to seed the ladder.
2. Subscribe `orderBook-update`, `trade`, `order-update` while mounted.
3. On unmount / market switch: `socket.emit('leave-Market', { oldMarketId })` and tear down listeners (avoid stale-room leaks & duplicate handlers).
4. After placing/cancelling an order, **don't** poll — the events above drive the UI.

---

## 6. Data shapes & derived fields the UI needs

### 6.1 Coercion reminders
- API returns `price`/`balance`/`amount` as JSON numbers (TypeORM `decimal`). They may arrive as strings in some payloads — wrap every read in `Number(x)` defensively.
- **Currency format (₹, Indian):** `new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:2}).format(n)` → `₹54,500.00`.
- Prices in the book are integers ₹1–99; display as-is (the mockup shows `60`, `57`, not decimals).

### 6.2 Order book shape (from `orderBook-update` / `GET /orders/orderbook/:id`)
```ts
type OrderBookLevel = { price: number; quantity: number; orderCount: number; createdAt: string };
type SideBook = { bids: OrderBookLevel[]; asks: OrderBookLevel[] };
// full snapshot for a market = BOTH contracts:
type MarketOrderBook = { YES: SideBook; NO: SideBook };
```
- The dashboard order book shows **one contract at a time** (YES or NO toggle). `bids` are sorted **price-desc** (best/highest first); `asks` are **price-asc** (best/lowest first).
- **Render:** asks on top (descending so best ask is adjacent to spread), spread row in the middle (best ask − best bid), bids below. Each row: Price | Size (`quantity`) | Cumulative/Total (running sum of `quantity` from best outward).
- **Depth bar width:** per row = `row.quantity / maxQuantityInBook × 100%` (or cumulative share). Emerald tint for bids, Rose for asks, 10% opacity, absolutely positioned behind the row text.
- The market header "YES 58% / NO 42%" bar = derive from best bid/ask or `lastTradePrice` (e.g. `lastTradePrice` ≈ YES probability %).

### 6.3 PnL
- **Unrealized** (position, long): `(current − avgEntry) × qty`.
- **Day PnL / All-time PnL** (portfolio hero): the backend doesn't return these aggregates. Compute client-side:
  - **All-time realized** = sum of `realizedPnl` across positions (plus wallet history filtering if you want finer detail).
  - **Day PnL** = filter today's `trade_settlement`/`fee` transactions from `/wallet/transactions`, sum signed `amount`. *(ponytail: approximate — acceptable for v1; upgrade path: a dedicated `/portfolio/summary` endpoint.)*
- **Total Net Worth** (portfolio hero) = `wallet.balance + wallet.lockedBalance + Σ(unrealized PnL of open positions)`.

---

## 7. The three screens — build these exactly

Use the mockups as the visual source of truth (`frontend_desktop/*/code.html` + `screen.png`). Layouts below are the contracts.

### 7.1 Auth page — `/` (or `/login`)
Source: `login_velocity_exchange/`. **Centered glass card, max-width 420px**, on the shader background.
- **Header:** `speed` glyph + "Velocity" (display-lg, primary green) + tagline + a pill "Fixed Payout: **₹100** per contract".
- **Tab toggle:** Login | Register (underline active in primary).
- **Login form:** Email (mail icon), Password (lock icon + show/hide `visibility_off`/`visibility`), "Enter Terminal" primary button, divider "OR", "Continue with Google" ghost button (can be a no-op / disabled with tooltip for now).
- **Register form:** Trader Handle (person), Email (mail), Master Password (vpn_key) + **live validation checklist** (8–20 chars ✓ / 1 upper & 1 lower ✓ / 1 number & 1 special ✓ — turn green when satisfied).
- **Footer:** terms/risk links.
- **Behavior:** on submit → `POST /auth/login` or `/auth/register` → on 200 store `{token,user}`, route to `/trade`; on 401/409 show inline error. Disable button + show spinner while pending.
- **Background:** the `shader/` WebGL canvas (animated simplex-noise emerald-on-zinc, mouse-reactive). Port it as a full-bleed `<canvas>` behind the card (keep the GLSL as-is). A static gradient fallback is acceptable if WebGL is unavailable.

### 7.2 Trading dashboard — `/trade` (the main app)
Source: `trade_velocity_exchange/`. Full-height, `overflow-hidden`, flex column.

**Top nav (`h-14`, glass, sticky):**
- Left: "Velocity" logo + nav links **Markets** (active) / **Portfolio** / **Activity**.
- Right: live **socket status** pill (green dot `animate-pulse` + "Connected" / grey "Reconnecting…"), **Available ₹** (`wallet.balance`) + **Locked ₹** (`wallet.lockedBalance`), icons `notifications` + `account_balance_wallet`, avatar.
- Markets link → market list; Portfolio → `/portfolio`.

**Left sidebar (`w-[280px]`, glass):**
- **Wallet card:** avatar + "Active Wallet / Main Account" + **Deposit Funds** button (primary-container) → deposit modal (`POST /wallet/deposit`).
- **Markets nav:** category list with Material Symbol icons (`sports_cricket`, `sports_soccer`, `sports_basketball`, `sports_tennis`, `public` for Politics, etc.), active item highlighted (primary-container bg, translated right). Selecting a category filters the market list; selecting a market loads it in the center.
- Footer: Settings, Support.

**Center column (fluid):**
- **Market header card (glass):** category chip + countdown (`expirationDate` live `HH:MM:SS`), the market `title` (headline-md), a star/favorite button. A slim **YES%/NO% bar** derived from price.
- **Order book (glass, min-h 400px):** header "ORDER BOOK" + zoom icons; column headers Price(₹)/Size/Total; the depth ladder (asks / spread / bids) per §6.2. A **YES/NO toggle** switches which contract's book is shown.

**Right column (`w-[360px]`, fixed):**
- **Order form (glass):** segmented **YES(BUY)/NO(SELL)** toggle (recolors the whole form + submit button to emerald/rose); **Price** input (₹ prefix + +/− steppers); **Quantity** input (+/− steppers); a **% slider** (0/25/50/75/Max → sets qty from available balance); **Order Summary** (Total Cost, Potential Payout ₹1000-style, Fee); big **PLACE YES/NO ORDER** button → `POST /orders`.
- **My Positions** (glass, accordion): `GET /positions/market/:id`. Each: YES/NO tag, qty, avg, cost, PnL, **CLOSE POSITION** button (places an opposing order).
- **My Orders / Open Orders** (glass, accordion): `GET /orders/my-orders?marketId=`. Each: BUY/SELL tag, `qty @ price`, "Filled: x/y", **cancel (×)** → `DELETE /orders/:id`.

### 7.3 Portfolio page — `/portfolio`
Source: `portfolio_velocity_exchange/`. Same top nav (Portfolio active). Container `max-w-7xl`, 12-col grid.
- **Hero "Portfolio Overview" (glass, full width):** **Total Net Worth** (display-lg, primary), **Day PnL**, **All-time PnL** (with `trending_up`/`trending_down` icon, green/red). Per §6.3.
- **Active Positions (col-span-8, glass):** table — Market / Type(YES|NO chip) / Qty / Entry / Market(current) / PnL (green/red). Rows from `GET /positions`.
- **Order History (col-span-8, glass):** tabs Open / Filled / Cancelled; list items with `schedule` icon, "Limit BUY (YES) - <market>", "qty @ price", status ("Pending" amber + Cancel), from `GET /orders/my-orders`.
- **Wallet History (col-span-4, glass):** transaction list from `GET /wallet/transactions`. Icon by type (deposit=`arrow_downward` green, withdrawal=`arrow_upward` red, settlement=`done_all`, trade=`swap_horiz`), signed amount green/red, reference id, timestamp. **Download Statement** button (can generate a client-side CSV of transactions).

---

## 8. Suggested file structure (App Router)

```
frontend/
  app/
    layout.tsx              # fonts, providers (Auth, Socket)
    globals.css             # @theme tokens (§3.2) + .glass-panel, .label-xs, .mono
    page.tsx                # / -> redirect to /trade or /login
    login/page.tsx          # auth (§7.1)
    trade/page.tsx          # dashboard (§7.2)
    portfolio/page.tsx      # portfolio (§7.3)
  components/
    Shell.tsx               # top nav + sidebar layout wrapper
    TopNav.tsx, Sidebar.tsx
    OrderBook.tsx, OrderForm.tsx, PositionsPanel.tsx, OrdersPanel.tsx
    PortfolioOverview.tsx, PositionsTable.tsx, WalletHistory.tsx
    ShaderBackground.tsx    # port of shader/code.html
    DepositModal.tsx
  lib/
    api.ts                  # apiFetch(base, token) wrapper + typed endpoint fns
    socket.ts               # singleton socket.io-client + useSocket hook
    format.ts               # inr(), pct(), countdown(), Number() coercion
    types.ts                # User, Wallet, Market, Order, Position, Trade, OrderBook…
  context/
    AuthContext.tsx         # token + user in state/localStorage; login/register/logout
```

Keep state where it's read: market/orderbook/trade feed in the dashboard; wallet in a context (used by nav + sidebar + portfolio).

---

## 9. Wiring checklist (verify each before declaring done)

- [ ] Auth: register + login persist JWT, redirect, protected routes guard on missing token.
- [ ] Dashboard loads `/markets?status=active`, selecting one joins its socket room and seeds the book from the first `orderBook-update`.
- [ ] Order book updates **live** on every `orderBook-update`; depth bars render correctly; YES/NO toggle swaps contract.
- [ ] Order form computes Total Cost (BUY vs SELL formula) + Payout live; submit hits `POST /orders`; success/error toasts.
- [ ] `order-update` events refresh My Orders; cancel works (`DELETE`); My Positions reflect trades.
- [ ] Wallet (Available/Locked) shows after login; Deposit modal works; figures in ₹ INR mono tabular-nums.
- [ ] Portfolio: hero aggregates (Net worth/Day PnL/All-time), positions table, wallet history all populate.
- [ ] Socket reconnect re-joins the active market room; status pill reflects connect state.
- [ ] No console errors; TypeScript `strict` passes; `npm run build` succeeds.
- [ ] Looks pixel-faithful to the Stitch mockups (glass panels, emerald/rose theming, mono numbers, depth ladder).

---

## 10. Notes & gotchas
- **Tailwind v4 ≠ v3.** The mockups inject a JS `tailwind.config` — do **not** reproduce that. Use `@theme` CSS tokens (§3.2). Custom utility classes (`.glass-panel`, `.label-xs`) live in `globals.css`.
- **Next 16 / React 19:** `'use client'` on every component using hooks/sockets/events; keep data components server-side where you can. Use `<link>`/`next/font` for Material Symbols.
- **Don't poll.** The socket feed is authoritative. REST is only for initial loads and mutations.
- **Numbers can be strings** from Postgres decimals — coerce with `Number()`.
- **Event-name casing is exact** (`join-Market`, `orderBook-update`).
- **Authorized origin:** backend CORS allows `http://localhost:3000` (the Next dev port). Run the frontend there. If you change it, mirror in backend `.env` `FRONTEND_URL`.
- **Admin endpoints** (`create/activate/resolve market`) don't need a UI for v1 — skip or stub behind a flag.

**Deliverable:** a working `frontend/` that runs with `npm run dev` against the running backend, implementing all three screens live and wired end-to-end, visually faithful to the Stitch design.
