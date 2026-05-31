/**
 * It centralizes business logic constants to ensure consistency across services. while database credentials and secrets are stored in environment variables, which are not
 * commited to git
  * This separation makes the code more maintainable and type-safe.
 */


// Trading and order validation constants
export const TRADING_CONSTANTS = {
  MIN_PRICE: 1,
  MAX_PRICE: 99,
  MIN_ORDER_SIZE: 1,
  MAX_ORDER_SIZE: 10000,
  DEFAULT_FEE_PERCENTAGE: 0.01, // 1%
  CONTRACT_PAYOUT: 100, // ₹100 per contract
};

// Redis cache key patterns (aligned with PubSubService implementation)
export const CACHE_KEYS = {
  MARKET_DATA: (marketId: string) => `market:${marketId}:data`,
  MARKET_TRADES: (marketId: string) => `market:${marketId}:trades`,
  ORDERBOOK: (marketId: string) => `market:${marketId}:orderbook`,
  WALLET: (userId: string) => `wallet:${userId}`,
  POSITIONS: (userId: string) => `positions:${userId}`,
};

// Cache TTL in seconds
export const CACHE_TTL = {
  MARKETS: 300, // 5 minutes
  ORDERBOOK: 60, // 1 minute
  WALLET: 120, // 2 minutes
  POSITIONS: 120, // 2 minutes
};

// Order status values (matches OrderStatus enum in types.ts)
export const ORDER_STATUS = {
  PENDING: 'pending',
  PARTIAL: 'partial',
  FILLED: 'filled',
  CANCELLED: 'cancelled',
  EXPIRED: 'expired',
} as const;

// Order side values (matches OrderSide enum in types.ts)
export const ORDER_SIDE = {
  BUY: 'BUY',
  SELL: 'SELL',
} as const;

// Contract type values (matches ContractType enum in types.ts)
export const CONTRACT_TYPE = {
  YES: 'YES',
  NO: 'NO',
} as const;

// Market status values
export const MARKET_STATUS = {
  DRAFT: 'draft',
  ACTIVE: 'active',
  SUSPENDED: 'suspended',
  RESOLVED: 'resolved',
} as const;

// User status values (matches User entity default)
export const USER_STATUS = {
  ACTIVE: 'active',
  SUSPENDED: 'suspended',
  BANNED: 'banned',
} as const;

// Transaction types for wallet operations
export const TRANSACTION_TYPES = {
  DEPOSIT: 'deposit',
  WITHDRAWAL: 'withdrawal',
  ORDER_LOCK: 'order_lock',
  ORDER_UNLOCK: 'order_unlock',
  TRADE_SETTLEMENT: 'trade_settlement',
  MARKET_SETTLEMENT: 'market_settlement',
  FEE: 'fee',
} as const;