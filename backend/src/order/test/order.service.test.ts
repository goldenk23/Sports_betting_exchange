import { BadRequestException, NotFoundException } from '@nestjs/common';
import { OrderService } from '../order.service';
import { OrderStatus } from '../../matching-engine/types';

/**
 * Unit tests for OrderService orchestration. All collaborators (repositories,
 * matching engine, wallet/trade/position services, pub/sub) are mocked. We
 * assert the placement/cancellation flow: fund locking, trade settlement,
 * position updates, maker-row persistence, taker status derivation and events.
 */

function futureDate() {
  return new Date(Date.now() + 86_400_000);
}

function makeService() {
  const saved: any[] = [];
  const manager: any = {
    saved,
    save: jest.fn(async (o: any) => {
      saved.push(o);
      return o;
    }),
    findOne: jest.fn(),
  };

  const orderRepository: any = {
    create: jest.fn((data: any) => ({ id: 'order-1', createdAt: new Date(), filledQuantity: 0, ...data })),
    find: jest.fn(),
    findOne: jest.fn(),
  };
  const marketService: any = { findOne: jest.fn(), updateStatus: jest.fn() };
  const walletService: any = { lockFunds: jest.fn(), unlockFunds: jest.fn(), settleTrade: jest.fn() };
  const tradeService: any = { createTrade: jest.fn(async (_m: any, t: any) => ({ id: 'trade-1', ...t })) };
  const positionService: any = { updatePosition: jest.fn() };
  const matchingEngine: any = {
    processOrder: jest.fn(),
    getOrderBook: jest.fn().mockReturnValue({ bids: [], asks: [] }),
    cancelOrder: jest.fn(),
  };
  const pubSubService: any = { publishTrade: jest.fn(), publishOrderBook: jest.fn() };
  const dataSource: any = { transaction: jest.fn(async (cb: any) => cb(manager)) };
  const configService: any = { get: jest.fn().mockReturnValue(undefined) }; // -> default 1% fee

  const service = new OrderService(
    orderRepository,
    marketService,
    walletService,
    tradeService,
    positionService,
    matchingEngine,
    pubSubService,
    dataSource,
    configService,
  );

  return {
    service,
    manager,
    orderRepository,
    marketService,
    walletService,
    tradeService,
    positionService,
    matchingEngine,
    pubSubService,
  };
}

const buyDto = { marketId: 'm1', side: 'BUY', contractType: 'YES', price: 60, quantity: 10 };

