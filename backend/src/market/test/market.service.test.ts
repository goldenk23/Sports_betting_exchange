import { NotFoundException, BadRequestException } from '@nestjs/common';
import { MarketService } from '../market.service';

/**
 * Unit tests for MarketService: status lifecycle (draft -> active -> resolved),
 * resolution triggering settlement, stat updates and delete guards.
 */

function makeService() {
  const marketRepository: any = {
    create: jest.fn((data: any) => ({ ...data })),
    save: jest.fn(async (m: any) => m),
    findOne: jest.fn(),
    find: jest.fn(),
    delete: jest.fn(),
    createQueryBuilder: jest.fn(),
  };
  const settlementService: any = { settleMarket: jest.fn() };
  const service = new MarketService(marketRepository, settlementService);
  return { service, marketRepository, settlementService };
}

describe('MarketService', () => {
  describe('create', () => {
    it('creates a draft market with zeroed stats', async () => {
      const { service, marketRepository } = makeService();
      await service.create({ title: 'Game A' } as any);
      expect(marketRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'draft', totalVolume: 0, totalLiquidity: 0 }),
      );
      expect(marketRepository.save).toHaveBeenCalled();
    });
  });

  describe('activate', () => {
    it('moves a draft market to active', async () => {
      const { service, marketRepository } = makeService();
      marketRepository.findOne.mockResolvedValue({ id: 'm1', status: 'draft' });
      const result = await service.activate('m1');
      expect(result.status).toBe('active');
    });

    it('throws NotFound for a missing market', async () => {
      const { service, marketRepository } = makeService();
      marketRepository.findOne.mockResolvedValue(null);
      await expect(service.activate('m1')).rejects.toThrow(NotFoundException);
    });

    it('rejects activating a non-draft market', async () => {
      const { service, marketRepository } = makeService();
      marketRepository.findOne.mockResolvedValue({ id: 'm1', status: 'active' });
      await expect(service.activate('m1')).rejects.toThrow(BadRequestException);
    });
  });

  describe('resolve', () => {
    it('marks resolved, sets outcome flag and triggers settlement', async () => {
      const { service, marketRepository, settlementService } = makeService();
      marketRepository.findOne.mockResolvedValue({ id: 'm1', status: 'active' });

      const result = await service.resolve('m1', { winningOutcome: 'YES' } as any);

      expect(result.status).toBe('resolved');
      expect(result.isResolved).toBe(true);
      expect(settlementService.settleMarket).toHaveBeenCalledWith('m1', true);
    });

    it('passes resolution=false for a NO outcome', async () => {
      const { service, marketRepository, settlementService } = makeService();
      marketRepository.findOne.mockResolvedValue({ id: 'm1', status: 'active' });
      await service.resolve('m1', { winningOutcome: 'NO' } as any);
      expect(settlementService.settleMarket).toHaveBeenCalledWith('m1', false);
    });

    it('rejects re-resolving an already resolved market', async () => {
      const { service, marketRepository } = makeService();
      marketRepository.findOne.mockResolvedValue({ id: 'm1', status: 'resolved' });
      await expect(service.resolve('m1', { winningOutcome: 'YES' } as any)).rejects.toThrow(BadRequestException);
    });

    it('propagates settlement failures', async () => {
      const { service, marketRepository, settlementService } = makeService();
      marketRepository.findOne.mockResolvedValue({ id: 'm1', status: 'active' });
      settlementService.settleMarket.mockRejectedValue(new Error('settlement boom'));
      await expect(service.resolve('m1', { winningOutcome: 'YES' } as any)).rejects.toThrow('settlement boom');
    });
  });

  describe('findOne', () => {
    it('throws NotFound when absent', async () => {
      const { service, marketRepository } = makeService();
      marketRepository.findOne.mockResolvedValue(null);
      await expect(service.findOne('m1')).rejects.toThrow(NotFoundException);
    });
  });

  describe('updateStatus', () => {
    it('records last trade price and accumulates volume', async () => {
      const { service, marketRepository } = makeService();
      marketRepository.findOne.mockResolvedValue({ id: 'm1', totalVolume: 100 });
      const result = await service.updateStatus('m1', 63, 10);
      expect(result.lastTradePrice).toBe(63);
      expect(result.totalVolume).toBe(110);
    });
  });

  describe('delete', () => {
    it('deletes a draft market', async () => {
      const { service, marketRepository } = makeService();
      marketRepository.findOne.mockResolvedValue({ id: 'm1', status: 'draft' });
      await service.delete('m1');
      expect(marketRepository.delete).toHaveBeenCalledWith('m1');
    });

    it('refuses to delete a non-draft market', async () => {
      const { service, marketRepository } = makeService();
      marketRepository.findOne.mockResolvedValue({ id: 'm1', status: 'active' });
      await expect(service.delete('m1')).rejects.toThrow(BadRequestException);
    });
  });

  describe('findAll', () => {
    it('filters by status when provided', async () => {
      const { service, marketRepository } = makeService();
      const qb: any = {
        where: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([{ id: 'm1' }]),
      };
      marketRepository.createQueryBuilder.mockReturnValue(qb);
      await service.findAll('active');
      expect(qb.where).toHaveBeenCalledWith('market.status = :status', { status: 'active' });
    });
  });
});
