import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, EntityManager } from 'typeorm';
import { Position } from './entities/position.entity';
import { TRADING_CONSTANTS } from '../common/constants';

@Injectable()
export class PositionService {
    private readonly logger = new Logger(PositionService.name);//tells  which serivce created the log message, making it easier to trace logs back to their source. Also debugging becomes easier when you have multiple services.

    constructor(
        @InjectRepository(Position)
        private positionRepository: Repository<Position>,
    ) {}

    /**
     * Updates a user's position based on a new trade.
     * called within a transaction after a trade is executed to update the buyer's and seller's positions.
     */
    async updatePosition(
        manager: EntityManager,
        userId: string,
        marketId: string,
        contractType: string,
        quantity: number,
        price: number,
        side: string, 
    ): Promise<void> {
        // find or create position
        let position = await manager.findOne(Position, {
            where: { userId, marketId, contractType },
            lock: { mode: 'pessimistic_write' }, // lock the row for update to prevent race conditions
        });

        if(!position) {
            position = manager.create(Position, {
                userId,
                marketId,
                contractType,
                quantity: 0,
                averageEntryPrice: 0,
                totalCost: 0,
                realizedPnl: 0,
            });
        }
        const tradeCost = quantity * price;

        if(side === 'BUY'){
            // Buying Increases position
            const newQuantity = position.quantity + quantity;
            const newTotalCost = position.totalCost + tradeCost;
            const newAverageEntryPrice = newQuantity>0 ?newTotalCost / newQuantity:0;

            position.quantity = newQuantity;
            position.totalCost = newTotalCost;
            position.averageEntryPrice = newAverageEntryPrice;
            
            this.logger.debug(
                `Updated position for user ${userId} in market ${marketId} after BUY: quantity=${position.quantity}, averageEntryPrice=${position.averageEntryPrice}, totalCost=${position.totalCost}`
            )
        }else{
            // Selling Decreases position or create a short position because we allow negative positions
            if(position.quantity >= quantity){
                // Selling from a long position
                const avgCost = Number(position.averageEntryPrice)
                const realizedPnl = (price - avgCost) * quantity;//profit or loss from the sale
                position.quantity -= quantity;
                position.totalCost = Math.max(0, position.totalCost - (avgCost * quantity));//reduce the total cost by the cost of the sold quantity
                position.realizedPnl = Number(position.realizedPnl) + realizedPnl;//update the realized PnL with the profit/loss from this sale
                if(position.quantity > 0){
                    position.averageEntryPrice = position.totalCost / position.quantity;
                }else {
                    position.averageEntryPrice = 0;
                    position.totalCost = 0;
                }

                this.logger.debug(
                    `Updated position for user ${userId} in market ${marketId} after SELL: quantity=${position.quantity}, averageEntryPrice=${position.averageEntryPrice}, totalCost=${position.totalCost}, realizedPnl=${position.realizedPnl}`
                )
            }else{
                // trying to sell more than owned, create a short position
                throw new Error(`Cannot sell ${quantity} contracts when only ${position.quantity} are available. Short selling is not supported in this implementation.`);
            }
        }
        await manager.save(Position, position);
    }
    /**
     * Get user's positions
     */
    async getUserPositions(userId: string): Promise<Position[]> {
        return await this.positionRepository.find({ 
            where: { userId } ,
            relations: { market: true },
            order: { createdAt: 'DESC' },
        });
    }

    /***
     * Get position for a specific market 
     */
    async getUserPositionForMarket(userId: string, marketId: string): Promise<Position []> {
        return await this.positionRepository.find({
            where: { userId, marketId },
            relations: { market: true },
        });
    }

    /**
     * Calculate unrealized PnL for a position
     */
    async calculateUnrealizedPnl(position: Position, currentPrice: number): Promise<number> {
        if(position.quantity === 0) {
            return 0;
        }
        const currentValue = position.quantity * currentPrice;
        const unrealizedPnl = currentValue - Number(position.totalCost);
        return unrealizedPnl;
    }

    /**
     * settle positions after market resolution Called by settlement service
     */

    async settlePosition(
        manager: EntityManager,
        userId: string,
        marketId: string,
        contractType: string,
        resolution: boolean,
    ): Promise<number> {
        const position = await manager.findOne(Position, {
            where: { userId, marketId, contractType },
            lock: { mode: 'pessimistic_write' }, // lock the row for update to prevent
        })
        if(!position || position.quantity === 0){
            return 0;
        }
        let payout=0;

        // if user holds winning contracts
        if(
            (contractType === 'YES' && resolution === true) ||
            (contractType === 'NO' && resolution === false) 
        ) {
            payout = position.quantity * TRADING_CONSTANTS.CONTRACT_PAYOUT;// each contract pays out a fixed amount if it resolves in favor of the holder, it is like this because the payout is predetermined and not dependent on the price at which the contract was bought. This ensures that the payout is consistent and predictable for all participants in the market.
        }

        // calculate final profit and loss
        const finalpnl = payout - Number(position.totalCost);// the formula is like this as the total cost is the amount spent to acquire the position(or total money it has spent to acquire the position), and the payout is the amount received from the market resolution. The difference gives the net profit or loss.
        position.realizedPnl = Number(position.realizedPnl) + finalpnl;
        position.quantity = 0;// after settlement, the position is closed, so the quantity is set to zero
        position.totalCost = 0;
        position.averageEntryPrice = 0;

        await manager.save(Position, position);
        this.logger.log(
            `Settled position for user ${userId} in market ${marketId} with contract type ${contractType}. Final PnL: ${finalpnl}`
        );
        return payout;// return the payout to the user, which can be used to update their account balance or for further processing
    }
}