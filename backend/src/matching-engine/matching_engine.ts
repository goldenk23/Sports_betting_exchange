import {Injectable} from '@nestjs/common';
import {OrderBook} from './order-book';
import {Order, Trade, MatchResult, OrderStatus, ContractType} from './types';
import {v4 as uuidv4} from 'uuid';

/**
 * matching engine maintains order books for each market and execute trades.
 */
@Injectable()
export class MatchingEngine {
    // map: MarketId -> contractType ->OrderBook
    private orderBooks: Map<string, Map<ContractType, OrderBook>> = new Map();
    // Mutex locks per market to prevent race condition
    private marketLocks: Map<string, Promise<void>> = new Map();
    private marketLockResolver: Map<string, () => void> = new Map();

    // Track order book persistence for crash recovery

    private persistenceEnabled: boolean = false;
    private persistenceCallback?: (marketId: string, orderBook: any) => Promise<void>;

    /**
     * ->Aquire lock for a market using proper queue based locking.
     * ->Eliminate race condition from busy-wait loop, each caller gets added to queue and wait for their turn
     */
    private async acquireLock(marketId: string): Promise<void> {
        // If there is an existing lock, wait for it
        const existingLock  = this.marketLocks.get(marketId);
        if (existingLock) {
            await existingLock;// pause executiona and wait for that promise to resolve
            // now recursively call for waiting promises to resolve
            return this.acquireLock(marketId);
        }


        // No existing lock, create a new one and store both promise and its resolver
        let resolver: () => void;// resolver function to release the lock(currently  empty)

        /**
         *  new promis() creates THREE things internally:
         * |->A promise object(the lock itself)
         * |->A state: PENDING
         * |->A resolve function(the unlock key to release the lock)
         */

        const lockPromise = new Promise<void>((resolve) => {
            /**
             * This 'resolve' is THE KEY
             * it's a special function that can change the promise state(PENDING -> RESOLVED)
             */
            resolver = resolve; // Save it for later use when we want to release the lock
            });
            
            // map: marketId  to it's lockpromise and resolver
        this.marketLocks.set(marketId, lockPromise);
        this.marketLockResolver.set(marketId, resolver!);
    }

    /**
     * Release lock for a market by resolving the promise, allowing next waiting caller to proceed
     */
    private releaseLock(marketId: string): void {
        const resolver = this.marketLockResolver.get(marketId);
        if(resolver){
            resolver(); // This will resolve the promise and allow the next waiting caller to acquire the lock
        }
        this.marketLocks.delete(marketId);
        this.marketLockResolver.delete(marketId);
    }

    /**
     * get or create order book or given market and ContracType
     */

    private getOrCreateOrderBook(
        marketId: string,
        contractType: ContractType,
    ): OrderBook {
        if(!this.orderBooks.has(marketId)){
            this.orderBooks.set(marketId, new Map());
        }
        const marketBooks = this.orderBooks.get(marketId)!;
        if(!marketBooks.has(contractType)){
            marketBooks.set(contractType, new OrderBook(marketId, contractType));
        }
        return marketBooks.get(contractType)!;
    }

    private findMatchingOrder(orderBook: OrderBook, order: Order): Order | null {
        if(order.side === 'BUY'){
            const bestAsk = orderBook.getBestAsk();
            if(bestAsk && bestAsk.price <= order.price){
                return bestAsk;
            }
        }else{
            const bestBid = orderBook.getBestBid();
            if(bestBid && bestBid.price >= order.price){
                return bestBid;
            }
        }
        return null;
    }

