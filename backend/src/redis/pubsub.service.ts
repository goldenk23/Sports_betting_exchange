/**
 * what is redis pubsub service?
 * Redis Pub/Sub (Publish/Subscribe) is a messaging paradigm built into Redis that allows different parts of an application to communicate in real time.
 * 
 * ## How it works:
 * * 1. **Publishers**: These send messages to a specific channel. They do not need to know who the subscribers are.
 * * * 2. **Subscribers**: These listen to specific channels and receive messages published to those channels. They do not need to know who the publishers are.
 * 
 * pros:
 * * 1. **Very fast and efficient**: Redis is an in-memory data store, which makes Pub/Sub operations extremely fast. This is ideal for real-time applications where low latency is crucial.
 * * 2. **Decoupling**: Publishers and subscribers are decoupled, meaning they do not need to be aware of each other. This promotes a more modular and scalable architecture.
 * 
 * cons:
 * * * 1. **No message persistence**: Messages published to a channel are not stored. If a subscriber is not connected at the time of publication, it will miss the message.
 * * * 2. **Limited scalability**: Redis Pub/Sub is not designed for high-throughput messaging scenarios. If there are too many messages or subscribers, it can lead to performance issues.
 */


/**
 * OnModuleInit and OnModuleDestroy are lifecycle hooks provided by NestJS that allow you to execute code when a module is initialized or destroyed, respectively. In the context of a Redis Pub/Sub service, you can use these hooks to establish and clean up your Redis connections.
 */
import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, RedisClientType } from 'redis';// Import the Redis client 

@Injectable()
export class PubSubService implements OnModuleInit, OnModuleDestroy {
    private client: RedisClientType;
    private subscriber: RedisClientType;
    private publisher: RedisClientType;
     // configService is used to access environment variables or configuration settings, such as the Redis connection URL.
    constructor(private configService: ConfigService) {}

    // On module initialization, we create Redis clients for publishing and subscribing, and connect them to the Redis server.
    async onModuleInit() {
        const redisUrl = this.configService.get('REDIS_URL') || 'redis://localhost:6379';

        // create three clients: one for general use, one for subscribing, and one for publishing. 
        this.client = createClient({ url: redisUrl });
        this.subscriber = createClient({ url: redisUrl });
        this.publisher =  createClient({ url: redisUrl });

        // Connect the clients to the Redis server(promise all is used to wait for all clients to connect before proceeding)
        await Promise.all([
            this.client.connect(),
            this.subscriber.connect(),
            this.publisher.connect(),
        ]);
        console.log('Redis Pub/Sub service initialized and connected to Redis server.');
    }
    // On module destruction, we ensure that all Redis clients are properly disconnected to free up resources and avoid potential memory leaks.
    async onModuleDestroy() {
        await Promise.all([
            this.client.quit(),
            this.subscriber.quit(),
            this.publisher.quit(),
        ]);
        console.log('Redis Pub/Sub service destroyed and disconnected from Redis server.');
    }

    // ============================================
    // PUB/SUB METHODS
    // ============================================

    /**
     * Publish a trade event
     */
    async publishTrade(data: {marketId: string; trade: any}): Promise<void> {
        const channel = `market:${data.marketId}:trades`;
        await this.publisher.publish(channel, JSON.stringify(data.trade));
    }

    /**
     * Publish orderBook updates
     */
    async publishOrderBook(marketId: string, orderBook: any): Promise<void> {
        const channel = `market:${marketId}:orderbook`;
        await this.publisher.publish(channel, JSON.stringify(orderBook));
    }

    /**
     * subscribe to a channel
     */
    async subscribe(channel: string, callback: (message: string) => void): Promise<void> {
        /**
         * callback is a function you give to another function as an argument, so it can call it later
         * In this case, the callback will be called whenever a new message is published to the specified channel. The callback function will receive the message as an argument, allowing you to process it as needed.
         */
        await this.subscriber.subscribe(channel, callback);
    }

    /**
     * unsubscribe from a channel
     */
    async unsubscribe(channel: string): Promise<void> {
        await this.subscriber.unsubscribe(channel);
    }



    // ============================================
    // CACHING METHODS
    // ============================================

    /**
     * cache order book data for a market
     */
    async cacheOrderBook(marketId: string, orderBook: any): Promise<void> {
        const key = `market:${marketId}:orderbook`;
        await this.client.setEx(key, 60, JSON.stringify(orderBook)); // Cache for 60 seconds
    }

    /**
     * get cached order book 
     */
    async getCachedOrderBook(marketId: string): Promise<any | null> {
        try {
            const key = `market:${marketId}:orderbook`;
            const data = await this.client.get(key);
            return typeof data === 'string' ? JSON.parse(data) : null;
        } catch (error) {
            console.error('Failed to get cached order book:', error);
            return null;
        }
    }
    /**
     * cache market data
     */
    async cacheMarketData(marketId: string, marketData: any): Promise<void> {
        const key = `market:${marketId}:data`;
        await this.client.setEx(key, 300, JSON.stringify(marketData)); // Cache for 5 minutes
    }

    /**
     * get cached market data
     */
    async getCachedMarketData(marketId: string): Promise<any | null> {
        try {
            const key = `market:${marketId}:data`;
            const data = await this.client.get(key);
            return typeof data === 'string' ? JSON.parse(data) : null;
        } catch (error) {
            console.error('Failed to get cached market data:', error);
            return null;
        }
    }
    /**
     * invalidate cache for a market
     */
    async invalidateCache(pattern: string): Promise<void> {// patterns are used to match multiple keys in Redis. 
        const keys = await this.client.keys(pattern);
        if (keys.length > 0) {
            await this.client.del(keys);
        }
    }

    // ================================================
    // DISTRIBUTED LOCKING 
    // ================================================

    /**
     * Acquire a distributed lock
     */
    async acquireLock(key: string, ttl: number): Promise<boolean> {
        const lockkey = `lock:${key}`;
        const result = await this.client.set(lockkey, 'locked', { NX: true, EX: ttl }); // Lock expires in ttl seconds, Nx means set only if not exists
        return result === 'OK';
    }
    
    /**
     * Release a distributed lock
     */
    async releaseLock(key: string): Promise<void> {
        const lockkey = `lock:${key}`;
        await this.client.del(lockkey);
    }

    // ===============================================
    //  RATE LIMITING VIA REDIS
    // ===============================================

    async checkRateLimit(
        key: string, // unique identifier for user or action
        limit: number, // max number of requests allowed
        window: number // time window in seconds( ex: 60 requests allowed for 1 minute)
    ): Promise<boolean> {
        const rateLimitKey = `ratelimit:${key}`;// Create a unique key for the user or action being rate limited
        /**
         * increment count of the key
         * ex:
         * ratelimit:user-123 -> 1 (first request)
         * ratelimit:user-123 -> 2 (second request)
         */
        const current = await this.client.incr(rateLimitKey); 

        if (current === 1) {
            // If this is the first request, set an expiration time for the key
            await this.client.expire(rateLimitKey, window);
        }
        return current <= limit; // Return true if the current count is within the limit, false otherwise(means user is  blocked)
    }

}