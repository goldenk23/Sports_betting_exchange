import {
    Injectable,
    Logger,
    NotFoundException,
    BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, EntityManager } from 'typeorm';
import { Wallet } from './entities/wallet.entity';
import { Transaction } from './entities/transaction.entity';
import { TRANSACTION_TYPES } from '../common/constants';

@Injectable()
export class WalletService {
    private readonly logger = new Logger(WalletService.name);//logger for debugging and monitoring

    constructor(
        @InjectRepository(Wallet)
        private walletRepository: Repository<Wallet>,//inject Wallet repository for database operations related to wallet
        @InjectRepository(Transaction)
        private transactionRepository: Repository<Transaction>,//inject Transaction repository for database operations related to transactions
    ) { }

    async getWallet(userId: string): Promise<Wallet> {
        const wallet = await this.walletRepository.findOne({ where: { userId } });
        if (!wallet) {
            throw new NotFoundException('Wallet not found');
        }
        return wallet;
    }

    async getTransactions(
        userId: string,
        limit: number = 50,
    ): Promise<Transaction[]> {
        return this.transactionRepository.find({
            where: { userId },
            order: { createdAt: 'DESC' as const },
            take: limit,
        });
    }

    async deposit(userId: string, amount: number): Promise<Wallet> {
        if (amount <= 0) {
            throw new BadRequestException('Deposit amount must be greater than zero');
        }
        return await this.walletRepository.manager.transaction(async (transactionalEntityManager: EntityManager) => {
            const wallet = await transactionalEntityManager.findOne(Wallet,
                {
                    where: { userId },
                    lock: { mode: 'pessimistic_write' }, // Lock the wallet row  for update (no other transaction of this wallet can proceed until this transaction is complete)
                });

            if (!wallet) {
                throw new NotFoundException('Wallet not found');
            }
            const balannceBefore = Number(wallet.balance);
            const balanceAfter = balannceBefore + amount;

            wallet.balance = balanceAfter;
            await transactionalEntityManager.save(wallet);

            const transaction = transactionalEntityManager.create(Transaction, {
                userId,
                type: TRANSACTION_TYPES.DEPOSIT,
                amount,
                balanceBefore: balannceBefore,
                balanceAfter,
                referenceId: null,
                metadata: { method: 'bank_transfer' }
            });
            await transactionalEntityManager.save(transaction);
            this.logger.log(`Deposit of ₹${amount} successful for user ${userId}. New balance: ₹${balanceAfter}`);//log deposit event
            return wallet;
        });
    }

    async withdraw(userId: string, amount: number): Promise<Wallet> {
        if (amount <= 0) {
            throw new BadRequestException('Withdrawal amount must be greater than zero');
        }
        return await this.walletRepository.manager.transaction(async (transactionalEntityManager: EntityManager) => {
            const wallet = await transactionalEntityManager.findOne(Wallet, {
                where: { userId },
                lock: { mode: 'pessimistic_write' }, // Lock the wallet row for update (no other transaction of this wallet can proceed until this transaction is complete)
            });
            if (!wallet) {
                throw new NotFoundException('Wallet not found');
            }
            if (Number(wallet.balance) < amount) {
                throw new BadRequestException('Insufficient balance');
            }
            const balanceBefore = Number(wallet.balance);
            const balanceAfter = balanceBefore - amount;
            wallet.balance = balanceAfter;
            await transactionalEntityManager.save(wallet);
            const transaction = transactionalEntityManager.create(Transaction, {
                userId,
                type: TRANSACTION_TYPES.WITHDRAWAL,
                amount,
                balanceBefore,
                balanceAfter,
                referenceId: null,
                metadata: { method: 'bank_transfer' }
            });
            await transactionalEntityManager.save(transaction);
            this.logger.log(`Withdrawal of ₹${amount} successful for user ${userId}. New balance: ₹${balanceAfter}`);//log withdrawal event
            return wallet;
        });
    }


    /**
     * Lock funds for an order: This method is called when a user places an order. It checks if the user has sufficient available balance, then moves the specified amount from the available balance to the locked balance. This ensures that the funds are reserved for the order and cannot be used for other transactions until the order is executed or cancelled.
     * 
     * 
     * This function can optionally receive an EntityManager.
    *
    * If a manager is passed:
    *   -> it joins the transaction that is already running
    *   -> useful when this function is part of a bigger workflow
    *      like order placement, payment processing, etc.
    *
    * If no manager is passed:
    *   -> the function creates and manages its own transaction
    *   -> works independently
    *
    *
    * Simple interpretation:
    * ----------------------------------------------------
    * "Use the caller's transaction if one already exists.
    * Otherwise, create a new transaction yourself."
     */

