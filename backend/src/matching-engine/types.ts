export enum OrderSide {
    BUY = 'buy',
    SELL = 'sell',
}

export enum OrderType {
    MARKET = 'market',
    LIMIT = 'limit',
}

export enum OrderStatus {
    OPEN = 'open',
    PARTIALLY_FILLED = 'partially_filled',
    FILLED = 'filled',
    CANCELED = 'canceled',
    PENDING = 'pending',
    REJECTED = 'rejected',
}

export enum ContractType {// enum means a type that defines a set of named constants, it is used to define a set of related values that can be used in a type-safe way
    YES = 'yes',
    NO = 'no',
}

export interface Order{ // interface means a type that defines the structure of an object, it is used to define the shape of an object and can be used to type check the object
    id: string;
    marketId: string;
    userId: string;
    side: OrderSide;
    type: OrderType;
    contractType: ContractType;
    price: number;
    quantity: number;
    status: OrderStatus;
    filledQuantity: number;
    averageFillPrice: number;
    createdAt: Date;
}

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
    totalvalue: number;
    buyerFee: number;
    sellerFee: number;
    createdAt: Date;
}

// accumulated representation of all orders at the same price level
export interface PriceLevel {
    price: number;
    totalQuantity: number;
    orders: Order[];// this is queue of orders at this price level, we will fill orders in the order they were added to the order book (FIFO) (ensure price-time priority)
}