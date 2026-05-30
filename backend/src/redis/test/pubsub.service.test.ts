/**
 * usages:
 * docker run -d -p 6379:6379 redis:latest  (this command starts a Redis server in a Docker container, making it accessible on localhost:6379)
 * cd backend
 * npx ts-node src/redis/test/pubsub.service.test.ts
 */
import { PubSubService } from '../pubsub.service';
import { ConfigService } from '@nestjs/config';

async function testPubSubService() {
  const configService = new ConfigService();
  const pubSubService = new PubSubService(configService);

  await pubSubService.onModuleInit();

  // Test caching
  await pubSubService.cacheMarketData('market-1', { id: 'market-1', title: 'Test' });
  const cached = await pubSubService.getCachedMarketData('market-1');
  console.log('Cached market:', cached);

  // Test locking
  const lockAcquired = await pubSubService.acquireLock('test-lock', 10);
  console.log('Lock acquired:', lockAcquired);

  await pubSubService.releaseLock('test-lock');
  console.log('Lock released');

  // Test rate limiting
  const allowed1 = await pubSubService.checkRateLimit('user-1', 5, 60);
  const allowed2 = await pubSubService.checkRateLimit('user-1', 5, 60);
  console.log('Rate limit check 1:', allowed1);
  console.log('Rate limit check 2:', allowed2);

  await pubSubService.onModuleDestroy();
  console.log('✅ PubSubService test passed!');
  process.exit(0);
}

testPubSubService();