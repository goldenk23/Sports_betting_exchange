import { OrderBook, BookFill } from './order-book';
import { Order, Trade, OrderSide, OrderType, OrderStatus } from './types';
import { randomUUID } from 'crypto';

export interface MatchResult {
  trades: Trade[];
  remainingOrder: Order | null;
  remainingQuantity: number;
}

export class MatchingEngine {
  private orderBooks: Map<string, OrderBook> = new Map();
  private feeBps: number = 20; // 0.2% fee
  private maxSlippage: number = 5; // price points

  getOrderBook(marketId: string): OrderBook {
    if (!this.orderBooks.has(marketId)) {
      this.orderBooks.set(marketId, new OrderBook());
    }
    return this.orderBooks.get(marketId)!;
  }

  processOrder(order: Order): MatchResult {
    const orderBook = this.getOrderBook(order.marketId);

    if (order.type === OrderType.MARKET) {
      return this.executeMarketOrder(order, orderBook);
    }

    return this.executeLimitOrder(order, orderBook);
  }

  private executeLimitOrder(order: Order, orderBook: OrderBook): MatchResult {
    const trades: Trade[] = [];

    if (order.side === OrderSide.BUY) {
      const fills = orderBook.fillFromAsks(
        order.quantity - order.filledQuantity,
        order.price
      );
      trades.push(...this.createTradesFromFills(order, fills, OrderSide.BUY));
    } else {
      const fills = orderBook.fillFromBids(
        order.quantity - order.filledQuantity,
        order.price
      );
      trades.push(...this.createTradesFromFills(order, fills, OrderSide.SELL));
    }

    const remainingQty = order.quantity - order.filledQuantity;
    if (remainingQty > 0) {
      order.status = order.filledQuantity > 0
        ? OrderStatus.PARTIALLY_FILLED
        : OrderStatus.OPEN;
      orderBook.addOrder(order);
    } else {
      order.status = OrderStatus.FILLED;
    }

    this.recordMarketStats(orderBook, trades);

    return {
      trades,
      remainingOrder: remainingQty > 0 ? order : null,
      remainingQuantity: remainingQty,
    };
  }

  private executeMarketOrder(order: Order, orderBook: OrderBook): MatchResult {
    const trades: Trade[] = [];

    if (order.side === OrderSide.BUY) {
      const maxAcceptablePrice = order.price + this.maxSlippage;
      const fills = orderBook.fillFromAsks(order.quantity, maxAcceptablePrice);
      trades.push(...this.createTradesFromFills(order, fills, OrderSide.BUY));
    } else {
      const minAcceptablePrice = order.price - this.maxSlippage;
      const fills = orderBook.fillFromBids(order.quantity, minAcceptablePrice);
      trades.push(...this.createTradesFromFills(order, fills, OrderSide.SELL));
    }

    const remainingQty = order.quantity - order.filledQuantity;
    if (remainingQty > 0) {
      order.status = order.filledQuantity > 0
        ? OrderStatus.PARTIALLY_FILLED
        : OrderStatus.CANCELLED;
    } else {
      order.status = OrderStatus.FILLED;
    }

    this.recordMarketStats(orderBook, trades);

    return {
      trades,
      remainingOrder: null, // market orders never rest on the book
      remainingQuantity: remainingQty,
    };
  }

  private createTradesFromFills(
    activeOrder: Order,
    fills: BookFill[],
    activeSide: OrderSide
  ): Trade[] {
    const trades: Trade[] = [];

    for (const fill of fills) {
      this.applyFill(activeOrder, fill.quantity, fill.price);

      const buyOrder = activeSide === OrderSide.BUY ? activeOrder : fill.order;
      const sellOrder = activeSide === OrderSide.SELL ? activeOrder : fill.order;

      trades.push(this.createTrade(buyOrder, sellOrder, fill.price, fill.quantity));
    }

    return trades;
  }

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

  private createTrade(buyOrder: Order, sellOrder: Order, price: number, quantity: number): Trade {
    const fee = (price * quantity * this.feeBps) / 10000;
    return {
      id: randomUUID(),
      marketId: buyOrder.marketId,
      buyOrderId: buyOrder.id,
      sellOrderId: sellOrder.id,
      buyerId: buyOrder.userId,
      sellerId: sellOrder.userId,
      contractType: buyOrder.contractType,
      price,
      quantity,
      totalValue: price * quantity,
      buyerFee: fee,
      sellerFee: fee,
      createdAt: new Date(),
    };
  }

  private recordMarketStats(orderBook: OrderBook, trades: Trade[]): void {
    for (const trade of trades) {
      orderBook.setLastTradePrice(trade.price);
      orderBook.addVolume(trade.quantity);
    }
  }

  cancelOrder(marketId: string, orderId: string): Order | null {
    const orderBook = this.getOrderBook(marketId);
    const order = orderBook.removeOrder(orderId);
    if (order) order.status = OrderStatus.CANCELLED;
    return order;
  }
}