    /**
     * Create trade from two matching orders
     */
    private createTrade(
        takerOrder: Order,
        makerOrder: Order,
        quantity: number,
    ): Trade {
        const tradePrice = makerOrder.price; // Price is determined by the maker order

        const isTakerBuyer = takerOrder.side === 'BUY';
        return {
            id: uuidv4(),
            marketId: takerOrder.marketId,// takerOrder because they are the one init`iating the trade, and we want to record the marketId from their perspective
            buyOrderId: isTakerBuyer ? takerOrder.id : makerOrder.id,
            sellOrderId: isTakerBuyer ? makerOrder.id : takerOrder.id,
            buyerId: isTakerBuyer ? takerOrder.userId : makerOrder.userId,
            sellerId: isTakerBuyer ? makerOrder.userId : takerOrder.userId,
            contractType: takerOrder.contractType,
            price: tradePrice,
            quantity,
            timestamp: new Date(),

        };
    }
    async processOrder(order: Order): Promise<MatchResult>{
        // we need to aquire lock for the market to(which means waiting for any ongoing process to finish)
        await this.acquireLock(order.marketId);
        try{
            const trades: Trade[]=[];
            let remainingOrder: Order | null = {...order};// make a copy of the order to modify its filled quantity and status without affecting the original order object
            const orderBook = this.getOrCreateOrderBook(order.marketId, order.contractType);

            let remainingQuantity = order.quantity- order.filledQuantity;

            // try to match
            while(remainingQuantity > 0){
                const matchingOrder = this.findMatchingOrder(orderBook, order);
                if(!matchingOrder){
                    break;
                }
                const tradeQuantity = Math.min(remainingQuantity,matchingOrder.quantity-matchingOrder.filledQuantity);
                
                const trade = this.createTrade(order, matchingOrder, tradeQuantity);
                trades.push(trade);

                // update
                remainingQuantity -= tradeQuantity;
                remainingOrder.filledQuantity += tradeQuantity;
                matchingOrder.filledQuantity += tradeQuantity;
                if(matchingOrder.filledQuantity >= matchingOrder.quantity){
                    matchingOrder.status = OrderStatus.FILLED;
                    orderBook.removeOrder(matchingOrder.id);
                }else{
                    matchingOrder.status = OrderStatus.PARTIAL;
                    orderBook.updateOrder(matchingOrder.id,{
                        filledQuantity: matchingOrder.filledQuantity,
                        status: matchingOrder.status,
                    });
                }
            }
            // update remaining order status
            if(remainingOrder.filledQuantity >= remainingOrder.quantity){
                remainingOrder.status = OrderStatus.FILLED;
                remainingOrder = null;
            } else if(remainingOrder.filledQuantity > 0){
                remainingOrder.status = OrderStatus.PARTIAL;
                orderBook.addOrder(remainingOrder);
            }else{
                // no fills add to the order book
                orderBook.addOrder(remainingOrder);
            }
            return {trades, remainingOrder};
        }finally{
            this.releaseLock(order.marketId);
        }
    }

    cancelOrder(marketId: string, orderId: string): boolean {
        const marketBooks = this.orderBooks.get(marketId);
        if(!marketBooks){
            return false;
        }
        for(const orderBook of marketBooks.values()){
            const removed = orderBook.removeOrder(orderId);
            if(removed){
                return true;
            }
        }
        return false;
    }

    /**
     * Get order book for a market
     */
    getOrderBook(marketId: string, contractType?: ContractType): any {
        const orderBooks = this.orderBooks.get(marketId);
        if (!orderBooks) {
        return { YES: { bids: [], asks: [] }, NO: { bids: [], asks: [] } };
        }

        if (contractType) {
        const orderBook = orderBooks.get(contractType);
        return orderBook ? orderBook.getSnapshot() : { bids: [], asks: [] };
        }

        // Return both YES and NO order books
        return {
        YES: orderBooks.get('YES' as ContractType)?.getSnapshot() || { bids: [], asks: [] },
        NO: orderBooks.get('NO' as ContractType)?.getSnapshot() || { bids: [], asks: [] },
        };
    }

    /**
     * clear order book for a market used during settelement
     */
    clearOrderBook(marketId: string): void {
        const marketBooks = this.orderBooks.get(marketId);
        if(marketBooks){
            for(const orderBook of marketBooks.values()){
                orderBook.clear();
            }
        }
    }
    /**
     * Cleanup order books for resolved market (prevent memory leaks)
     */
    cleanupMarket(marketId: string) {
        this.orderBooks.delete(marketId);
        this.marketLocks.delete(marketId);
    }
    /**
     * Get all active markets
     */
    getActiveMarkets(): string[] {
        return Array.from(this.orderBooks.keys());
    }

    /**
     * Enable order book persistence for crash recovery
     */
    enablePersistence(callback: (marketId: string, orderBook: any) => Promise<void>): void {
        this.persistenceEnabled = true;
        this.persistenceCallback = callback;
    }
    /**
     * persist order book to external storage
     */
    private async persistOrderBook(marketId: string): Promise<void>{
        if(this.persistenceEnabled && this.persistenceCallback){
            const orderBook = this.getOrderBook(marketId);
            await this.persistenceCallback(marketId, orderBook);
        }
    }
    async restoreOrderBook(persistedData: Map<string, any>): Promise<void> {
        for(const [marketId, data] of persistedData.entries()){
            if(data.YES) {
                const yesBook = this.getOrCreateOrderBook(marketId, 'YES' as ContractType);
                for(const order of [...data.YES.bids, ...data.YES.asks]){
                    yesBook.addOrder(order);
                }
            }
            if(data.NO) {
                const noBook = this.getOrCreateOrderBook(marketId, 'NO' as ContractType);
                for(const order of [...data.NO.bids, ...data.NO.asks]){
                    noBook.addOrder(order);
                }
            }
        }
    }



}