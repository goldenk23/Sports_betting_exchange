import { Injectable, Inject, NotFoundException, BadRequestException, Logger, forwardRef } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { Order } from './entities/order.entity';
import { PlaceOrderDto } from './dto/place-order.dto';
import { MarketService } from '../market/market.service';
import { WalletService } from '../wallet/wallet.service';
import { TradeService } from '../trade/trade.service';
import { PositionService } from '../position/position.service';
import { MatchingEngine } from '../matching-engine/matching_engine';
import { MarketGateway } from '../gateway/market.gateway';
import { OrderStatus } from '../matching-engine/types';
import { TRADING_CONSTANTS } from '../common/constants';

@Injectable()
export class OrderService {
    private readonly logger = new Logger(OrderService.name);
    private readonly feePercentage: number;

    constructor(
        @InjectRepository(Order)
        private orderRepository: Repository<Order>,
        private marketService: MarketService,
        private walletService: WalletService,
        private tradeService: TradeService,
        private positionService: PositionService,
        @Inject('MATCHING_ENGINE') 
        private matchingEngine: MatchingEngine,
        @Inject(forwardRef(() => MarketGateway))
        private gateway: MarketGateway,
        private dataSource: DataSource,//used for transactions
        private configService: ConfigService,
    ){
        this.feePercentage = this.configService.get<number>('TRADING_FEE_PERCENTAGE') || TRADING_CONSTANTS.DEFAULT_FEE_PERCENTAGE;
    }

    /**
     * Place an order
     */

    async placeOrder(userId: string, placeOrderDto: PlaceOrderDto) {
        const { marketId, side, contractType, price, quantity } = placeOrderDto;
        this.logger.debug(`Placing order for user ${userId}: marketId=${marketId}, side=${side}, contractType=${contractType}, price=${price}, quantity=${quantity}`);

        // validate market is active
        const market = await this.marketService.findOne(marketId);
        if(market.status !== 'active') {
            throw new BadRequestException(`Market ${marketId} is not active`);
        }
        
        // check if market has expired
        if(new Date() > new Date(market.expirationDate)) {
            throw new BadRequestException(`Market ${marketId} has expired`);
        }
        
        // calculate required fund
        const requiredFund = side=='BUY'? price*quantity: (100-price)*quantity;

        // execute within a databse transaction to ensure atomicity(means either all operations succeed or none do)
        const result = await this.dataSource.transaction( async (manager) => {
            try{
                // lock the fund
                await this.walletService.lockFunds(userId, requiredFund,`order-pending`, manager);

                // create order record
                const order = this.orderRepository.create({
                    userId,
                    marketId,
                    side,
                    contractType,
                    price,
                    quantity,
                    filledQuantity: 0,
                    status: OrderStatus.PENDING,
                });
                await manager.save(order);
                 this.logger.debug(`Order created with ID ${order.id} for user ${userId}`);

                 // convert order to matching engine format
                 const matchingOrder = {
                    id: order.id,
                    userId: order.userId,
                    marketId: order.marketId,
                    side: order.side as any,
                    contractType: order.contractType as any,
                    price: order.price,
                    quantity: Number(order.quantity),
                    filledQuantity: order.filledQuantity,
                    status: OrderStatus.PENDING,
                    createdAt: order.createdAt,
                 } 

                 // Process the order through the matching engine
                 const matchResult = await this.matchingEngine.processOrder(matchingOrder);
                 this.logger.debug(`Matching engine processed order ${order.id} for user ${userId}. Trades executed: ${matchResult.trades.length}, Remaining order: ${matchResult.remainingOrder ? 'Yes' : 'No'}`);

                 // Real-time events are collected here and emitted only AFTER the
                 // transaction commits, so clients are never told about a trade that
                 // then rolls back.
                 const savedTrades: any[] = [];
                 const makerUpdates: { userId: string; order: any }[] = [];

                 // process each trade
                 for(const trade of matchResult.trades){
                    // save trade to database
                    const savedTrade = await this.tradeService.createTrade(manager, trade);
                    savedTrades.push(savedTrade);

                    //calculate trade amount feed
                    const tradeAmount = trade.price * trade.quantity;
                    const fee = tradeAmount * this.feePercentage ;
                    // settle trade (fund) between user and buyer
                    await this.walletService.settleTrade(
                        trade.buyerId,
                        trade.sellerId,
                        tradeAmount,
                        fee,
                        `trade-${savedTrade.id}`,
                        manager
                    );
                 
                    //update position for buyer
                    await this.positionService.updatePosition(
                        manager,
                        trade.buyerId,
                        trade.marketId,
                        trade.contractType,
                        trade.quantity,
                        trade.price,
                        'BUY'
                    );

                    //update position for seller
                    await this.positionService.updatePosition(
                        manager,
                        trade.sellerId,
                        trade.marketId,
                        trade.contractType,
                        trade.quantity,
                        trade.price,
                        'SELL'
                    );

                    // persist the resting (maker) order row.
                    // The incoming order is the taker; the maker is the other side of the trade.
                    // The engine fills the maker in memory only, so its DB row must be updated here.
                    const makerOrderId = trade.buyOrderId === order.id ? trade.sellOrderId : trade.buyOrderId;
                    const makerOrder = await manager.findOne(Order, { where: { id: makerOrderId } });
                    if (makerOrder) {
                        makerOrder.filledQuantity = Number(makerOrder.filledQuantity) + trade.quantity;
                        makerOrder.status =
                            makerOrder.filledQuantity >= makerOrder.quantity
                                ? OrderStatus.FILLED
                                : OrderStatus.PARTIAL;
                        await manager.save(makerOrder);
                        makerUpdates.push({ userId: makerOrder.userId, order: makerOrder });
                    }

                    // update market stats
                    await this.marketService.updateStatus(
                        trade.marketId,
                        trade.price,
                        trade.quantity
                    );
                    this.logger.log(`Trade executed and processed for trade ID ${savedTrade.id} between buyer ${trade.buyerId} and seller ${trade.sellerId}`);
                }

                    // update order status. The engine fills a *copy* of the order, not the
                    // input object, so the authoritative fill state is on matchResult:
                    // remainingOrder is null when the taker is fully filled, otherwise it
                    // carries the up-to-date filledQuantity/status.
                    if (matchResult.remainingOrder) {
                        order.filledQuantity = Number(matchResult.remainingOrder.filledQuantity);
                        order.status = matchResult.remainingOrder.status;
                    } else {
                        order.filledQuantity = Number(order.quantity);
                        order.status = OrderStatus.FILLED;
                    }

                    await manager.save(order);

                    // if order not fully filled, funds remains locked, they will be unlocked when the order is canceled or filled completely

                    this.logger.log(
                        `Order ${order.id} for user ${userId} processed. Status: ${order.status}, Filled Quantity: ${order.filledQuantity}/${order.quantity}`
                    );
                    return {
                        order,
                        trades: matchResult.trades,
                        savedTrades,
                        makerUpdates,
                    };

            } catch (err) {
                const error = err as Error;
                this.logger.error(`Order placement failed: ${error.message}`, error.stack);
                throw error;
            }
        });

        // ---- POST-COMMIT: broadcast real-time updates over WebSocket ----
        // The matching engine is in-memory, so its snapshot is up to date here.
        const orderBook = this.matchingEngine.getOrderBook(marketId);
        this.gateway.emitOrderBook(marketId, orderBook);
        for (const savedTrade of result.savedTrades) {
            this.gateway.emitTrade(marketId, savedTrade);
        }
        // tell the taker how their order ended up
        const takerType =
            result.order.status === OrderStatus.FILLED ? 'filled'
            : result.order.status === OrderStatus.PARTIAL ? 'partial'
            : 'new';
        this.gateway.emitOrderUpdate(userId, takerType, result.order);
        // tell each maker their resting order changed
        for (const m of result.makerUpdates) {
            this.gateway.emitOrderUpdate(
                m.userId,
                m.order.status === OrderStatus.FILLED ? 'filled' : 'partial',
                m.order,
            );
        }

        return { order: result.order, trades: result.trades };
    }

