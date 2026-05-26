/*
This is centralized Redis utility service, it handles:
1. Pub/sub messaging
2. order book caching
3. Rate limiting
4. Disributed locking

Note: @Injectable() : means NestJs can inject and use this service anywhere
 */
import { Injectable } from '@nestjs/common';
import Redis from 'ioredis';
import { randomUUID } from 'crypto';

@Injectable()
export class PubSubService {
    private publisher: Redis;
    private subscriber: Redis;
    
    constructor() {
        this.publisher = new Redis(process.env.REDIS_URL!);
        this.subscriber = new Redis(process.env.REDIS_URL!);
    }
    // broadcast trade event to all subscribers of this market
    async publishTrade(marketId: string, trade: any): Promise<void> {
        const channel = `market:${marketId}:trade`;
        await this.publisher.publish(channel, JSON.stringify({
            event: 'trade',
            marketId,
            data: trade,
            timestamp: Date.now(),
        }));
    }
    // broadcast order book update to all subscribers of this market
    async publishBookUpdate(marketId: string, snapshot: any): Promise<void> {
        const channel = `market:${marketId}:orderbook`;
        await this.publisher.publish(channel, JSON.stringify({
            event: 'orderbook',
            marketId,
            data: snapshot,
            timestamp: Date.now(),
        }));

    }
    // cache the latest order book snapshot for quick retrieval by new subscribers
    async cacheOrderBook(marketId: string, snapshot: any, contractType?:string): Promise<void> {
        const key = contractType ? `orderbook:${marketId}:${contractType}` : `orderbook:${marketId}`;
        await this.publisher.set(key, JSON.stringify(snapshot));
    }
    // get the cached order book snapshot for a market, used when a new subscriber connects to get the latest state
    async getCachedOrderBook(marketId: string, contractType?:string): Promise<any | null> {
        const key = contractType ? `orderbook:${marketId}:${contractType}` : `orderbook:${marketId}`;
        const cached = await this.publisher.get(key);
        return cached ? JSON.parse(cached) : null;
    }
    // simple rate limiter using Redis INCR and EXPIRE, used to limit how often a user can perform certain actions (e.g. place orders)
    async checkRateLimit(key: string, limit: number, windowSeconds: number): Promise<{ allowed: boolean; remaining: number }> {
        const redisKey = `ratelimit:${key}`;
        const count = await this.publisher.incr(redisKey);
        // if this is the first action, set the expiration for the rate limit window
        if (count === 1) {
            await this.publisher.expire(redisKey, windowSeconds);
        }
        const remaining = Math.max(0, limit - count);
        return { allowed: remaining > 0, remaining };
    }
    // prevent multiple worker doing the same critical task simultaneously, e.g. market settlement, maintenance job, etc.
    // ttlms: how long the lock should be held before it expires, usually 5-30 seconds depending on the operation
    async acquireLock(key: string, ttlMs: number = 5000): Promise<string | null> {
        const redisKey = `lock:${key}`;
        const token = randomUUID();// unique owner id for lock
        const result = await this.publisher.set(redisKey, token, 'PX', ttlMs, 'NX');// px: set expiration in milliseconds, nx: only set if not exists
        return result === 'OK' ? token : null;
    }
    // release the lock, 
    async releaseLock(key: string, token: string): Promise<void> {
        const redisKey = `lock:${key}`;
        // if current lock token === my token, then delete the lock, otherwise do nothing (someone else acquired the lock after mine expired)
        const script = `if redis.call("get", KEYS[1]) == ARGV[1]
         then
          return redis.call("del", KEYS[1])
         else
             return 0 
         end`;
        await this.publisher.eval(script, 1, redisKey, token);
    }
    // clean up Redis connections when the service is destroyed (e.g. when the application shuts down)
    async onModuleDestroy(): Promise<void> {
        this.publisher.disconnect();
        this.subscriber.disconnect();
    }
    //helper function that generates a Redis key name for storing/fetching an order book.
    private orderBookKey(marketId: string, contractType?: string): string {
        return contractType
        ? `orderbook:${marketId}:${contractType}`
        : `orderbook:${marketId}`;
    }
}