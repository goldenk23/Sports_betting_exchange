export enum OrderSide {
    BUY = 'buy',
    SELL = 'sell',
}

export enum OrderType {
    MARKET = 'market',// market order is an order to buy or sell immediately at the best available current price, it guarantees execution but not price
    LIMIT = 'limit',// limit order is an order to buy or sell at a specific price or better, it guarantees price but not execution
}
export enum ContractType {
    YES = 'yes',
    NO = 'no',
}

export enum OrderStatus {
    PENDING = 'pending',
    OPEN = 'open',
    PARTIALLY_FILLED = 'partially_filled',
    FILLED = 'filled',
    CANCELLED = 'cancelled',
    REJECTED = 'rejected',
}


export interface Order {
    id: string;
    marketId: string;// marketId is the id of the market this order belongs to(market is the trading pair, e.g. BTC/USD)
    userId: string;
    side: OrderSide;
    type: OrderType;
    contractType: ContractType;
    price: number;
    quantity: number;
    filledQuantity: number;
    status: OrderStatus;
    averageFillPrice: number;
    createdAt: Date;
}
// Trade is the result of matching a buy order and a sell order, it contains the details of the trade such as the price, quantity, total value, fees and the parties involved in the trade
export interface Trade {
    id: string;
    marketId: string;// marketId is the id of the market this trade belongs to(market is the trading pair, e.g. BTC/USD)
    buyOrderId: string;
    sellOrderId: string;
    buyerId: string;
    sellerId: string;
    contractType: ContractType;
    price: number;
    quantity: number;
    totalValue: number;
    buyerFee: number;
    sellerFee: number;
    createdAt: Date;
}

// PriceLevel represents a price level in the order book, it contains the price, the list of orders at that price and the total quantity available at that price
export interface PriceLevel {
    price: number;
    orders: Order[];
    totalQuantity: number;
}
