import { BadRequestException } from '@nestjs/common';
import { SettlementService } from '../settlement.service';
import { ORDER_STATUS } from '../../common/constants';

/**
 * Unit tests for SettlementService.settleMarket: idempotency / state guards,
 * cancellation of open orders (with fund unlock), position payout crediting,
 * settlement record creation and order-book cleanup.
 */

function makeManager(opts: {
  pendingOrders?: any[];
  partialOrders?: any[];
  positions?: any[];
  wallets?: Record<string, any>;
}) {
  const saved: any[] = [];
  return {
    saved,
    find: jest.fn(async (entity: any, query: any) => {
      if (entity.name === 'Order') {
        return query.where.status === ORDER_STATUS.PENDING ? opts.pendingOrders ?? [] : opts.partialOrders ?? [];
      }
      if (entity.name === 'Position') return opts.positions ?? [];
      return [];
    }),
    findOne: jest.fn(async (entity: any, query: any) => {
      if (entity.name === 'Wallet') return (opts.wallets ?? {})[query.where.userId] ?? null;
      return null;
    }),
    create: jest.fn((entity: any, data: any) => ({ __type: entity.name, ...data })),
    save: jest.fn(async (a: any, b?: any) => {
      const e = b ?? a;
      saved.push(e);
      return e;
    }),
  } as any;
}

function makeService(manager: any) {
  const settlementRepository: any = { findOne: jest.fn(), find: jest.fn() };
  const positionRepository: any = {};
  const orderRepository: any = {};
  const marketService: any = { findOne: jest.fn() };
  const positionService: any = { settlePosition: jest.fn() };
  const walletService: any = { unlockFunds: jest.fn() };
  const matchingEngine: any = { clearOrderBook: jest.fn(), cleanupMarket: jest.fn() };
  const dataSource: any = { transaction: jest.fn(async (cb: any) => cb(manager)) };

  const service = new SettlementService(
    settlementRepository,
    positionRepository,
    orderRepository,
    marketService,
    positionService,
    walletService,
    matchingEngine,
    dataSource,
  );
  return { service, settlementRepository, marketService, positionService, walletService, matchingEngine };
}

describe('SettlementService.settleMarket', () => {
  it('rejects an already settled market', async () => {
    const ctx = makeService(makeManager({}));
    ctx.settlementRepository.findOne.mockResolvedValue({ id: 's1' });
    await expect(ctx.service.settleMarket('m1', true)).rejects.toThrow(BadRequestException);
  });

  it('requires the market to be RESOLVED first', async () => {
    const ctx = makeService(makeManager({}));
    ctx.settlementRepository.findOne.mockResolvedValue(null);
    ctx.marketService.findOne.mockResolvedValue({ id: 'm1', status: 'active' });
    await expect(ctx.service.settleMarket('m1', true)).rejects.toThrow(BadRequestException);
  });

  it('credits winning positions and records the settlement', async () => {
    const manager = makeManager({
      positions: [{ userId: 'u1', contractType: 'YES', quantity: 10 }],
      wallets: { u1: { userId: 'u1', balance: 0 } },
    });
    const ctx = makeService(manager);
    ctx.settlementRepository.findOne.mockResolvedValue(null);
    ctx.marketService.findOne.mockResolvedValue({ id: 'm1', status: 'RESOLVED' });
    ctx.positionService.settlePosition.mockResolvedValue(1000);

    const settlement = await ctx.service.settleMarket('m1', true);

    expect(ctx.positionService.settlePosition).toHaveBeenCalledWith(manager, 'u1', 'm1', 'YES', true);
    // wallet credited
    const wallet = manager.saved.find((s: any) => s.userId === 'u1' && 'balance' in s);
    expect(wallet.balance).toBe(1000);
    // settlement record
    expect(settlement).toMatchObject({ totalPositions: 1, totalPayout: 1000, resolution: true });
    // book cleaned up
    expect(ctx.matchingEngine.clearOrderBook).toHaveBeenCalledWith('m1');
    expect(ctx.matchingEngine.cleanupMarket).toHaveBeenCalledWith('m1');
  });

  it('skips positions that pay nothing (no credit, zero total payout)', async () => {
    const manager = makeManager({
      positions: [{ userId: 'u1', contractType: 'NO', quantity: 5 }],
      wallets: { u1: { userId: 'u1', balance: 0 } },
    });
    const ctx = makeService(manager);
    ctx.settlementRepository.findOne.mockResolvedValue(null);
    ctx.marketService.findOne.mockResolvedValue({ id: 'm1', status: 'RESOLVED' });
    ctx.positionService.settlePosition.mockResolvedValue(0);

    const settlement = await ctx.service.settleMarket('m1', true);
    expect(settlement.totalPayout).toBe(0);
    const credited = manager.saved.find((s: any) => s.userId === 'u1' && 'balance' in s);
    expect(credited).toBeUndefined();
  });

  it('cancels pending orders and unlocks their remaining funds', async () => {
    const pending = { id: 'o1', userId: 'u1', side: 'BUY', price: 60, quantity: 10, filledQuantity: 0, status: ORDER_STATUS.PENDING };
    const manager = makeManager({ pendingOrders: [pending] });
    const ctx = makeService(manager);
    ctx.settlementRepository.findOne.mockResolvedValue(null);
    ctx.marketService.findOne.mockResolvedValue({ id: 'm1', status: 'RESOLVED' });

    await ctx.service.settleMarket('m1', true);

    // 10 unfilled * 60 = 600 unlocked
    expect(ctx.walletService.unlockFunds).toHaveBeenCalledWith('u1', 600, 'o1', manager);
    expect(pending.status).toBe(ORDER_STATUS.EXPIRED);
  });
});
