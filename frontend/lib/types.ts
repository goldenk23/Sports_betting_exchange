// Backend contract types — mirror the NestJS API exactly (verified against backend src).

export type User = {
  id: string;
  email: string;
  name: string;
  status: "active" | "suspended" | "banned";
  role?: "admin" | "user";
  createdAt: string;
  updatedAt: string;
};

export type AuthResponse = { token: string; user: User };

export type Wallet = {
  id: string;
  userId: string;
  balance: number;
  lockedBalance: number;
  createdAt: string;
  updatedAt: string;
};

export type TransactionType =
  | "deposit"
  | "withdrawal"
  | "order_lock"
  | "order_unlock"
  | "trade_settlement"
  | "market_settlement"
  | "fee";

export type Transaction = {
  id: string;
  userId: string;
  type: TransactionType | string;
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  referenceId: string | null;
  metadata: unknown;
  createdAt: string;
};

export type MarketStatus = "draft" | "active" | "suspended" | "resolved";

export type Market = {
  id: string;
  title: string;
  description: string;
  category: string;
  status: MarketStatus;
  expirationDate: string;
  resolutionDate: string | null;
  isResolved: boolean | null;
  lastTradePrice: number | null;
  totalVolume: number;
  totalLiquidity: number;
  metadata: unknown;
  createdAt: string;
  updatedAt: string;
};

export type Side = "BUY" | "SELL";
export type ContractType = "YES" | "NO";

export type PlaceOrderDto = {
  marketId: string;
  side: Side;
  contractType: ContractType;
  price: number;
  quantity: number;
};

export type OrderStatus =
  | "pending"
  | "partial"
  | "filled"
  | "cancelled"
  | "expired";

export type Order = {
  id: string;
  userId: string;
  marketId: string;
  market?: Market;
  side: Side;
  contractType: ContractType;
  price: number;
  quantity: number;
  filledQuantity: number;
  status: OrderStatus;
  createdAt: string;
  updatedAt: string;
};

export type Position = {
  id: string;
  userId: string;
  marketId: string;
  market?: Market;
  contractType: ContractType;
  quantity: number;
  averageEntryPrice: number;
  totalCost: number;
  realizedPnl: number;
  createdAt: string;
  updatedAt: string;
};

export type Trade = {
  id: string;
  marketId: string;
  buyOrderId: string;
  sellOrderId: string;
  buyerId: string;
  sellerId: string;
  contractType: ContractType;
  price: number;
  quantity: number;
  createdAt: string;
};

export type OrderBookLevel = {
  price: number;
  quantity: number;
  orderCount: number;
  createdAt?: string;
};

export type SideBook = { bids: OrderBookLevel[]; asks: OrderBookLevel[] };

export type MarketOrderBook = { YES: SideBook; NO: SideBook };

export type PlaceOrderResult = { order: Order; trades: Trade[] };

export type Settlement = {
  id: string;
  marketId: string;
  market?: Market;
  resolution: boolean; // true = YES won, false = NO won
  totalPositions: number;
  totalPayout: number;
  metadata: unknown;
  createdAt: string;
};

// socket payloads
export type OrderBookUpdate = { marketId: string; orderBook: MarketOrderBook };
export type TradeEvent = { marketId: string; trade: Trade };
export type OrderUpdateEvent = {
  type: "new" | "partial" | "filled" | "cancelled";
  order: Order;
};
