import { OrderBook } from '../order-book';
import { Order, OrderStatus, OrderSide, ContractType } from '../types';

/**
 * Unit tests for OrderBook — pure data-structure logic (price-time priority,
 * add/remove/update, snapshot aggregation). No DB or async involved.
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

describe('OrderBook', () => {
  let book: OrderBook;

  beforeEach(() => {
    book = new OrderBook('market-1', 'YES');
  });

  describe('addOrder + best price', () => {
    it('routes BUY orders to bids and SELL orders to asks', () => {
      book.addOrder(makeOrder({ id: 'b1', side: OrderSide.BUY, price: 60 }));
      book.addOrder(makeOrder({ id: 'a1', side: OrderSide.SELL, price: 65 }));

      expect(book.getBestBid()?.id).toBe('b1');
      expect(book.getBestAsk()?.id).toBe('a1');
      expect(book.getOrderCount()).toBe(2);
    });

    it('orders bids by highest price first', () => {
      book.addOrder(makeOrder({ id: 'low', side: OrderSide.BUY, price: 50 }));
      book.addOrder(makeOrder({ id: 'high', side: OrderSide.BUY, price: 70 }));
      book.addOrder(makeOrder({ id: 'mid', side: OrderSide.BUY, price: 60 }));

      expect(book.getBestBid()?.id).toBe('high');
      expect(book.getBids().map((o) => o.id)).toEqual(['high', 'mid', 'low']);
    });

    it('orders asks by lowest price first', () => {
      book.addOrder(makeOrder({ id: 'high', side: OrderSide.SELL, price: 70 }));
      book.addOrder(makeOrder({ id: 'low', side: OrderSide.SELL, price: 50 }));
      book.addOrder(makeOrder({ id: 'mid', side: OrderSide.SELL, price: 60 }));

      expect(book.getBestAsk()?.id).toBe('low');
      expect(book.getAsks().map((o) => o.id)).toEqual(['low', 'mid', 'high']);
    });

    it('breaks ties by time priority (FIFO) at the same price', () => {
      const t0 = new Date('2024-01-01T00:00:00Z');
      const t1 = new Date('2024-01-01T00:00:01Z');
      const t2 = new Date('2024-01-01T00:00:02Z');
      // Insert out of chronological order to prove sorting, not insertion order, wins.
      book.addOrder(makeOrder({ id: 'second', side: OrderSide.BUY, price: 60, createdAt: t1 }));
      book.addOrder(makeOrder({ id: 'third', side: OrderSide.BUY, price: 60, createdAt: t2 }));
      book.addOrder(makeOrder({ id: 'first', side: OrderSide.BUY, price: 60, createdAt: t0 }));

      expect(book.getBids().map((o) => o.id)).toEqual(['first', 'second', 'third']);
      expect(book.getBestBid()?.id).toBe('first');
    });
  });

  describe('removeOrder', () => {
    it('removes a bid and returns it', () => {
      book.addOrder(makeOrder({ id: 'b1', side: OrderSide.BUY }));
      const removed = book.removeOrder('b1');
      expect(removed?.id).toBe('b1');
      expect(book.getOrderCount()).toBe(0);
    });

    it('removes an ask and returns it', () => {
      book.addOrder(makeOrder({ id: 'a1', side: OrderSide.SELL }));
      expect(book.removeOrder('a1')?.id).toBe('a1');
      expect(book.getBestAsk()).toBeUndefined();
    });

    it('returns null for an unknown id', () => {
      expect(book.removeOrder('nope')).toBeNull();
    });
  });

  describe('updateOrder + findOrder', () => {
    it('mutates an existing order in place', () => {
      book.addOrder(makeOrder({ id: 'b1', side: OrderSide.BUY, filledQuantity: 0 }));
      const ok = book.updateOrder('b1', { filledQuantity: 4, status: OrderStatus.PARTIAL });
      expect(ok).toBe(true);
      const found = book.findOrder('b1');
      expect(found?.filledQuantity).toBe(4);
      expect(found?.status).toBe(OrderStatus.PARTIAL);
    });

    it('returns false when updating a missing order', () => {
      expect(book.updateOrder('missing', { filledQuantity: 1 })).toBe(false);
    });

    it('findOrder returns null when not present', () => {
      expect(book.findOrder('missing')).toBeNull();
    });
  });

  describe('getSnapshot aggregation', () => {
    it('aggregates quantity and order count per price level', () => {
      book.addOrder(makeOrder({ id: 'b1', side: OrderSide.BUY, price: 60, quantity: 10 }));
      book.addOrder(makeOrder({ id: 'b2', side: OrderSide.BUY, price: 60, quantity: 5 }));
      book.addOrder(makeOrder({ id: 'b3', side: OrderSide.BUY, price: 55, quantity: 3 }));

      const { bids } = book.getSnapshot();
      expect(bids).toEqual([
        expect.objectContaining({ price: 60, quantity: 15, orderCount: 2 }),
        expect.objectContaining({ price: 55, quantity: 3, orderCount: 1 }),
      ]);
    });

    it('excludes fully filled remaining quantity from levels', () => {
      book.addOrder(makeOrder({ id: 'b1', side: OrderSide.BUY, price: 60, quantity: 10, filledQuantity: 10 }));
      book.addOrder(makeOrder({ id: 'b2', side: OrderSide.BUY, price: 60, quantity: 10, filledQuantity: 4 }));

      const { bids } = book.getSnapshot();
      // b1 contributes 0 remaining; level quantity is just b2's 6, count only counts b2.
      expect(bids).toEqual([expect.objectContaining({ price: 60, quantity: 6, orderCount: 1 })]);
    });

    it('keeps levels ordered (bids desc, asks asc)', () => {
      book.addOrder(makeOrder({ side: OrderSide.BUY, price: 50, quantity: 1 }));
      book.addOrder(makeOrder({ side: OrderSide.BUY, price: 70, quantity: 1 }));
      book.addOrder(makeOrder({ side: OrderSide.SELL, price: 80, quantity: 1 }));
      book.addOrder(makeOrder({ side: OrderSide.SELL, price: 75, quantity: 1 }));

      const snap = book.getSnapshot();
      expect(snap.bids.map((l) => l.price)).toEqual([70, 50]);
      expect(snap.asks.map((l) => l.price)).toEqual([75, 80]);
    });
  });

  describe('isEmpty / clear', () => {
    it('reports empty for a fresh book', () => {
      expect(book.isEmpty()).toBe(true);
    });

    it('clear() removes all orders', () => {
      book.addOrder(makeOrder({ side: OrderSide.BUY }));
      book.addOrder(makeOrder({ side: OrderSide.SELL }));
      book.clear();
      expect(book.isEmpty()).toBe(true);
      expect(book.getOrderCount()).toBe(0);
    });
  });

  it('getBids/getAsks return copies, not internal references', () => {
    book.addOrder(makeOrder({ id: 'b1', side: OrderSide.BUY }));
    const bids = book.getBids();
    bids.pop();
    // Mutating the returned array must not empty the book.
    expect(book.getOrderCount()).toBe(1);
  });
});
