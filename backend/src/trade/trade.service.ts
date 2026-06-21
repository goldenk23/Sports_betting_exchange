import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, EntityManager } from 'typeorm';
import { Trade } from './entities/trade.entities';

@Injectable()
export class TradeService {
    constructor(
        // @InjectRepository(Trade) tells NestJS: "give me the repository connected to the trades table"
        // Repository<Trade> is a pre-built helper with methods like .create(), .save(), .find(), .delete()
        // that translate our method calls into SQL queries automatically.
        // We never open database connections manually — TypeORM handles connection pooling behind the scenes.
        @InjectRepository(Trade)
        private tradeRepository: Repository<Trade>,
    ) {}

    /**
     * Creates a Trade record in the database (called when a buy and sell order are matched)
     */
    async createTrade(manager: EntityManager, tradeData: any): Promise<Trade> {
        // .create() builds a Trade entity object in memory — does NOT hit the database yet
        const trade = manager.create(Trade, {
            marketId: tradeData.marketId,
            buyOrderId: tradeData.buyOrderId,
            sellOrderId: tradeData.sellOrderId,
            buyerId: tradeData.buyerId,
            sellerId: tradeData.sellerId,
            contractType: tradeData.contractType,
            price: tradeData.price,
            quantity: tradeData.quantity,
        });
        // .save() executes the actual INSERT INTO trades (...) SQL query
        // and returns the saved entity with generated fields (id, createdAt, etc.)
        return manager.save(Trade, trade);
    }
    /**
     * find trades for a market
     */
    async findTradesByMarket(marketId: string, limit: number=50): Promise<Trade[]> {
        return await this.tradeRepository.find({
            where: { marketId },
            order: { createdAt: 'DESC' }, // Sort by newest trades first
            take: limit
        });
    }

    /**
     * find trades for a user
     */
    async findTradesByUser(userId: string, limit: number=50): Promise<Trade[]> {
        return await this.tradeRepository
        .createQueryBuilder('trade')
        .where('trade.buyerId = :userId OR trade.sellerId = :userId', { userId })
        .orderBy('trade.createdAt', 'DESC')
        .take(limit)
        .getMany();
    }
}