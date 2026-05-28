import { Order, OrderStatus, OrderSide, ContractType } from "../types";

const testOrder: Order = {
    id: "test-id",
    userId: "user-123",
    marketId: "market-id",
    side: 'BUY' as OrderSide,
    contractType: 'YES' as ContractType,
    price: 100,
    quantity: 10,
    filledQuantity: 0,
    status: OrderStatus.PENDING,
    createdAt: new Date(),
};

console.log('Types test passed:', testOrder);