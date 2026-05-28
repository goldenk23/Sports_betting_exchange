export enum OrderSide {
  BUY = 'BUY',
  SELL = 'SELL',
}

export enum ContractType {
  YES = 'YES',
  NO = 'NO',
}


export enum OrderStatus {
  PENDING = 'pending',
  PARTIAL = 'partial',
  FILLED = 'filled',
  CANCELLED = 'cancelled',
  EXPIRED = 'expired', // Added for settlement process
}

/**
 * Order interface - represents a single order in the system
 */
export interface Order {
  id: string;
  userId: string;
  marketId: string;
  side: OrderSide;
  contractType: ContractType;
  price: number;
  quantity: number;
  filledQuantity: number;
  status: OrderStatus;
  createdAt: Date;
}

/**
 * Trade interface - represents an executed trade
 */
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
  timestamp: Date;
}


/**
 * Order book level - represents aggregated orders at a price level
 */
export interface OrderBookLevel {
  price: number;
  quantity: number;
  orderCount: number;
  createdAt: Date; // For time priority within the same price
}

/**
 * Order book snapshot - current state of bids and asks
 */
export interface OrderBookSnapshot {
  marketId: string;
  contractType: ContractType;
  bids: OrderBookLevel[];
  asks: OrderBookLevel[];
  lastUpdate: Date;
}


/**
 * Match result - returned after processing an order
 */
export interface MatchResult {
  trades: Trade[];
  remainingOrder: Order | null;
}
