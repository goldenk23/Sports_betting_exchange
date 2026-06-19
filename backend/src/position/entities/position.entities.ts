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

// @Entity('positions') maps this class to the "positions" table in PostgreSQL.
//
// WHY POSITIONS EXIST:
// Without positions, to answer "how many YES contracts does User A hold in Market X?"
// you'd have to scan and aggregate all their historical trades every time — expensive and slow.
// A position is a single row that tells you at a glance:
//   - What the user currently holds (quantity)
//   - What they paid on average (averageEntryPrice)
//   - How much profit they've already locked in (realizedPnl)
//
// @Unique ensures one position per user + market + contract type combination.
// e.g., User A can have one YES position and one NO position in Market X, but not two YES positions.
@Entity('positions')
@Unique(['userId', 'marketId', 'contractType'])
export class Position {
  // Auto-generates a unique UUID as the primary key
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // DB column: "user_id" (uuid) — who owns this position
  // @Index() speeds up queries like "find all positions for this user"
  @Column({ name: 'user_id', type: 'uuid' })
  @Index()
  userId: string;

  // Foreign key: user_id REFERENCES users(id)
  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  // DB column: "market_id" (uuid) — which market this position is in
  // @Index() speeds up queries like "find all positions in this market"
  @Column({ name: 'market_id', type: 'uuid' })
  @Index()
  marketId: string;

  // Foreign key: market_id REFERENCES markets(id)
  @ManyToOne(() => Market)
  @JoinColumn({ name: 'market_id' })
  market: Market;

  // 'YES' or 'NO' — which side of the contract the user holds
  @Column({ name: 'contract_type', length: 10 })
  contractType: string;

  // Number of contracts currently held (increases on buys, decreases on sells)
  @Column({ type: 'integer', default: 0 })
  quantity: number;

  // Weighted average price of all entries into this position
  // Recalculated each time the user buys more contracts
  @Column({ name: 'average_entry_price', type: 'decimal', precision: 5, scale: 2, default: 0 })
  averageEntryPrice: number;

  // Total money spent entering this position (quantity × averageEntryPrice)
  // Used for P&L calculations
  @Column({ name: 'total_cost', type: 'decimal', precision: 15, scale: 2, default: 0 })
  totalCost: number;

  // Profit/loss already locked in from partially or fully closing the position
  // Only updates when the user sells contracts they previously bought
  @Column({ name: 'realized_pnl', type: 'decimal', precision: 15, scale: 2, default: 0 })
  realizedPnl: number;

  // Auto-fills with current timestamp when the position is first created
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  // Auto-updates with current timestamp whenever the position row is modified
  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
