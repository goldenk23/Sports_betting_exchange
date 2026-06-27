import { TradeService } from '../trade.service';

/**
 * Unit tests for TradeService: trade persistence via the passed EntityManager
 * and the per-market / per-user lookup queries.
 */

function makeService() {
  const tradeRepository: any = {
    find: jest.fn(),
    createQueryBuilder: jest.fn(),
  };
  return { service: new TradeService(tradeRepository), tradeRepository };
}

describe('TradeService', () => {
  describe('createTrade', () => {
    it('maps trade data and saves via the manager', async () => {
      const { service } = makeService();
      const manager: any = {
        create: jest.fn((_e: any, data: any) => ({ ...data })),
        save: jest.fn(async (_e: any, t: any) => ({ id: 'trade-1', ...t })),
      };
      const tradeData = {
        marketId: 'm1',
        buyOrderId: 'bo',
        sellOrderId: 'so',
        buyerId: 'b',
        sellerId: 's',
        contractType: 'YES',
        price: 60,
        quantity: 5,
      };

      const result = await service.createTrade(manager, tradeData);

      expect(manager.create).toHaveBeenCalledWith(expect.anything(), expect.objectContaining(tradeData));
      expect(result).toMatchObject({ id: 'trade-1', price: 60, quantity: 5 });
    });
  });

  describe('findTradesByMarket', () => {
    it('queries by market, newest first, with a default limit', async () => {
      const { service, tradeRepository } = makeService();
      tradeRepository.find.mockResolvedValue([{ id: 't1' }]);
      await service.findTradesByMarket('m1');
      expect(tradeRepository.find).toHaveBeenCalledWith(
        expect.objectContaining({ where: { marketId: 'm1' }, order: { createdAt: 'DESC' }, take: 50 }),
      );
    });
  });

  describe('findTradesByUser', () => {
    it('matches buyer or seller via query builder', async () => {
      const { service, tradeRepository } = makeService();
      const qb: any = {
        where: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([{ id: 't1' }]),
      };
      tradeRepository.createQueryBuilder.mockReturnValue(qb);

      const result = await service.findTradesByUser('u1', 25);
      expect(qb.where).toHaveBeenCalledWith('trade.buyerId = :userId OR trade.sellerId = :userId', { userId: 'u1' });
      expect(qb.take).toHaveBeenCalledWith(25);
      expect(result).toEqual([{ id: 't1' }]);
    });
  });
});
