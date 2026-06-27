import { OrderSide, ContractType, OrderStatus, Order } from '../types';

/**
 * Guards the enum string values, since constants.ts and the DB schema rely on
 * these exact strings. A rename here would silently break matching/settlement.
 */
describe('matching-engine enums', () => {
  it('OrderSide values', () => {
    expect(OrderSide.BUY).toBe('BUY');
    expect(OrderSide.SELL).toBe('SELL');
  });

  it('ContractType values', () => {
    expect(ContractType.YES).toBe('YES');
    expect(ContractType.NO).toBe('NO');
  });

  it('OrderStatus values match the DB/constants strings', () => {
    expect(OrderStatus.PENDING).toBe('pending');
    expect(OrderStatus.PARTIAL).toBe('partial');
    expect(OrderStatus.FILLED).toBe('filled');
    expect(OrderStatus.CANCELLED).toBe('cancelled');
    expect(OrderStatus.EXPIRED).toBe('expired');
  });

  it('an Order object accepts the documented shape', () => {
    const order: Order = {
      id: 'id',
      userId: 'user',
      marketId: 'market',
      side: OrderSide.BUY,
      contractType: ContractType.YES,
      price: 50,
      quantity: 10,
      filledQuantity: 0,
      status: OrderStatus.PENDING,
      createdAt: new Date(),
    };
    expect(order.price).toBe(50);
  });
});
