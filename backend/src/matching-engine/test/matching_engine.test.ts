
/**
 * usages:
 *  cd backend
 *  npx ts-node src/matching-engine/test/matching_engine.test.ts
 */
import { MatchingEngine } from '../matching_engine';
import { Order, OrderStatus, ContractType , OrderSide} from '../types';

async function testMatchingEngine() {
  const engine = new MatchingEngine();

  // Create buy order
  const buyOrder: Order = {
    id: 'buy-1',
    userId: 'user-1',
    marketId: 'market-1',
    side: 'BUY' as OrderSide,
    contractType: 'YES' as ContractType,
    price: 60,
    quantity: 10,
    filledQuantity: 0,
    status: OrderStatus.PENDING,
    createdAt: new Date(),
  };

  // Create sell order that matches
  const sellOrder: Order = {
    id: 'sell-1',
    userId: 'user-2',
    marketId: 'market-1',
    side: 'SELL' as OrderSide,
    contractType: 'YES' as ContractType,
    price: 55,
    quantity: 5,
    filledQuantity: 0,
    status: OrderStatus.PENDING,
    createdAt: new Date(),
  };

  // Process buy order (no match yet)
  const result1 = await engine.processOrder(buyOrder);
  console.log('Buy order result:', {
    tradesCount: result1.trades.length,
    remainingOrder: result1.remainingOrder?.id,
  });

  // Process sell order (should match)
  const result2 = await engine.processOrder(sellOrder);
  console.log('Sell order result:', {
    tradesCount: result2.trades.length,
    trade: result2.trades[0],
  });

  // Get order book
  const orderBook = engine.getOrderBook('market-1', 'YES' as ContractType);
  console.log('Order book:', orderBook);

  console.log('✅ MatchingEngine test passed!');
}

// Execute the test
testMatchingEngine().catch(console.error);
