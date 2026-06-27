import { NotFoundException, BadRequestException } from '@nestjs/common';
import { WalletService } from '../wallet.service';
import { TRANSACTION_TYPES } from '../../common/constants';

/**
 * Unit tests for WalletService. The TypeORM repositories and EntityManager are
 * mocked; we assert on balance arithmetic, locked-balance movement, guard rails
 * (insufficient funds, non-positive amounts) and the transaction records written.
 */

type WalletRow = { userId: string; balance: number; lockedBalance: number };

/** A mock EntityManager backed by an in-memory wallet map. */
function makeManager(wallets: Record<string, WalletRow>) {
  const saved: any[] = [];
  const manager: any = {
    saved,
    findOne: jest.fn(async (_entity: any, opts: any) => {
      const id = opts.where.userId;
      return wallets[id] ?? null;
    }),
    save: jest.fn(async (a: any, b?: any) => {
      const entity = b ?? a;
      saved.push(entity);
      return entity;
    }),
    create: jest.fn((_entity: any, data: any) => ({ ...data })),
    getRepository: jest.fn(),
  };
  return manager;
}

function makeService(manager: any) {
  const walletRepository: any = {
    findOne: jest.fn(),
    manager: { transaction: jest.fn(async (cb: any) => cb(manager)) },
  };
  const transactionRepository: any = { find: jest.fn() };
  const service = new WalletService(walletRepository, transactionRepository);
  return { service, walletRepository, transactionRepository };
}

