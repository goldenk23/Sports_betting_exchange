import { Order, OrderSide, PriceLevel } from './types';

export class OrderBook {
    private bids: Map<number, PriceLevel> = new Map();//map of price to price level for bids
    private asks: Map<number, PriceLevel> = new Map();//map of price to price level for asks
    private orderIndex: Map<string, Order> = new Map();//map of order id to order for quick lookup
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

    addOrder(order: Order): void {
        this.orderIndex.set(order.id, order);
        const remainingQuantity = order.quantity - order.filledQuantity;
        if (remainingQuantity <= 0) return;

        const price = order.price;
        if (!this.bids.has(price) && order.side === OrderSide.BUY) {
            this.bids.set(price, { price, totalQuantity: 0, orders: [] });
        }
        if (!this.asks.has(price) && order.side === OrderSide.SELL) {
            this.asks.set(price, { price, totalQuantity: 0, orders: [] });
        }

        const PriceLevel = order.side === OrderSide.BUY ? this.bids.get(price)! : this.asks.get(price)!;
        PriceLevel.orders.push(order);
        PriceLevel.totalQuantity += remainingQuantity;
    }

    removeOrder(orderId: string): Order | null {
        const order = this.orderIndex.get(orderId);
        if (!order) { return null; }

        const levels = order.side === OrderSide.BUY ? this.bids : this.asks;
        const PriceLevel = levels.get(order.price);
        if (PriceLevel) {
            PriceLevel.orders = PriceLevel.orders.filter((o) => o.id !== orderId);// remove this order from all orders at pricelevel
            PriceLevel.totalQuantity = PriceLevel.orders.reduce((sum, o) => sum + (o.quantity - o.filledQuantity), 0);// update totalQuantity too!

            if (PriceLevel.orders.length === 0) { levels.delete(order.price); }
        }
        this.orderIndex.delete(orderId);
        return order;
    }
    canMatchbuy(buyPrice: number): boolean {
        const bestAsk = this.getBestAsk();
        return (bestAsk != null) && buyPrice >= bestAsk;
    }
    canMatchSell(sellprice: number): boolean {
        const bestBid = this.getBestBid();
        return (bestBid != null) && sellprice <= bestBid;
    }
    // now a buyers comes and tells i wan to buy this much quantity of this contract at best available price, so fillFromAsks grab cheapest offer first and keep filling until user order is satisfied or we run out of asks, return the filled orders and remaining quantity if any
    fillFromAsks(quantity: number): { filled: Order[]; remaining: number } {
        const filled: Order[] = [];
        let remaining = quantity;

        while (remaining > 0 && this.asks.size > 0) {
            const bestAskPrice = this.getBestAsk()!;
            const PriceLevel = this.asks.get(bestAskPrice)!;

            while (remaining > 0 && PriceLevel.orders.length > 0) {
                const order = PriceLevel.orders[0]; // grab the first order in the queue
                const availableQty = order.quantity - order.filledQuantity;
                const fillQty = Math.min(remaining, availableQty);
                order.filledQuantity += fillQty;
                remaining -= fillQty;
                filled.push(order);// this order has been bought sore it to show buyer after fills complete

                if (order.filledQuantity == order.quantity) {
                    // order has been exexuted successfully executed now remove from the queue
                    PriceLevel.orders.shift();// removes first element from the queue
                    this.orderIndex.delete(order.id);
                }
            }
            if (PriceLevel.orders.length == 0) { this.asks.delete(bestAskPrice); }
            else {
                PriceLevel.totalQuantity = PriceLevel.orders.reduce((sum, o) => sum + (o.quantity - o.filledQuantity), 0);
            }
        }
        return { filled, remaining };
    }
    //now seller comes and tells i want to sell this much quantity of this contract at best available price, so fillFromBids grab highest offer first and keep filling until user order is satisfied or we run out of bids, return the filled orders and remaining quantity if any
    fillFromBids(quantity: number): { filled: Order[]; remaining: number } {
        const filled: Order[] = [];
        let remaining = quantity;

        while (remaining > 0 && this.bids.size > 0) {
            const bestBidPrice = this.getBestBid()!;
            const PriceLevel = this.bids.get(bestBidPrice)!;

            while (remaining > 0 && PriceLevel.orders.length > 0) {
                const order = PriceLevel.orders[0];
                const availableQty = order.quantity - order.filledQuantity;
                const fillQty = Math.min(remaining, availableQty);
                order.filledQuantity += fillQty;
                remaining -= fillQty;
                filled.push(order);
                if (order.filledQuantity === order.quantity) {
                    // order has been completed successfully so remove it 
                    PriceLevel.orders.shift();
                    this.orderIndex.delete(order.id);
                }
            }
            if (PriceLevel.orders.length === 0) { this.bids.delete(bestBidPrice); }
            else {
                PriceLevel.totalQuantity = PriceLevel.orders.reduce((sum, o) => sum + (o.quantity - o.filledQuantity), 0);
            }
        }
        return { filled, remaining };
    }

    getSnapshot(levels: number = 20) {
        const sortedBids = Array.from(this.bids.values())
            .sort((a, b) => b.price - a.price) // sort bids in descending order
            .slice(0, levels) // get top N levels
            .map((PriceLevel) => ({ price: PriceLevel.price, totalQuantity: PriceLevel.totalQuantity }));// we dont need to show all orders at each price level just show total quantity available at that price level

        const sortedAsks = Array.from(this.asks.values())
            .sort((a, b) => a.price - b.price)
            .slice(0, levels)
            .map((PriceLevel) => ({ price: PriceLevel.price, totalQuantity: PriceLevel.totalQuantity }));

        return { bids: sortedBids, asks: sortedAsks, spread: this.getSpread(), lastTradePrice: this.lastTradePrice };
    }

    setLastTradePrice(price: number): void { this.lastTradePrice = price; }
    addVolume(quantity: number): void { this.totalVolume += quantity; }

}