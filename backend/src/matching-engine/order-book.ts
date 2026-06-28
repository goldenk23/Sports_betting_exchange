import { Order, OrderBookLevel } from './types';

/**
 * OrderBook manages buy (bid) and sell (ask) orders for a specific market and
 * contract type, using price-time priority: best price first, then earliest time.
 *
 * DATA STRUCTURE — direct-addressing price buckets.
 * Prices are discrete integer ticks in [1, 99] (see TRADING_CONSTANTS). Because
 * the key space is tiny and bounded, we do NOT need a comparison-based heap or
 * tree. Instead we keep one bucket per price (an array indexed by price). Each
 * bucket is a small list of the orders resting at that exact price, ordered by
 * time priority. This makes inserts O(1) amortised instead of the previous
 * O(n log n) "re-sort the whole side on every insert".
 */
const MAX_PRICE = 99;

export class OrderBook {
  // One bucket per price level (index === price). Each bucket holds the orders
  // resting at that price, kept earliest-createdAt-first (time priority).
  private bidBuckets: Order[][] = OrderBook.emptyBuckets();
  private askBuckets: Order[][] = OrderBook.emptyBuckets();

  // Best-price pointers so getBestBid/getBestAsk are O(1). -1 means "empty side".
  private bestBidPrice = -1; // highest price that currently has a resting bid
  private bestAskPrice = -1; // lowest price that currently has a resting ask

  // orderId -> where it lives, so cancel/find can jump straight to the bucket.
  private locate = new Map<string, { price: number; side: string }>();

  // Running count of resting orders, so isEmpty/getOrderCount are O(1).
  private count = 0;

  constructor(
    public readonly marketId: string,
    public readonly contractType: string,
  ) {}

  private static emptyBuckets(): Order[][] {
    return Array.from({ length: MAX_PRICE + 1 }, () => []);
  }

  /**
   * Add an order to the correct price bucket on the correct side. O(1) amortised
   * (drop into the bucket + cheap time-ordered insert), versus the old full sort.
   */
  addOrder(order: Order): void {
    const price = order.price;
    if (order.side === 'BUY') {
      this.insertByTime(this.bidBuckets[price], order);
      if (price > this.bestBidPrice) this.bestBidPrice = price;
    } else {
      this.insertByTime(this.askBuckets[price], order);
      if (this.bestAskPrice === -1 || price < this.bestAskPrice) this.bestAskPrice = price;
    }
    this.locate.set(order.id, { price, side: order.side });
    this.count++;
  }

  /**
   * Remove an order from the book by id. Uses the locate map to find its bucket
   * directly instead of scanning the whole side.
   */
  removeOrder(orderId: string): Order | null {
    const loc = this.locate.get(orderId);
    if (!loc) return null;

    const bucket = loc.side === 'BUY' ? this.bidBuckets[loc.price] : this.askBuckets[loc.price];
    const idx = bucket.findIndex((o) => o.id === orderId);
    if (idx === -1) {
      this.locate.delete(orderId);
      return null;
    }

    const [removed] = bucket.splice(idx, 1);
    this.locate.delete(orderId);
    this.count--;

    // If we just emptied the best price level, advance the pointer to the next best.
    if (bucket.length === 0) {
      if (loc.side === 'BUY' && loc.price === this.bestBidPrice) this.bestBidPrice = this.scanBestBid();
      if (loc.side !== 'BUY' && loc.price === this.bestAskPrice) this.bestAskPrice = this.scanBestAsk();
    }
    return removed;
  }

  /**
   * Update an existing order in place (used when partially filled).
   * Note: filledQuantity/status only — price/side never change, so the order
   * stays in the same bucket.
   */
  updateOrder(orderId: string, updates: Partial<Order>): boolean {
    const order = this.findOrder(orderId);
    if (!order) return false;
    Object.assign(order, updates);
    return true;
  }

  /** Find an order by ID. */
  findOrder(orderId: string): Order | null {
    const loc = this.locate.get(orderId);
    if (!loc) return null;
    const bucket = loc.side === 'BUY' ? this.bidBuckets[loc.price] : this.askBuckets[loc.price];
    return bucket.find((o) => o.id === orderId) ?? null;
  }

