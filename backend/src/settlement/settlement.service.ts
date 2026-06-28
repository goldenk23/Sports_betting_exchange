import { Injectable, NotFoundException, BadRequestException, Logger, Inject, forwardRef } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, EntityManager } from 'typeorm';
import { Settlement } from './entities/settlement.entity';
import { MarketService } from '../market/market.service';
import { PositionService } from '../position/position.service';
import { WalletService } from '../wallet/wallet.service';
import { MatchingEngine } from '../matching-engine/matching_engine';
import { Position } from '../position/entities/position.entity';
import { Order } from '../order/entities/order.entity';
import { Wallet } from '../wallet/entities/wallet.entity';
import { Transaction } from '../wallet/entities/transaction.entity';
import { TRANSACTION_TYPES, ORDER_STATUS } from '../common/constants';

@Injectable()
export class SettlementService {
    private readonly logger = new Logger(SettlementService.name);


    constructor(
        @InjectRepository(Settlement)
        private settlementRepository: Repository<Settlement>,
        @InjectRepository(Position)
        private positionRepository: Repository<Position>,
        @InjectRepository(Order)
        private orderRepository: Repository<Order>,
        @Inject(forwardRef(() => MarketService))
        private marketService: MarketService,
        private positionService: PositionService,
        private walletService: WalletService,
        @Inject('MATCHING_ENGINE')
        private matchingEngine: MatchingEngine,
        private dataSource: DataSource,
    ) { }

    /**
     * cancel all pending orders for a market and unlock the funds for those orders
     */

    private async cancelPendingOrders(manager: EntityManager, marketId: string): Promise<void> {
        const pendingOrders = await manager.find(Order, { where: { marketId, status: ORDER_STATUS.PENDING } });
        this.logger.log(`Cancelling ${pendingOrders.length} pending orders`);

        for (const order of pendingOrders) {
            // calculate locked amount for the order
            const unfilledQuantity = order.quantity - order.filledQuantity;
            const lockedAmount = order.side === 'BUY' ? unfilledQuantity * Number(order.price) : unfilledQuantity * Number(100 - order.price);

            // unlock funds for the order
            if (lockedAmount > 0) {
                await this.walletService.unlockFunds(order.userId, lockedAmount, order.id, manager);
            }
            // update orderstatus to expired
            order.status = ORDER_STATUS.EXPIRED;
            await manager.save(order);
        }

        // Also handle partial orders
        const partiallyFilledOrders = await manager.find(Order, { where: { marketId, status: ORDER_STATUS.PARTIAL, }, });

        for (const order of partiallyFilledOrders) {
            const unfilledQuantity = order.quantity - order.filledQuantity;
            const lockedAmount = order.side === 'BUY' ? unfilledQuantity * Number(order.price) : unfilledQuantity * Number(100 - order.price);
            if (lockedAmount > 0) {
                await this.walletService.unlockFunds(order.userId, lockedAmount, order.id, manager);
            }
            // update orderstatus to expired
            order.status = ORDER_STATUS.EXPIRED;
            await manager.save(order);
        }
    }


    /**
    * Credit payout to user's wallet
    */
    private async creditPayout(
        manager: any,
        userId: string,
        amount: number,
        marketId: string,
    ): Promise<void> {
        const wallet = await manager.findOne(Wallet, {
            where: { userId },
            lock: { mode: 'pessimistic_write' },
        });

        if (!wallet) {
            throw new NotFoundException(`Wallet not found for user ${userId}`);
        }

        const balanceBefore = Number(wallet.balance);
        wallet.balance = balanceBefore + amount;

        await manager.save(wallet);

        // Create transaction record
        const transaction = manager.create(Transaction, {
            userId,
            type: TRANSACTION_TYPES.MARKET_SETTLEMENT,
            amount,
            balanceBefore,
            balanceAfter: Number(wallet.balance),
            referenceId: marketId,
            metadata: { settlementPayout: true },
        });

        await manager.save(transaction);

        this.logger.debug(`Credited ₹${amount} to user ${userId} for market settlement`);
    }

    /**
     *  settle a market after resolution( resolution is the outcome of the market, which is a boolean value indicating whether the market resolved to true or false)
     */
    async settleMarket(marketId: string, resolution: boolean): Promise<Settlement> {
        this.logger.log(`Starting settlement for market ${marketId}, resolution: ${resolution ? 'YES' : 'NO'}`);

        // check if already settled
        const existingSettlement = await this.settlementRepository.findOne({ where: { marketId } });
        if (existingSettlement) {
            throw new BadRequestException('Market already settled');
        }

        // Get market
        const market = await this.marketService.findOne(marketId);
        if (market.status !== 'resolved') {
            throw new BadRequestException('Market must be resolved before settlement');
        }

        return this.dataSource.transaction(async (manager) => {// manager is used to ensure that all database operations within this block are executed as a single transaction. If any operation fails, all changes will be rolled back to maintain data integrity.

            //cancel all pending  and partial orders and unlock the funds for those orders
            await this.cancelPendingOrders(manager, marketId);

            // Get all positions for the market
            const positions = await manager.find(Position, {
                where: { marketId },
                lock: { mode: 'pessimistic_write' },
            });
            this.logger.log(`Found ${positions.length} positions to settle`);

            let totalPayout = 0;
            let settledCount = 0;
            //settle each position
            for (const position of positions) {
                if (position.quantity === 0) continue; // skip already settled positions(quantity of position physically represents the number of bets placed on the position, so if it's 0, it means the position has already been settled)

                const payout = await this.positionService.settlePosition(
                    manager,
                    position.userId,
                    marketId,
                    position.contractType,
                    resolution,
                );
                if (payout > 0) {
                    await this.creditPayout(manager, position.userId, payout, marketId);
                    totalPayout += payout;
                    settledCount++;
                }
            }

            // create settlement record
            const settlement = manager.create(Settlement, {
                marketId,
                resolution,
                totalPositions: positions.length,
                totalPayout,
                metadata: {
                    totalPositionsProcessed: positions.length,
                    settledAt: new Date(),
                },
            });
            await manager.save(settlement);

            // clear the order book for the market
            this.matchingEngine.clearOrderBook(marketId);
            this.matchingEngine.cleanupMarket(marketId);

            this.logger.log(`Settlement completed for market ${marketId}. Total payout: ₹${totalPayout}, Settled positions: ${settledCount}/${positions.length}`);
            return settlement;
        });
    }

    /**
  * Get settlement for a market
  */
    async getSettlement(marketId: string): Promise<Settlement> {
        const settlement = await this.settlementRepository.findOne({
            where: { marketId },
            relations: { market: true },
        });

        if (!settlement) {
            throw new NotFoundException('Settlement not found');
        }

        return settlement;
    }

    /**
     * Get all settlements
     */
    async getAllSettlements(limit: number = 50): Promise<Settlement[]> {
        return await this.settlementRepository.find({
            relations: { market: true },
            order: { createdAt: 'DESC' },
            take: limit,
        });
    }
}