    /**
     * cancle an order
     */
    async cancleOrder(userId: string, orderId: string): Promise<Order> {
        this.logger.log(`Cancelling order ${orderId} for user ${userId}`);

        const order = await this.dataSource.transaction( async (manager) => {// datasource transaction ensures all operations inside either succeed or fail together, maintaining data integrity
            const order = await manager.findOne(Order, {
                where: { id: orderId, userId },
                lock: { mode: 'pessimistic_write' }, // lock the row for update
            })

            if(!order) {
                throw new NotFoundException(`Order with id ${orderId} not found for user ${userId}`);
            }
            if(order.status === OrderStatus.FILLED || order.status === OrderStatus.CANCELLED) {
                throw new BadRequestException(`Order with id ${orderId} is already ${order.status} and cannot be canceled`);
            }

            // Remove from matching engine order book
            await this.matchingEngine.cancelOrder(order.marketId, order.id);

            // caculate unfilled amount

            const unfilledQuantity = order.quantity - order.filledQuantity;
            const unlockedAmount =
                order.side === 'BUY' ? unfilledQuantity * Number(order.price): unfilledQuantity * (100 - Number(order.price));

            // Unlock the funds
            if(unlockedAmount > 0){
                await this.walletService.unlockFunds(userId, unlockedAmount, `order-cancel-${orderId}`, manager);
            }
            // Update order status
            order.status = OrderStatus.CANCELLED;
            await manager.save(order);
            this.logger.log(`Order cancelled: ${orderId}`);
            return order;
        });

        // ---- POST-COMMIT: broadcast updated book + notify the owner ----
        const orderBook = this.matchingEngine.getOrderBook(order.marketId);
        this.gateway.emitOrderBook(order.marketId, orderBook);
        this.gateway.emitOrderUpdate(userId, 'cancelled', order);
        return order;
    }

    /**
     * Find users orders
     */
    async findUserOrders(userId: string, marketId?: string): Promise<Order[]> {
        const where: any = {userId};
        if(marketId) {
            where.marketId = marketId;
        }
        return await this.orderRepository.find({
            where,
            relations: { market: true },
            order: { createdAt: 'DESC' },
            take: 100,
        });
    }
    /**
     * Find order by ID
     */
    async findOne(id: string): Promise<Order> {
        const order = await this.orderRepository.findOne({ 
        where: { id },
        relations: { market: true },
        });
        
        if (!order) {
        throw new NotFoundException('Order not found');
        }
        
        return order;
    }

    /**
     * Get order book for a market
     */
    getOrderBook(marketId: string, contractType?: string) {
        return this.matchingEngine.getOrderBook(marketId, contractType as any);
    }

}