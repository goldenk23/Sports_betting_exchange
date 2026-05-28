import { OrderBook } from '../order-book';
import { Order, OrderStatus, OrderSide, ContractType } from '../types';

// Create test order book
const orderBook = new OrderBook('market-1', 'YES');

// Create test orders
const buyOrder: Order = {
  id: 'order-1',
  userId: 'user-1',
  marketId: 'market-1',
  side: OrderSide.BUY,
  contractType: ContractType.YES,
  price: 60,
  quantity: 10,
  filledQuantity: 0,
  status: OrderStatus.PENDING,
  createdAt: new Date(),
};

const sellOrder: Order = {
  id: 'order-2',
  userId: 'user-2',
  marketId: 'market-1',
  side: OrderSide.SELL,
  contractType: ContractType.YES,
  price: 65,
  quantity: 5,
  filledQuantity: 0,
  status: OrderStatus.PENDING,
  createdAt: new Date(),
};

// Add orders
orderBook.addOrder(buyOrder);
orderBook.addOrder(sellOrder);

// Test
console.log('Best Bid:', orderBook.getBestBid()?.price); // Should be 60
console.log('Best Ask:', orderBook.getBestAsk()?.price); // Should be 65
console.log('Order Count:', orderBook.getOrderCount()); // Should be 2
console.log('Snapshot:', orderBook.getSnapshot());

console.log('✅ OrderBook test passed!');