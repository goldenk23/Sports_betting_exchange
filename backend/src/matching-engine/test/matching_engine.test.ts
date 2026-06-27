import { MatchingEngine } from '../matching_engine';
import { Order, OrderStatus, ContractType, OrderSide } from '../types';

/**
 * Unit tests for the MatchingEngine: matching algorithm, maker-price rule,
 * partial fills, price-time priority across the book, cancellation, isolation
 * between markets/contract types, and persistence/restore hooks.
 */

let seq = 0;
function makeOrder(overrides: Partial<Order> = {}): Order {
  seq += 1;
  return {
    id: overrides.id ?? `order-${seq}`,
    userId: overrides.userId ?? `user-${seq}`,
    marketId: overrides.marketId ?? 'market-1',
    side: overrides.side ?? OrderSide.BUY,
    contractType: overrides.contractType ?? ContractType.YES,
    price: overrides.price ?? 60,
    quantity: overrides.quantity ?? 10,
    filledQuantity: overrides.filledQuantity ?? 0,
    status: overrides.status ?? OrderStatus.PENDING,
    createdAt: overrides.createdAt ?? new Date(),
  };
}

describe('MatchingEngine', () => {
  let engine: MatchingEngine;

  beforeEach(() => {
    engine = new MatchingEngine();
  });

  describe('resting orders (no match)', () => {
    it('rests a non-crossing buy order on the book and returns it', async () => {
      const result = await engine.processOrder(makeOrder({ id: 'b1', side: OrderSide.BUY, price: 60 }));
      expect(result.trades).toHaveLength(0);
      expect(result.remainingOrder?.id).toBe('b1');
      expect(result.remainingOrder?.status).toBe(OrderStatus.PENDING);

      const book = engine.getOrderBook('market-1', ContractType.YES);
      expect(book.bids).toHaveLength(1);
      expect(book.bids[0].quantity).toBe(10);
    });

    it('does not match when buy price is below best ask', async () => {
      await engine.processOrder(makeOrder({ id: 'a1', side: OrderSide.SELL, price: 65 }));
      const result = await engine.processOrder(makeOrder({ id: 'b1', side: OrderSide.BUY, price: 60 }));
      expect(result.trades).toHaveLength(0);
    });
  });

  describe('full match', () => {
    it('matches an incoming buy against a resting sell at the maker price', async () => {
      // Maker sell rests at 55; taker buy at 60 crosses. Trade should print at maker 55.
      await engine.processOrder(makeOrder({ id: 'sell-1', userId: 'seller', side: OrderSide.SELL, price: 55, quantity: 5 }));
      const result = await engine.processOrder(makeOrder({ id: 'buy-1', userId: 'buyer', side: OrderSide.BUY, price: 60, quantity: 5 }));

      expect(result.trades).toHaveLength(1);
      const trade = result.trades[0];
      expect(trade.price).toBe(55);
      expect(trade.quantity).toBe(5);
      expect(trade.buyOrderId).toBe('buy-1');
      expect(trade.sellOrderId).toBe('sell-1');
      expect(trade.buyerId).toBe('buyer');
      expect(trade.sellerId).toBe('seller');
      // Fully filled taker is not returned to the book.
      expect(result.remainingOrder).toBeNull();
      expect(engine.getOrderBook('market-1', ContractType.YES).asks).toHaveLength(0);
    });

    it('matches an incoming sell against a resting buy at the maker price', async () => {
      await engine.processOrder(makeOrder({ id: 'buy-1', userId: 'buyer', side: OrderSide.BUY, price: 60, quantity: 8 }));
      const result = await engine.processOrder(makeOrder({ id: 'sell-1', userId: 'seller', side: OrderSide.SELL, price: 55, quantity: 8 }));

      expect(result.trades).toHaveLength(1);
      expect(result.trades[0].price).toBe(60); // maker buy price
      expect(result.trades[0].buyOrderId).toBe('buy-1');
      expect(result.trades[0].sellOrderId).toBe('sell-1');
      expect(result.remainingOrder).toBeNull();
    });
  });

  describe('partial fills', () => {
    it('partially fills the taker and rests the remainder', async () => {
      await engine.processOrder(makeOrder({ id: 'sell-1', side: OrderSide.SELL, price: 55, quantity: 4 }));
      const result = await engine.processOrder(makeOrder({ id: 'buy-1', side: OrderSide.BUY, price: 60, quantity: 10 }));

      expect(result.trades).toHaveLength(1);
      expect(result.trades[0].quantity).toBe(4);
      expect(result.remainingOrder?.status).toBe(OrderStatus.PARTIAL);
      expect(result.remainingOrder?.filledQuantity).toBe(4);

      const book = engine.getOrderBook('market-1', ContractType.YES);
      expect(book.bids).toHaveLength(1);
      expect(book.bids[0].quantity).toBe(6); // 10 - 4 remaining
      expect(book.asks).toHaveLength(0);
    });

    it('partially fills the resting maker, leaving its remainder on the book', async () => {
      await engine.processOrder(makeOrder({ id: 'sell-1', side: OrderSide.SELL, price: 55, quantity: 10 }));
      const result = await engine.processOrder(makeOrder({ id: 'buy-1', side: OrderSide.BUY, price: 60, quantity: 4 }));

      expect(result.trades).toHaveLength(1);
      expect(result.trades[0].quantity).toBe(4);
      expect(result.remainingOrder).toBeNull(); // taker fully filled

      const book = engine.getOrderBook('market-1', ContractType.YES);
      expect(book.asks).toHaveLength(1);
      expect(book.asks[0].quantity).toBe(6); // maker remainder
    });

    it('sweeps multiple resting orders to fill one large taker', async () => {
      await engine.processOrder(makeOrder({ id: 'a1', side: OrderSide.SELL, price: 55, quantity: 3 }));
      await engine.processOrder(makeOrder({ id: 'a2', side: OrderSide.SELL, price: 58, quantity: 4 }));
      await engine.processOrder(makeOrder({ id: 'a3', side: OrderSide.SELL, price: 70, quantity: 5 })); // above buy price

      const result = await engine.processOrder(makeOrder({ id: 'buy-1', side: OrderSide.BUY, price: 60, quantity: 10 }));

      // Matches a1 (3) and a2 (4) = 7 filled; a3 at 70 is out of range.
      expect(result.trades).toHaveLength(2);
      expect(result.trades.map((t) => t.price)).toEqual([55, 58]);
      expect(result.trades.reduce((s, t) => s + t.quantity, 0)).toBe(7);
      expect(result.remainingOrder?.filledQuantity).toBe(7);
      expect(result.remainingOrder?.status).toBe(OrderStatus.PARTIAL);

      const book = engine.getOrderBook('market-1', ContractType.YES);
      expect(book.asks).toHaveLength(1); // only a3 left
      expect(book.bids[0].quantity).toBe(3); // 10 - 7 rests
    });
  });

  describe('price-time priority', () => {
    it('matches the best-priced ask first', async () => {
      await engine.processOrder(makeOrder({ id: 'expensive', side: OrderSide.SELL, price: 58, quantity: 5 }));
      await engine.processOrder(makeOrder({ id: 'cheap', side: OrderSide.SELL, price: 52, quantity: 5 }));

      const result = await engine.processOrder(makeOrder({ id: 'buy-1', side: OrderSide.BUY, price: 60, quantity: 5 }));
      expect(result.trades[0].sellOrderId).toBe('cheap');
      expect(result.trades[0].price).toBe(52);
    });

    it('matches earliest order first among equal prices', async () => {
      const early = new Date('2024-01-01T00:00:00Z');
      const late = new Date('2024-01-01T00:00:05Z');
      await engine.processOrder(makeOrder({ id: 'late', side: OrderSide.SELL, price: 55, quantity: 5, createdAt: late }));
      await engine.processOrder(makeOrder({ id: 'early', side: OrderSide.SELL, price: 55, quantity: 5, createdAt: early }));

      const result = await engine.processOrder(makeOrder({ id: 'buy-1', side: OrderSide.BUY, price: 60, quantity: 5 }));
      expect(result.trades[0].sellOrderId).toBe('early');
    });
  });

  describe('isolation', () => {
    it('does not match across different contract types in the same market', async () => {
      await engine.processOrder(makeOrder({ id: 'yes-sell', side: OrderSide.SELL, contractType: ContractType.YES, price: 55 }));
      const result = await engine.processOrder(
        makeOrder({ id: 'no-buy', side: OrderSide.BUY, contractType: ContractType.NO, price: 60 }),
      );
      expect(result.trades).toHaveLength(0);
    });

    it('does not match across different markets', async () => {
      await engine.processOrder(makeOrder({ id: 's', marketId: 'market-A', side: OrderSide.SELL, price: 55 }));
      const result = await engine.processOrder(makeOrder({ id: 'b', marketId: 'market-B', side: OrderSide.BUY, price: 60 }));
      expect(result.trades).toHaveLength(0);
    });
  });

  describe('cancelOrder', () => {
    it('removes a resting order and returns true', async () => {
      await engine.processOrder(makeOrder({ id: 'b1', side: OrderSide.BUY, price: 60 }));
      expect(engine.cancelOrder('market-1', 'b1')).toBe(true);
      expect(engine.getOrderBook('market-1', ContractType.YES).bids).toHaveLength(0);
    });

    it('returns false for an unknown market', () => {
      expect(engine.cancelOrder('ghost-market', 'x')).toBe(false);
    });

    it('returns false for an unknown order in a known market', async () => {
      await engine.processOrder(makeOrder({ id: 'b1', side: OrderSide.BUY }));
      expect(engine.cancelOrder('market-1', 'nope')).toBe(false);
    });
  });

  describe('getOrderBook shape', () => {
    it('returns empty YES/NO books for an unknown market', () => {
      expect(engine.getOrderBook('unknown')).toEqual({
        YES: { bids: [], asks: [] },
        NO: { bids: [], asks: [] },
      });
    });

    it('returns both sides when no contract type is given', async () => {
      await engine.processOrder(makeOrder({ side: OrderSide.BUY, contractType: ContractType.YES }));
      await engine.processOrder(makeOrder({ side: OrderSide.SELL, contractType: ContractType.NO, price: 70 }));
      const book = engine.getOrderBook('market-1');
      expect(book.YES.bids).toHaveLength(1);
      expect(book.NO.asks).toHaveLength(1);
    });
  });

  describe('market lifecycle', () => {
    it('clearOrderBook empties books but keeps the market tracked', async () => {
      await engine.processOrder(makeOrder({ side: OrderSide.BUY }));
      engine.clearOrderBook('market-1');
      expect(engine.getActiveMarkets()).toContain('market-1');
      expect(engine.getOrderBook('market-1', ContractType.YES).bids).toHaveLength(0);
    });

    it('cleanupMarket removes the market entirely', async () => {
      await engine.processOrder(makeOrder({ side: OrderSide.BUY }));
      engine.cleanupMarket('market-1');
      expect(engine.getActiveMarkets()).not.toContain('market-1');
    });
  });

  describe('concurrency (per-market lock)', () => {
    it('serializes concurrent orders so all matches are consistent', async () => {
      // Rest a large sell, then fire many small buys concurrently. Total filled must
      // never exceed available liquidity and trade quantities must sum correctly.
      await engine.processOrder(makeOrder({ id: 'big-sell', side: OrderSide.SELL, price: 50, quantity: 10 }));

      const buys = Array.from({ length: 10 }, (_, i) =>
        engine.processOrder(makeOrder({ id: `buy-${i}`, side: OrderSide.BUY, price: 60, quantity: 1 })),
      );
      const results = await Promise.all(buys);

      const totalFilled = results.reduce((sum, r) => sum + r.trades.reduce((s, t) => s + t.quantity, 0), 0);
      expect(totalFilled).toBe(10); // exactly the resting liquidity, no over-fill
      expect(engine.getOrderBook('market-1', ContractType.YES).asks).toHaveLength(0);
    });
  });

  describe('persistence + restore', () => {
    it('restoreOrderBook rebuilds books from persisted snapshot', async () => {
      const persisted = new Map<string, any>([
        [
          'market-9',
          {
            YES: {
              bids: [makeOrder({ id: 'r-bid', marketId: 'market-9', side: OrderSide.BUY, price: 40, quantity: 7 })],
              asks: [makeOrder({ id: 'r-ask', marketId: 'market-9', side: OrderSide.SELL, price: 80, quantity: 3 })],
            },
          },
        ],
      ]);

      await engine.restoreOrderBook(persisted);
      const book = engine.getOrderBook('market-9', ContractType.YES);
      expect(book.bids[0]).toEqual(expect.objectContaining({ price: 40, quantity: 7 }));
      expect(book.asks[0]).toEqual(expect.objectContaining({ price: 80, quantity: 3 }));
    });

    it('enablePersistence stores the callback without throwing', () => {
      const cb = jest.fn(async () => {});
      expect(() => engine.enablePersistence(cb)).not.toThrow();
    });
  });
});
