/**
 *  this is position entity which will be used to store the position of the user in the database. It will have the following fields:
 * - id: unique identifier for the position
 * - userId: foreign key to the user who owns the position
 * - marketId: foreign key to the market of the position
 * - contractType: type of the contract (e.g. 'perpetual', 'futures')
 * - quantity: number of contracts in the position
 * - averageEntryPrice: average price at which the position was entered
 * - totalCost: total cost of the position (quantity * averageEntryPrice)
 * - realizedPnl: profit or loss that has been realized from the position (e.g. from closed trades)
 * - createdAt: timestamp when the position was created
 * - updatedAt: timestamp when the position was last updated
 * The combination of userId, marketId, and contractType is unique to ensure that a user can only have one position per market and contract type.
 * 
 * why position entity is needed?
    Without positions, you'd only have individual trades/orders. To answer "how many YES contracts does User A hold in Market X?", you'd have to scan and aggregate all their historical trades every single time — expensive and slow.

    With positions, you have a single row that tells you at a glance:
  
  - What the user currently holds (quantity)
  - What they paid on average (averageEntryPrice)
  - How much profit they've already locked in (realizedPnl)
 */
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  Unique,
} from 'typeorm';
import { User } from '../../user/entities/user.entity';
import { Market } from '../../market/entities/market.entity';

@Entity('positions')
@Unique(['userId', 'marketId', 'contractType'])
export class Position {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id', type: 'uuid' })
  @Index()
  userId: string;

  @ManyToOne(() => User)// many positions can belong to one user
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ name: 'market_id', type: 'uuid' })
  @Index()
  marketId: string;

  @ManyToOne(() => Market)// many positions can belong to one market
  @JoinColumn({ name: 'market_id' })
  market: Market;

  @Column({ name: 'contract_type', length: 10 })
  contractType: string;

  @Column({ type: 'integer', default: 0 })
  quantity: number;

  @Column({ name: 'average_entry_price', type: 'decimal', precision: 5, scale: 2, default: 0 })
  averageEntryPrice: number;

  @Column({ name: 'total_cost', type: 'decimal', precision: 15, scale: 2, default: 0 })
  totalCost: number;

  @Column({ name: 'realized_pnl', type: 'decimal', precision: 15, scale: 2, default: 0 })
  realizedPnl: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}