describe('OrderService.placeOrder', () => {
  it('rejects an inactive market', async () => {
    const ctx = makeService();
    ctx.marketService.findOne.mockResolvedValue({ id: 'm1', status: 'draft', expirationDate: futureDate() });
    await expect(ctx.service.placeOrder('u1', buyDto as any)).rejects.toThrow(BadRequestException);
  });

  it('rejects an expired market', async () => {
    const ctx = makeService();
    ctx.marketService.findOne.mockResolvedValue({ id: 'm1', status: 'active', expirationDate: new Date(Date.now() - 1000) });
    await expect(ctx.service.placeOrder('u1', buyDto as any)).rejects.toThrow(BadRequestException);
  });

  it('locks the required funds for a BUY order (price * quantity)', async () => {
    const ctx = makeService();
    ctx.marketService.findOne.mockResolvedValue({ id: 'm1', status: 'active', expirationDate: futureDate() });
    ctx.matchingEngine.processOrder.mockResolvedValue({ trades: [], remainingOrder: { filledQuantity: 0, status: OrderStatus.PENDING } });

    await ctx.service.placeOrder('u1', buyDto as any);

    expect(ctx.walletService.lockFunds).toHaveBeenCalledWith('u1', 600, 'order-pending', ctx.manager);
  });

  it('locks (100 - price) * quantity for a SELL order', async () => {
    const ctx = makeService();
    ctx.marketService.findOne.mockResolvedValue({ id: 'm1', status: 'active', expirationDate: futureDate() });
    ctx.matchingEngine.processOrder.mockResolvedValue({ trades: [], remainingOrder: { filledQuantity: 0, status: OrderStatus.PENDING } });

    await ctx.service.placeOrder('u1', { ...buyDto, side: 'SELL' } as any);

    expect(ctx.walletService.lockFunds).toHaveBeenCalledWith('u1', 400, 'order-pending', ctx.manager);
  });

  it('rests an unmatched order as pending and publishes the order book', async () => {
    const ctx = makeService();
    ctx.marketService.findOne.mockResolvedValue({ id: 'm1', status: 'active', expirationDate: futureDate() });
    ctx.matchingEngine.processOrder.mockResolvedValue({ trades: [], remainingOrder: { filledQuantity: 0, status: OrderStatus.PENDING } });

    const result = await ctx.service.placeOrder('u1', buyDto as any);

    expect(result.trades).toHaveLength(0);
    expect(result.order.status).toBe(OrderStatus.PENDING);
    expect(result.order.filledQuantity).toBe(0);
    expect(ctx.pubSubService.publishOrderBook).toHaveBeenCalledWith('m1', expect.anything());
  });

  it('settles a trade: records it, settles funds, updates both positions and the maker row', async () => {
    const ctx = makeService();
    ctx.marketService.findOne.mockResolvedValue({ id: 'm1', status: 'active', expirationDate: futureDate() });
    const trade = {
      buyOrderId: 'order-1',
      sellOrderId: 'maker-1',
      buyerId: 'u1',
      sellerId: 'seller-9',
      marketId: 'm1',
      contractType: 'YES',
      price: 60,
      quantity: 5,
    };
    ctx.matchingEngine.processOrder.mockResolvedValue({ trades: [trade], remainingOrder: null });
    ctx.manager.findOne.mockResolvedValue({ id: 'maker-1', filledQuantity: 0, quantity: 5, status: OrderStatus.PENDING });

    const result = await ctx.service.placeOrder('u1', buyDto as any);

    // trade amount 300, default fee 1% -> 3
    expect(ctx.walletService.settleTrade).toHaveBeenCalledWith('u1', 'seller-9', 300, 3, 'trade-trade-1', ctx.manager);
    expect(ctx.positionService.updatePosition).toHaveBeenCalledTimes(2);
    expect(ctx.marketService.updateStatus).toHaveBeenCalledWith('m1', 60, 5);
    expect(ctx.pubSubService.publishTrade).toHaveBeenCalled();

    // maker fully filled (5/5)
    const maker = ctx.manager.saved.find((s: any) => s.id === 'maker-1');
    expect(maker.status).toBe(OrderStatus.FILLED);
    expect(maker.filledQuantity).toBe(5);

    // taker fully filled -> derived from matchResult.remainingOrder === null
    expect(result.order.status).toBe(OrderStatus.FILLED);
    expect(result.order.filledQuantity).toBe(10);
  });

  it('marks the taker PARTIAL using the engine remainingOrder', async () => {
    const ctx = makeService();
    ctx.marketService.findOne.mockResolvedValue({ id: 'm1', status: 'active', expirationDate: futureDate() });
    const trade = {
      buyOrderId: 'order-1', sellOrderId: 'maker-1', buyerId: 'u1', sellerId: 's9',
      marketId: 'm1', contractType: 'YES', price: 60, quantity: 4,
    };
    ctx.matchingEngine.processOrder.mockResolvedValue({
      trades: [trade],
      remainingOrder: { filledQuantity: 4, status: OrderStatus.PARTIAL },
    });
    ctx.manager.findOne.mockResolvedValue({ id: 'maker-1', filledQuantity: 0, quantity: 4, status: OrderStatus.PENDING });

    const result = await ctx.service.placeOrder('u1', buyDto as any);
    expect(result.order.status).toBe(OrderStatus.PARTIAL);
    expect(result.order.filledQuantity).toBe(4);
  });
});

describe('OrderService.cancleOrder', () => {
  it('unlocks remaining funds and marks the order cancelled', async () => {
    const ctx = makeService();
    ctx.manager.findOne.mockResolvedValue({
      id: 'order-1', userId: 'u1', marketId: 'm1', contractType: 'YES',
      side: 'BUY', price: 60, quantity: 10, filledQuantity: 2, status: OrderStatus.PARTIAL,
    });

    const result = await ctx.service.cancleOrder('u1', 'order-1');

    // unfilled 8 * price 60 = 480
    expect(ctx.walletService.unlockFunds).toHaveBeenCalledWith('u1', 480, 'order-cancel-order-1', ctx.manager);
    expect(ctx.matchingEngine.cancelOrder).toHaveBeenCalledWith('m1', 'order-1');
    expect(result.status).toBe(OrderStatus.CANCELLED);
    expect(ctx.pubSubService.publishOrderBook).toHaveBeenCalled();
  });

  it('throws NotFound when the order does not exist for the user', async () => {
    const ctx = makeService();
    ctx.manager.findOne.mockResolvedValue(null);
    await expect(ctx.service.cancleOrder('u1', 'order-1')).rejects.toThrow(NotFoundException);
  });

  it('refuses to cancel an already filled order', async () => {
    const ctx = makeService();
    ctx.manager.findOne.mockResolvedValue({ id: 'order-1', userId: 'u1', status: OrderStatus.FILLED });
    await expect(ctx.service.cancleOrder('u1', 'order-1')).rejects.toThrow(BadRequestException);
  });
});

describe('OrderService queries', () => {
  it('findOne throws NotFound when absent', async () => {
    const ctx = makeService();
    ctx.orderRepository.findOne.mockResolvedValue(null);
    await expect(ctx.service.findOne('x')).rejects.toThrow(NotFoundException);
  });

  it('findUserOrders filters by market when given', async () => {
    const ctx = makeService();
    ctx.orderRepository.find.mockResolvedValue([{ id: 'o1' }]);
    await ctx.service.findUserOrders('u1', 'm1');
    expect(ctx.orderRepository.find).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'u1', marketId: 'm1' } }),
    );
  });
});