    async lockFunds(
        userId: string,
        amount: number,
        refrenceId: string,
        manager?: EntityManager,
    ): Promise<void> {
        if (amount <= 0) {
            throw new BadRequestException('Amount to lock must be greater than zero');
        }

        const execute = async (transactionalEntityManager: EntityManager) => {
            const wallet = await transactionalEntityManager.findOne(Wallet, {
                where: { userId },
                lock: { mode: 'pessimistic_write' }, // Lock the wallet row for update (no other transaction of this wallet can proceed until this transaction is complete)
            });
            if (!wallet) {
                throw new NotFoundException('Wallet not found');
            }

            const availableBalance = Number(wallet.balance);
            if (availableBalance < amount) {
                throw new BadRequestException('Insufficient available balance to lock funds');
            }
            const balanceBefore = availableBalance;
            const balanceAfter = availableBalance - amount;
            wallet.balance = balanceAfter;
            wallet.lockedBalance = Number(wallet.lockedBalance) + amount;

            await transactionalEntityManager.save(wallet);
            const transaction = transactionalEntityManager.create(Transaction, {
                userId,
                type: TRANSACTION_TYPES.ORDER_LOCK,
                amount: -amount, // Negative amount to indicate deduction from available balance
                balanceBefore,
                balanceAfter,
                referenceId: refrenceId,
                metadata: { reason: 'Locking funds for order placement' },
            });
            await transactionalEntityManager.save(transaction);
            this.logger.log(`Locking ₹${amount} for user ${userId} with reference ID ${refrenceId}. Available balance before: ₹${balanceBefore}, after: ₹${balanceAfter}`);//log fund locking event
        };
        if (manager) {
            await execute(manager);
        } else {
            await this.walletRepository.manager.transaction(execute);
        }
    }

    /**
     * unlockFunds: This method is called when an order is cancelled or expires. It moves the specified amount from the locked balance back to the available balance, making the funds available for other transactions again.
     */

    async unlockFunds(
        userId: string,
        amount: number,
        referenceId: string,
        manager?: EntityManager,
    ): Promise<void> {
        if (amount <= 0) {
            throw new BadRequestException('Amount to unlock must be greater than zero');
        }
        const execute = async (transactionalEntityManager: EntityManager) => {
            const wallet = await transactionalEntityManager.findOne(Wallet, {
                where: { userId },
                lock: { mode: 'pessimistic_write' }, // Lock the wallet row for update (no other transaction of this wallet can proceed until this transaction is complete)
            });

            if (!wallet) {
                throw new NotFoundException('Wallet not found');
            }
            const lockedBalance = Number(wallet.lockedBalance);
            if (lockedBalance < amount) {
                throw new BadRequestException('Insufficient locked balance to unlock funds');
            }
            const balanceBefore = Number(wallet.balance);
            wallet.lockedBalance = lockedBalance - amount;
            wallet.balance = balanceBefore + amount;
            const balanceAfter = wallet.balance;
            await transactionalEntityManager.save(wallet);
            const transaction = transactionalEntityManager.create(Transaction, {
                userId,
                type: TRANSACTION_TYPES.ORDER_UNLOCK,
                amount,
                balanceBefore,
                balanceAfter,
                referenceId,
                metadata: { reason: 'Unlocking funds for order cancellation/expiration' },
            });
            await transactionalEntityManager.save(transaction);
            this.logger.log(`Unlocking ₹${amount} for user ${userId} with reference ID ${referenceId}. Available balance before: ₹${balanceBefore}, after: ₹${balanceAfter}`);//log fund unlocking event
        };
        if (manager) {
            await execute(manager);
        } else {
            await this.walletRepository.manager.transaction(execute);
        }
    }

    // ===============================================================================================================
    // SETETLEMENT METHODS (to be implemented in future for handling trade settlements, market settlements, fees, etc.)
    // ================================================================================================================

    /**
     * Settle an executed trade between buyer and seller.
     * MUST be called inside an existing transaction.
     *
     * Settlement flow:
     *   Buyer  : lockedBalance -= tradeAmount
     *            (balance was already decremented when funds were locked)
     *   Seller: balance  += (tradeAmount - fee)
     *            (seller receives proceeds minus platform fee)
     *
     * Wallets are locked in ascending userId order to prevent deadlocks
     * when two concurrent trades share the same participants.
     */

