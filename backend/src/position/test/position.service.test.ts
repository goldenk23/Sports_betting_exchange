import { PositionService } from '../position.service';
import { TRADING_CONSTANTS } from '../../common/constants';

/**
 * Unit tests for PositionService: average-entry-price math on buys, realized
 * PnL on sells, the short-sell guard, settlement payouts and unrealized PnL.
 */

function makeManager(existing: any | null) {
  const saved: any[] = [];
  return {
    saved,
    findOne: jest.fn(async () => existing),
    create: jest.fn((_entity: any, data: any) => ({ ...data })),
    save: jest.fn(async (_entity: any, pos: any) => {
      saved.push(pos);
      return pos;
    }),
  } as any;
}

function makeService() {
  const positionRepository: any = { find: jest.fn() };
  return { service: new PositionService(positionRepository), positionRepository };
}

describe('PositionService', () => {
  describe('updatePosition - BUY', () => {
    it('opens a new long position with correct average price', async () => {
      const manager = makeManager(null);
      const { service } = makeService();
      await service.updatePosition(manager, 'u1', 'm1', 'YES', 10, 60, 'BUY');

      const pos = manager.saved[0];
      expect(pos.quantity).toBe(10);
      expect(pos.totalCost).toBe(600);
      expect(pos.averageEntryPrice).toBe(60);
    });

    it('blends the average price across multiple buys', async () => {
      const manager = makeManager({ quantity: 10, totalCost: 600, averageEntryPrice: 60, realizedPnl: 0 });
      const { service } = makeService();
      await service.updatePosition(manager, 'u1', 'm1', 'YES', 10, 40, 'BUY');

      const pos = manager.saved[0];
      expect(pos.quantity).toBe(20);
      expect(pos.totalCost).toBe(1000);
      expect(pos.averageEntryPrice).toBe(50);
    });
  });

  describe('updatePosition - SELL', () => {
    it('realizes PnL and reduces the position', async () => {
      const manager = makeManager({ quantity: 20, totalCost: 1000, averageEntryPrice: 50, realizedPnl: 0 });
      const { service } = makeService();
      await service.updatePosition(manager, 'u1', 'm1', 'YES', 5, 70, 'SELL');

      const pos = manager.saved[0];
      expect(pos.quantity).toBe(15);
      expect(pos.realizedPnl).toBe(100); // (70 - 50) * 5
      expect(pos.totalCost).toBe(750);
      expect(pos.averageEntryPrice).toBe(50);
    });

    it('zeroes cost basis when the position is fully closed', async () => {
      const manager = makeManager({ quantity: 5, totalCost: 250, averageEntryPrice: 50, realizedPnl: 0 });
      const { service } = makeService();
      await service.updatePosition(manager, 'u1', 'm1', 'YES', 5, 60, 'SELL');

      const pos = manager.saved[0];
      expect(pos.quantity).toBe(0);
      expect(pos.totalCost).toBe(0);
      expect(pos.averageEntryPrice).toBe(0);
      expect(pos.realizedPnl).toBe(50); // (60 - 50) * 5
    });

    it('rejects selling more than is held (no short selling)', async () => {
      const manager = makeManager({ quantity: 3, totalCost: 150, averageEntryPrice: 50, realizedPnl: 0 });
      const { service } = makeService();
      await expect(service.updatePosition(manager, 'u1', 'm1', 'YES', 5, 60, 'SELL')).rejects.toThrow(
        /Cannot sell/,
      );
    });
  });

  describe('settlePosition', () => {
    it('pays out winning YES contracts when resolution is true', async () => {
      const manager = makeManager({ quantity: 10, totalCost: 600, averageEntryPrice: 60, realizedPnl: 0 });
      const { service } = makeService();

      const payout = await service.settlePosition(manager, 'u1', 'm1', 'YES', true);
      expect(payout).toBe(10 * TRADING_CONSTANTS.CONTRACT_PAYOUT);

      const pos = manager.saved[0];
      expect(pos.quantity).toBe(0);
      expect(pos.realizedPnl).toBe(payout - 600); // 1000 - 600 = 400
    });

    it('pays nothing for losing YES contracts when resolution is false', async () => {
      const manager = makeManager({ quantity: 10, totalCost: 600, averageEntryPrice: 60, realizedPnl: 0 });
      const { service } = makeService();

      const payout = await service.settlePosition(manager, 'u1', 'm1', 'YES', false);
      expect(payout).toBe(0);
      expect(manager.saved[0].realizedPnl).toBe(-600);
    });

    it('pays out winning NO contracts when resolution is false', async () => {
      const manager = makeManager({ quantity: 4, totalCost: 160, averageEntryPrice: 40, realizedPnl: 0 });
      const { service } = makeService();
      const payout = await service.settlePosition(manager, 'u1', 'm1', 'NO', false);
      expect(payout).toBe(400);
    });

    it('returns 0 for an empty or missing position', async () => {
      const { service } = makeService();
      await expect(service.settlePosition(makeManager(null), 'u1', 'm1', 'YES', true)).resolves.toBe(0);
      await expect(
        service.settlePosition(makeManager({ quantity: 0 }), 'u1', 'm1', 'YES', true),
      ).resolves.toBe(0);
    });
  });

  describe('calculateUnrealizedPnl', () => {
    it('returns current value minus cost basis', async () => {
      const { service } = makeService();
      const pnl = await service.calculateUnrealizedPnl({ quantity: 10, totalCost: 600 } as any, 70);
      expect(pnl).toBe(100); // 10*70 - 600
    });

    it('returns 0 for a flat position', async () => {
      const { service } = makeService();
      await expect(service.calculateUnrealizedPnl({ quantity: 0, totalCost: 0 } as any, 70)).resolves.toBe(0);
    });
  });

  describe('queries', () => {
    it('getUserPositions delegates to the repository', async () => {
      const { service, positionRepository } = makeService();
      const rows = [{ id: 'p1' }];
      positionRepository.find.mockResolvedValue(rows);
      await expect(service.getUserPositions('u1')).resolves.toBe(rows);
      expect(positionRepository.find).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: 'u1' } }),
      );
    });
  });
});
