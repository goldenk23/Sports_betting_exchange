import { Order, OrderSide, OrderStatus, PriceLevel } from './types';
// BookFill represents a fill that occurs when an order is matched, it contains the order that was filled, the price at which it was filled and the quantity that was filled
export interface BookFill {
  order: Order;
  price: number;
  quantity: number;
}
/*
    OrderBook is a class that represents the order book for a specific market. It maintains two maps for bids and asks, where the key is the price and the value is a PriceLevel object that contains the list of orders at that price and the total quantity available at that price. It also maintains an index of orders by their ID for quick lookup. The OrderBook provides methods to add and remove orders, check if there are matching orders for a given price, fill orders from the bid or ask side, and get a snapshot of the current state of the order book.
 */
export class OrderBook {
  private bids: Map<number, PriceLevel> = new Map();
  private asks: Map<number, PriceLevel> = new Map();
  private orderIndex: Map<string, Order> = new Map();
  private lastTradePrice: number | null = null;
  private totalVolume: number = 0;

  getBestBid(): number | null {
    if (this.bids.size === 0) return null;
    return Math.max(...this.bids.keys());
  }

  getBestAsk(): number | null {
    if (this.asks.size === 0) return null;
    return Math.min(...this.asks.keys());
  }

  getSpread(): number | null {
    const bestBid = this.getBestBid();
    const bestAsk = this.getBestAsk();
    if (bestBid === null || bestAsk === null) return null;
    return bestAsk - bestBid;
  }
/*
    addOrder adds a new order to the order book, it updates the corresponding price level and the order index for quick lookup. It also calculates the remaining quantity of the order and only adds it to the book if there is still quantity left to fill.
 */
  addOrder(order: Order): void {
    const remainingQty = order.quantity - order.filledQuantity;
    if (remainingQty <= 0) return;

    const levels = order.side === OrderSide.BUY ? this.bids : this.asks;
    if (!levels.has(order.price)) {
      levels.set(order.price, { price: order.price, orders: [], totalQuantity: 0 });
    }

    const level = levels.get(order.price)!;
    level.orders.push(order);
    level.totalQuantity += remainingQty;
    this.orderIndex.set(order.id, order);
  }
/*
  removeOrder removes an order from the order book, it updates the corresponding price level and the order index. It returns the removed order or null if the order was not found.
 */
  removeOrder(orderId: string): Order | null {
    const order = this.orderIndex.get(orderId);
    if (!order) return null;

    const levels = order.side === OrderSide.BUY ? this.bids : this.asks;
    const level = levels.get(order.price);
    if (!level) return null;

    level.orders = level.orders.filter((o) => o.id !== orderId);
    level.totalQuantity = level.orders.reduce(
      (sum, o) => sum + (o.quantity - o.filledQuantity),
      0
    );

    if (level.orders.length === 0) levels.delete(order.price);
    this.orderIndex.delete(orderId);
    return order;
  }

  canMatchBuy(buyPrice: number): boolean {
    const bestAsk = this.getBestAsk();
    return bestAsk !== null && bestAsk <= buyPrice;
  }

  canMatchSell(sellPrice: number): boolean {
    const bestBid = this.getBestBid();
    return bestBid !== null && bestBid >= sellPrice;
  }
/*
    Matches buy orders against available sell orders in the order book until the desired quantity is filled or there are no more matching asks. It checks if the best ask price is less than or equal to the maximum price specified for the fill. If it is, it fills orders at that price level and continues to the next best ask until the quantity is filled or there are no more matching asks.
 */
  fillFromAsks(quantity: number, maxPrice: number): BookFill[] {
    const fills: BookFill[] = [];
    let remaining = quantity;

    while (remaining > 0) {
      const bestAskPrice = this.getBestAsk();
      if (bestAskPrice === null || bestAskPrice > maxPrice) break;

      const level = this.asks.get(bestAskPrice)!;
      this.fillFromLevel(level, this.asks, remaining, fills);
      remaining = quantity - fills.reduce((sum, fill) => sum + fill.quantity, 0);
    }

    return fills;
  }
/*
    Matches sell orders against available buy orders in the order book until the desired quantity is filled or there are no more matching bids. It checks if the best bid price is greater than or equal to the minimum price specified for the fill. If it is, it fills orders at that price level and continues to the next best bid until the quantity is filled or there are no more matching bids.
 */
  fillFromBids(quantity: number, minPrice: number): BookFill[] {
    const fills: BookFill[] = [];
    let remaining = quantity;

    while (remaining > 0) {
      const bestBidPrice = this.getBestBid();
      if (bestBidPrice === null || bestBidPrice < minPrice) break;

      const level = this.bids.get(bestBidPrice)!;
      this.fillFromLevel(level, this.bids, remaining, fills);
      remaining = quantity - fills.reduce((sum, fill) => sum + fill.quantity, 0);
    }

    return fills;
  }
/*
    fillFromLevel fills orders at a specific price level until the desired quantity is filled or there are no more orders at that level. It updates the order's filled quantity, average fill price and status accordingly. It also updates the total quantity available at that price level and removes fully filled orders from the book.
 */
  private fillFromLevel(
    level: PriceLevel,
    levels: Map<number, PriceLevel>,
    maxQuantity: number,
    fills: BookFill[]
  ): void {
    let remaining = maxQuantity;

    while (remaining > 0 && level.orders.length > 0) {
      const passiveOrder = level.orders[0];
      const availableQty = passiveOrder.quantity - passiveOrder.filledQuantity;
      const fillQty = Math.min(remaining, availableQty);

      this.applyFill(passiveOrder, fillQty, level.price);
      level.totalQuantity -= fillQty;
      fills.push({ order: passiveOrder, price: level.price, quantity: fillQty });
      remaining -= fillQty;

      if (passiveOrder.filledQuantity >= passiveOrder.quantity) {
        level.orders.shift();
        this.orderIndex.delete(passiveOrder.id);
      }
    }

    if (level.orders.length === 0) levels.delete(level.price);
  }
/*
    applyFill updates the filled quantity and average fill price of an order when it is partially filled. It also updates the order status to either PARTIALLY_FILLED or FILLED based on whether the total filled quantity has reached the original order quantity.
 */
  private applyFill(order: Order, fillQty: number, fillPrice: number): void {
    const previousFilled = order.filledQuantity;
    const previousValue = order.averageFillPrice * previousFilled;
    const newFilled = previousFilled + fillQty;

    order.filledQuantity = newFilled;
    order.averageFillPrice = (previousValue + fillPrice * fillQty) / newFilled;
    order.status = newFilled >= order.quantity
      ? OrderStatus.FILLED
      : OrderStatus.PARTIALLY_FILLED;
  }

  getSnapshot(levels: number = 20) {
    const sortedBids = Array.from(this.bids.values())
      .sort((a, b) => b.price - a.price)
      .slice(0, levels)
      .map((level) => ({ price: level.price, totalQuantity: level.totalQuantity }));

    const sortedAsks = Array.from(this.asks.values())
      .sort((a, b) => a.price - b.price)
      .slice(0, levels)
      .map((level) => ({ price: level.price, totalQuantity: level.totalQuantity }));

    return {
      bids: sortedBids,
      asks: sortedAsks,
      spread: this.getSpread(),
      lastTradePrice: this.lastTradePrice,
      totalVolume: this.totalVolume,
    };
  }

  setLastTradePrice(price: number): void {
    this.lastTradePrice = price;
  }

  addVolume(quantity: number): void {
    this.totalVolume += quantity;
  }
}
