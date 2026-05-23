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
    quantity: Number;
    status: OrderStatus;
    filledQuantity: number;
    averageFillprice: number;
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

// price level in the order book: it is a price point at which there are orders to buy or sell, it is used to represent the liquidity of the market at a specific price point
export interface PriceLevel {
    price: number;
    totalQuantity: number;
    orders: Order[];
}