    async settleTrade(
        buyerId: string,
        sellerId: string,
        tradeAmount: number,
        feeAmount: number,
        tradeId: string,
        manager: EntityManager,
    ): Promise<void> {
        /**
     * Sort user IDs to enforce a deterministic resource locking order.
     * 
     * Why?
     * Concurrent transactions involving the same two wallets (e.g., A and B)
     * must acquire database locks in a globally consistent order to prevent deadlocks.
     * 
     * Deadlock Scenario (Without Sorting):
     *   Tx1 (A -> B): Locks Wallet A, then attempts to lock Wallet B.
     *   Tx2 (B -> A): Locks Wallet B, then attempts to lock Wallet A.
     *   
     *   Timeline:
     *     1. Tx1 acquires lock on A.
     *     2. Tx2 acquires lock on B.
     *     3. Tx1 blocks waiting for B (held by Tx2).
     *     4. Tx2 blocks waiting for A (held by Tx1).
     *     Result: Circular Wait (Deadlock).
     * 
     * Solution (With Sorting):
     *   Sorting IDs lexicographically (e.g., A < B) forces all transactions
     *   to request locks in the same order (always A first, then B).
     * 
     *   Timeline:
     *     1. Tx1 acquires lock on A.
     *     2. Tx2 attempts to lock A, but blocks (waiting for Tx1 to release it).
     *     3. Tx1 safely acquires lock on B, completes, and releases both locks.
     *     4. Tx2 unblocks, acquires lock on A, then B, and completes.
     *     Result: Serialization of conflicting transactions, eliminating deadlocks.
     */
        const [firstId, secondId] = [buyerId, sellerId].sort();

        const first = await manager.findOne(Wallet, {
            where: { userId: firstId },
            lock: { mode: 'pessimistic_write' },
        });

        const second = await manager.findOne(Wallet, {
            where: { userId: secondId },
            lock: { mode: 'pessimistic_write' },
        });

        const buyerWallet = buyerId === firstId ? first : second;
        const sellerWallet = sellerId === firstId ? first : second;
        if (!buyerWallet || !sellerWallet) {
            throw new NotFoundException('Buyer or seller wallet not found');
        }

        const buyerLockedBalance = Number(buyerWallet.lockedBalance);
        if (buyerLockedBalance < tradeAmount) {
            throw new BadRequestException('Buyer has insufficient locked balance for settlement');
        }
        // Update buyer wallet: deduct locked balance (funds were already reserved during order placement)
        buyerWallet.lockedBalance = buyerLockedBalance - tradeAmount;
        await manager.save(buyerWallet);
        const buyerTransaction = manager.create(Transaction, {
            userId: buyerId,
            type: TRANSACTION_TYPES.TRADE_SETTLEMENT,
            amount: -tradeAmount, // Total deduction from buyer (already locked)
            balanceBefore: Number(buyerWallet.balance),
            balanceAfter: Number(buyerWallet.balance), // Available balance doesn't change at settlement (funds were locked), but we log the transaction for record-keeping
            referenceId: tradeId,
            metadata: { role: 'buyer', fee: feeAmount },
        });
        await manager.save(buyerTransaction);


        // Update seller wallet: add proceeds minus fee
        const sellerBalanceBefore = Number(sellerWallet.balance);
        const sellerProceeds = tradeAmount - feeAmount;
        sellerWallet.balance = sellerBalanceBefore + sellerProceeds;
        const sellerBalanceAfter = sellerWallet.balance;
        await manager.save(sellerWallet);
        const sellerTransaction = manager.create(Transaction, {
            userId: sellerId,
            type: TRANSACTION_TYPES.TRADE_SETTLEMENT,
            amount: sellerProceeds, // Net amount credited to seller
            balanceBefore: sellerBalanceBefore,
            balanceAfter: sellerBalanceAfter,
            referenceId: tradeId,
            metadata: { role: 'seller', fee: feeAmount },
        });
        await manager.save(sellerTransaction);

        this.logger.log(`Settled trade ${tradeId}: Buyer ${buyerId} debited ₹${tradeAmount} (locked), Seller ${sellerId} credited ₹${sellerProceeds} (after ₹${feeAmount} fee)`);//log trade settlement event
    }

    /**
     * Credit a user with market settlement payout.
     * MUST be called inside an existing transaction.==> This is ensured by passing the EntityManager from the caller, which is responsible for managing the transaction scope.
     */
    async credit(
        manager: EntityManager,
        userId: string,
        amount: number,
        refrenceId: string,
        metadata: any,
    ): Promise<void> {
        if (amount <=0 ) {
            throw new BadRequestException('Credit amount must be greater than zero');
        }
        const wallet = await manager.findOne(Wallet, {
            where: { userId },
            lock: { mode: 'pessimistic_write' }, // Lock the wallet row for update (no other transaction of this wallet can proceed until this transaction is complete)
        });

        if (!wallet) {
            throw new NotFoundException('Wallet not found');
        }
        const balanceBefore = Number(wallet.balance);
        wallet.balance = balanceBefore + amount;
        const balanceAfter = wallet.balance;
        await manager.save(wallet);

        const transaction = manager.create(Transaction, {
            userId,
            type: TRANSACTION_TYPES.MARKET_SETTLEMENT,
            amount,
            balanceBefore,
            balanceAfter,
            referenceId: refrenceId,
            metadata,
        });
        await manager.save(transaction);
        this.logger.log(`Credited ₹${amount} to user ${userId} with reference ID ${refrenceId}. Balance before: ₹${balanceBefore}, after: ₹${balanceAfter}`);//log credit event
    }

    /**
     * Write an immulable transaction audit record
     */

    private async recordTransaction(
        data: {
            userId: string;
            type: string;
            amount: number;
            balanceBefore: number;
            balanceAfter: number;
            referenceId: string | null;
            metadata?: any;
        },
        manager?: EntityManager,
    ): Promise<Transaction> {
        const repo = manager ? manager.getRepository(Transaction) : this.transactionRepository;//Use the provided EntityManager's repository if within a transaction, otherwise use the service's repository
        const transaction = repo.create(data);
        return await repo.save(transaction);
    }

}