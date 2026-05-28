import { Order, OrderSide, OrderBookLevel } from './types';

/**
 * OrderBook manages buy (bid) and sell (ask) orders for a specific market and contract type.
 * Uses price-time priority: best price first, then earliest timestamp.
 */
export class OrderBook {
  private bids: Order[] = []; // Buy orders (sorted descending by price) {queue data structure for FIFO at same price}
  private asks: Order[] = []; // Sell orders (sorted ascending by price) {queue data structure for FIFO at same price}

  constructor(
    public readonly marketId: string,
    public readonly contractType: string,
  ) {}

  /**
   * Add an order to the appropriate side of the book
   */
  addOrder(order: Order): void {
    if (order.side === 'BUY') {
      this.bids.push(order);
      this.sortBids();
    } else {
      this.asks.push(order);
      this.sortAsks();
    }
  }

  /**
   * Remove an order from the book
   */
  removeOrder(orderId: string): Order | null {
    // Try to find in bids
    const bidIndex = this.bids.findIndex((o) => o.id === orderId);// findIndex scans the buy orders array for a matching id
    if (bidIndex !== -1) {
      return this.bids.splice(bidIndex, 1)[0];// splice removes it at that index and returns the removed order
    }

    // Try to find in asks
    const askIndex = this.asks.findIndex((o) => o.id === orderId);
    if (askIndex !== -1) {
      return this.asks.splice(askIndex, 1)[0];
    }

    return null;
  }

  /**
   * Update an existing order (used when partially filled)
   */
  updateOrder(orderId: string, updates: Partial<Order>): boolean {
    const order = this.findOrder(orderId);
    if (!order) return false;

    Object.assign(order, updates);
    return true;
  }

  /**
   * Find an order by ID
   */
  findOrder(orderId: string): Order | null {
    return (
      this.bids.find((o) => o.id === orderId) ||
      this.asks.find((o) => o.id === orderId) ||
      null
    );
  }

  /**
   * Get the best bid (highest buy price)
   */
  getBestBid(): Order | undefined {
    return this.bids[0];
  }

  /**
   * Get the best ask (lowest sell price)
   */
  getBestAsk(): Order | undefined {
    return this.asks[0];
  }

  /**
   * Get all bids
   */
  getBids(): Order[] {
    return [...this.bids];
  }

  /**
   * Get all asks
   */
  getAsks(): Order[] {
    return [...this.asks];
  }

  /**
   * Get aggregated order book levels (for display)
   */
  getSnapshot(): { bids: OrderBookLevel[]; asks: OrderBookLevel[] } {
    return {
      bids: this.aggregateLevels(this.bids),
      asks: this.aggregateLevels(this.asks),
    };
  }

  /**
   * Check if the book is empty
   */
  isEmpty(): boolean {
    return this.bids.length === 0 && this.asks.length === 0;
  }

  /**
   * Clear all orders from the book
   */
  clear(): void {
    this.bids = [];
    this.asks = [];
  }

  /**
   * Get total number of orders
   */
  getOrderCount(): number {
    return this.bids.length + this.asks.length;
  }

  // ============================================
  // PRIVATE HELPER METHODS
  // ============================================

  /**
   * Sort bids in descending order by price, then by time (FIFO)
   */
  private sortBids(): void {
    this.bids.sort((a, b) => {
      if (a.price !== b.price) {
        return b.price - a.price; // Higher price first
      }
      return a.createdAt.getTime() - b.createdAt.getTime(); // Earlier time first
    });
  }

  /**
   * Sort asks in ascending order by price, then by time (FIFO)
   */
  private sortAsks(): void {
    this.asks.sort((a, b) => {
      if (a.price !== b.price) {
        return a.price - b.price; // Lower price first
      }
      return a.createdAt.getTime() - b.createdAt.getTime(); // Earlier time first
    });
  }

  /**
   * Aggregate orders into price levels
   * Maintains the sort order of input orders (bids descending, asks ascending)
   */
  private aggregateLevels(orders: Order[]): OrderBookLevel[] {
    const levels = new Map<number, { quantity: number; count: number; createdAt: Date }>();

    for (const order of orders) {
      const remainingQty = order.quantity - order.filledQuantity;
      if (remainingQty <= 0) continue;

      const existing = levels.get(order.price) || { quantity: 0, count: 0, createdAt: order.createdAt };
      existing.quantity += remainingQty;
      existing.count += 1;
      // Keep the earliest createdAt for time priority
      if (order.createdAt < existing.createdAt) {
        existing.createdAt = order.createdAt;
      }
      levels.set(order.price, existing);
    }

    // Extract unique prices in the order they appear in the sorted orders array
    const seenPrices = new Set<number>();
    const orderedPrices: number[] = [];
    for (const order of orders) {
      if (!seenPrices.has(order.price)) {
        seenPrices.add(order.price);
        orderedPrices.push(order.price);
      }
    }

    // Return levels in the same order as they appear in orders
    return orderedPrices
      .filter(price => levels.has(price))
      .map(price => {
        const level = levels.get(price)!;
        return {
          price,
          quantity: level.quantity,
          orderCount: level.count,
          createdAt: level.createdAt,
        };
      });
  }
}