describe('WalletService', () => {
  describe('getWallet', () => {
    it('returns the wallet when present', async () => {
      const { service, walletRepository } = makeService(makeManager({}));
      const wallet = { userId: 'u1', balance: 100, lockedBalance: 0 };
      walletRepository.findOne.mockResolvedValue(wallet);
      await expect(service.getWallet('u1')).resolves.toBe(wallet);
    });

    it('throws NotFound when missing', async () => {
      const { service, walletRepository } = makeService(makeManager({}));
      walletRepository.findOne.mockResolvedValue(null);
      await expect(service.getWallet('u1')).rejects.toThrow(NotFoundException);
    });
  });

  describe('deposit', () => {
    it('increases balance and records a deposit transaction', async () => {
      const manager = makeManager({ u1: { userId: 'u1', balance: 100, lockedBalance: 0 } });
      const { service } = makeService(manager);

      const wallet = await service.deposit('u1', 50);
      expect(wallet.balance).toBe(150);

      const tx = manager.saved.find((s) => s.type === TRANSACTION_TYPES.DEPOSIT);
      expect(tx).toMatchObject({ amount: 50, balanceBefore: 100, balanceAfter: 150 });
    });

    it('rejects non-positive amounts', async () => {
      const { service } = makeService(makeManager({}));
      await expect(service.deposit('u1', 0)).rejects.toThrow(BadRequestException);
      await expect(service.deposit('u1', -5)).rejects.toThrow(BadRequestException);
    });

    it('throws NotFound when wallet is missing', async () => {
      const { service } = makeService(makeManager({}));
      await expect(service.deposit('ghost', 10)).rejects.toThrow(NotFoundException);
    });
  });

  describe('withdraw', () => {
    it('decreases balance when funds are sufficient', async () => {
      const manager = makeManager({ u1: { userId: 'u1', balance: 100, lockedBalance: 0 } });
      const { service } = makeService(manager);
      const wallet = await service.withdraw('u1', 40);
      expect(wallet.balance).toBe(60);
      expect(manager.saved.some((s) => s.type === TRANSACTION_TYPES.WITHDRAWAL)).toBe(true);
    });

    it('rejects when balance is insufficient', async () => {
      const manager = makeManager({ u1: { userId: 'u1', balance: 30, lockedBalance: 0 } });
      const { service } = makeService(manager);
      await expect(service.withdraw('u1', 40)).rejects.toThrow(BadRequestException);
    });

    it('rejects non-positive amounts', async () => {
      const { service } = makeService(makeManager({}));
      await expect(service.withdraw('u1', 0)).rejects.toThrow(BadRequestException);
    });
  });

  describe('lockFunds', () => {
    it('moves money from balance to lockedBalance', async () => {
      const manager = makeManager({ u1: { userId: 'u1', balance: 100, lockedBalance: 10 } });
      const { service } = makeService(manager);

      await service.lockFunds('u1', 30, 'ref-1', manager);

      const wallet = manager.saved.find((s) => s.userId === 'u1' && 'balance' in s);
      expect(wallet.balance).toBe(70);
      expect(wallet.lockedBalance).toBe(40);
      const tx = manager.saved.find((s) => s.type === TRANSACTION_TYPES.ORDER_LOCK);
      expect(tx.amount).toBe(-30); // negative = deduction from available
    });

    it('rejects when available balance is too low', async () => {
      const manager = makeManager({ u1: { userId: 'u1', balance: 20, lockedBalance: 0 } });
      const { service } = makeService(manager);
      await expect(service.lockFunds('u1', 50, 'ref', manager)).rejects.toThrow(BadRequestException);
    });

    it('rejects non-positive amounts', async () => {
      const manager = makeManager({});
      const { service } = makeService(manager);
      await expect(service.lockFunds('u1', 0, 'ref', manager)).rejects.toThrow(BadRequestException);
    });

    it('runs its own transaction when no manager is passed', async () => {
      const manager = makeManager({ u1: { userId: 'u1', balance: 100, lockedBalance: 0 } });
      const { service, walletRepository } = makeService(manager);
      await service.lockFunds('u1', 25, 'ref');
      expect(walletRepository.manager.transaction).toHaveBeenCalled();
    });
  });

  describe('unlockFunds', () => {
    it('moves money from lockedBalance back to balance', async () => {
      const manager = makeManager({ u1: { userId: 'u1', balance: 70, lockedBalance: 40 } });
      const { service } = makeService(manager);

      await service.unlockFunds('u1', 30, 'ref-1', manager);

      const wallet = manager.saved.find((s) => s.userId === 'u1' && 'balance' in s);
      expect(wallet.lockedBalance).toBe(10);
      expect(wallet.balance).toBe(100);
      expect(manager.saved.some((s) => s.type === TRANSACTION_TYPES.ORDER_UNLOCK)).toBe(true);
    });

    it('rejects when locked balance is too low', async () => {
      const manager = makeManager({ u1: { userId: 'u1', balance: 0, lockedBalance: 10 } });
      const { service } = makeService(manager);
      await expect(service.unlockFunds('u1', 50, 'ref', manager)).rejects.toThrow(BadRequestException);
    });
  });

  describe('settleTrade', () => {
    it('debits buyer locked balance and credits seller minus fee', async () => {
      const manager = makeManager({
        buyer: { userId: 'buyer', balance: 0, lockedBalance: 600 },
        seller: { userId: 'seller', balance: 100, lockedBalance: 0 },
      });
      const { service } = makeService(manager);

      // tradeAmount 600, fee 6 -> seller gets 594
      await service.settleTrade('buyer', 'seller', 600, 6, 'trade-1', manager);

      const buyer = manager.saved.find((s) => s.userId === 'buyer' && 'lockedBalance' in s);
      const seller = manager.saved.find((s) => s.userId === 'seller' && 'lockedBalance' in s);
      expect(buyer.lockedBalance).toBe(0);
      expect(seller.balance).toBe(694);
    });

    it('rejects when buyer locked balance cannot cover the trade', async () => {
      const manager = makeManager({
        buyer: { userId: 'buyer', balance: 0, lockedBalance: 100 },
        seller: { userId: 'seller', balance: 0, lockedBalance: 0 },
      });
      const { service } = makeService(manager);
      await expect(service.settleTrade('buyer', 'seller', 600, 6, 't', manager)).rejects.toThrow(BadRequestException);
    });

    it('throws NotFound when a wallet is missing', async () => {
      const manager = makeManager({ buyer: { userId: 'buyer', balance: 0, lockedBalance: 600 } });
      const { service } = makeService(manager);
      await expect(service.settleTrade('buyer', 'seller', 600, 6, 't', manager)).rejects.toThrow(NotFoundException);
    });
  });

  describe('credit', () => {
    it('adds a payout to balance and records a settlement transaction', async () => {
      const manager = makeManager({ u1: { userId: 'u1', balance: 100, lockedBalance: 0 } });
      const { service } = makeService(manager);

      await service.credit(manager, 'u1', 250, 'market-1', { settlementPayout: true });

      const wallet = manager.saved.find((s) => s.userId === 'u1' && 'balance' in s);
      expect(wallet.balance).toBe(350);
      const tx = manager.saved.find((s) => s.type === TRANSACTION_TYPES.MARKET_SETTLEMENT);
      expect(tx).toMatchObject({ amount: 250, balanceBefore: 100, balanceAfter: 350 });
    });

    it('rejects non-positive credit amounts', async () => {
      const manager = makeManager({});
      const { service } = makeService(manager);
      await expect(service.credit(manager, 'u1', 0, 'm', {})).rejects.toThrow(BadRequestException);
    });
  });
});