  /** Best bid = highest-priced bid, earliest order at that price. O(1). */
  getBestBid(): Order | undefined {
    return this.bestBidPrice === -1 ? undefined : this.bidBuckets[this.bestBidPrice][0];
  }

  /** Best ask = lowest-priced ask, earliest order at that price. O(1). */
  getBestAsk(): Order | undefined {
    return this.bestAskPrice === -1 ? undefined : this.askBuckets[this.bestAskPrice][0];
  }

  /** All bids in price-desc, then time order. Returns a fresh array (a copy). */
  getBids(): Order[] {
    const out: Order[] = [];
    for (let p = MAX_PRICE; p >= 0; p--) {
      for (const o of this.bidBuckets[p]) out.push(o);
    }
    return out;
  }

  /** All asks in price-asc, then time order. Returns a fresh array (a copy). */
  getAsks(): Order[] {
    const out: Order[] = [];
    for (let p = 0; p <= MAX_PRICE; p++) {
      for (const o of this.askBuckets[p]) out.push(o);
    }
    return out;
  }

  /** Aggregated levels for display: bids descending, asks ascending. */
  getSnapshot(): { bids: OrderBookLevel[]; asks: OrderBookLevel[] } {
    return {
      bids: this.aggregate(this.bidBuckets, 'desc'),
      asks: this.aggregate(this.askBuckets, 'asc'),
    };
  }

  isEmpty(): boolean {
    return this.count === 0;
  }

  clear(): void {
    this.bidBuckets = OrderBook.emptyBuckets();
    this.askBuckets = OrderBook.emptyBuckets();
    this.bestBidPrice = -1;
    this.bestAskPrice = -1;
    this.locate.clear();
    this.count = 0;
  }

  getOrderCount(): number {
    return this.count;
  }

  // ============================================
  // PRIVATE HELPERS
  // ============================================

  /**
   * Insert into a single price bucket keeping it ordered by time (earliest
   * createdAt first). Walks from the end, which is O(1) when orders arrive in
   * timestamp order (the normal case) and degrades gracefully otherwise.
   * Only ever touches one small bucket, never the whole book.
   */
  private insertByTime(bucket: Order[], order: Order): void {
    let i = bucket.length;
    while (i > 0 && bucket[i - 1].createdAt.getTime() > order.createdAt.getTime()) {
      i--;
    }
    bucket.splice(i, 0, order);
  }

  /** Scan downward for the highest price with a resting bid (bounded by 100 ticks). */
  private scanBestBid(): number {
    for (let p = MAX_PRICE; p >= 0; p--) {
      if (this.bidBuckets[p].length > 0) return p;
    }
    return -1;
  }

  /** Scan upward for the lowest price with a resting ask (bounded by 100 ticks). */
  private scanBestAsk(): number {
    for (let p = 0; p <= MAX_PRICE; p++) {
      if (this.askBuckets[p].length > 0) return p;
    }
    return -1;
  }

  /**
   * Aggregate buckets into price levels in the requested direction, summing the
   * remaining (unfilled) quantity and skipping levels that are fully filled.
   */
  private aggregate(buckets: Order[][], dir: 'asc' | 'desc'): OrderBookLevel[] {
    const prices =
      dir === 'desc'
        ? Array.from({ length: MAX_PRICE + 1 }, (_, i) => MAX_PRICE - i) // 99..0
        : Array.from({ length: MAX_PRICE + 1 }, (_, i) => i); // 0..99

    const levels: OrderBookLevel[] = [];
    for (const price of prices) {
      const bucket = buckets[price];
      if (bucket.length === 0) continue;

      let quantity = 0;
      let orderCount = 0;
      let earliest: Date | null = null;
      for (const order of bucket) {
        const remaining = order.quantity - order.filledQuantity;
        if (remaining <= 0) continue;
        quantity += remaining;
        orderCount += 1;
        if (!earliest || order.createdAt < earliest) earliest = order.createdAt;
      }
      if (orderCount === 0) continue; // entire level fully filled -> omit

      levels.push({ price, quantity, orderCount, createdAt: earliest! });
    }
    return levels;
  }
}
