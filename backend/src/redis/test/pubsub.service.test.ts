import { PubSubService } from '../pubsub.service';

/**
 * Unit tests for PubSubService with the `redis` client mocked, so no live Redis
 * is required. Covers publish channel naming, caching (set/get + JSON round
 * trip), distributed locking (NX semantics) and the rate-limit window.
 */

// One shared fake client returned by every createClient() call.
const fakeClient: any = {
  connect: jest.fn().mockResolvedValue(undefined),
  quit: jest.fn().mockResolvedValue(undefined),
  publish: jest.fn().mockResolvedValue(1),
  subscribe: jest.fn().mockResolvedValue(undefined),
  unsubscribe: jest.fn().mockResolvedValue(undefined),
  setEx: jest.fn().mockResolvedValue('OK'),
  get: jest.fn(),
  set: jest.fn(),
  del: jest.fn().mockResolvedValue(1),
  keys: jest.fn(),
  incr: jest.fn(),
  expire: jest.fn().mockResolvedValue(true),
};

jest.mock('redis', () => ({
  createClient: jest.fn(() => fakeClient),
}));

function makeService() {
  const configService: any = { get: jest.fn().mockReturnValue('redis://localhost:6379') };
  return new PubSubService(configService);
}

describe('PubSubService', () => {
  let service: PubSubService;

  beforeEach(async () => {
    service = makeService();
    await service.onModuleInit(); // wires up the (mocked) clients
  });

  describe('publishing', () => {
    it('publishes a trade to the market trades channel', async () => {
      await service.publishTrade({ marketId: 'm1', trade: { price: 60 } });
      expect(fakeClient.publish).toHaveBeenCalledWith('market:m1:trades', JSON.stringify({ price: 60 }));
    });

    it('publishes an order book to the orderbook channel', async () => {
      const book = { bids: [], asks: [] };
      await service.publishOrderBook('m1', book);
      expect(fakeClient.publish).toHaveBeenCalledWith('market:m1:orderbook', JSON.stringify(book));
    });
  });

  describe('caching', () => {
    it('caches order book with a 60s TTL', async () => {
      await service.cacheOrderBook('m1', { bids: [] });
      expect(fakeClient.setEx).toHaveBeenCalledWith('market:m1:orderbook', 60, JSON.stringify({ bids: [] }));
    });

    it('caches market data with a 300s TTL', async () => {
      await service.cacheMarketData('m1', { title: 'x' });
      expect(fakeClient.setEx).toHaveBeenCalledWith('market:m1:data', 300, JSON.stringify({ title: 'x' }));
    });

    it('parses cached JSON on read', async () => {
      fakeClient.get.mockResolvedValueOnce(JSON.stringify({ bids: [1] }));
      await expect(service.getCachedOrderBook('m1')).resolves.toEqual({ bids: [1] });
    });

    it('returns null when nothing is cached', async () => {
      fakeClient.get.mockResolvedValueOnce(null);
      await expect(service.getCachedMarketData('m1')).resolves.toBeNull();
    });
  });

  describe('locking', () => {
    it('acquires a lock when SET NX succeeds', async () => {
      fakeClient.set.mockResolvedValueOnce('OK');
      await expect(service.acquireLock('k', 10)).resolves.toBe(true);
      expect(fakeClient.set).toHaveBeenCalledWith('lock:k', 'locked', { NX: true, EX: 10 });
    });

    it('fails to acquire a held lock', async () => {
      fakeClient.set.mockResolvedValueOnce(null);
      await expect(service.acquireLock('k', 10)).resolves.toBe(false);
    });

    it('releases by deleting the lock key', async () => {
      await service.releaseLock('k');
      expect(fakeClient.del).toHaveBeenCalledWith('lock:k');
    });
  });

  describe('rate limiting', () => {
    it('sets an expiry on the first hit and allows it', async () => {
      fakeClient.incr.mockResolvedValueOnce(1);
      await expect(service.checkRateLimit('u1', 5, 60)).resolves.toBe(true);
      expect(fakeClient.expire).toHaveBeenCalledWith('ratelimit:u1', 60);
    });

    it('blocks once the limit is exceeded', async () => {
      fakeClient.incr.mockResolvedValueOnce(6);
      await expect(service.checkRateLimit('u1', 5, 60)).resolves.toBe(false);
    });
  });
});
