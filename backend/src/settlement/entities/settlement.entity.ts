import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Market } from '../../market/entities/market.entity';
@Entity('settlements')
export class Settlement {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ name: 'market_id', type: 'uuid', unique: true })
    @Index()
    marketId: string;

    @ManyToOne(() => Market)// many settlements can belong to one market
    @JoinColumn({ name: 'market_id' })
    market: Market;

    @Column({ type: 'boolean'})
    resolution: boolean;

    @Column({ name: 'total_positions', type: 'integer'})// this column will store the total number of positions in the settlement, which physically represents the total number of bets placed on the market.
    totalPositions: number;

    @Column({ name: 'total_payout', type: 'decimal', precision: 10, scale: 2 })// this column will store the total payout amount for the settlement, which physically represents the total amount of money that needs to be paid out to the winning positions.
    totalPayout: number;
    
    @Column({ type: 'jsonb', nullable: true })// this column will store the payout distribution for the settlement, which physically represents how the total payout amount is distributed among the winning positions.
    metadata: any;

    @CreateDateColumn({ name: 'created_at', type: 'timestamp with time zone' })
    createdAt: Date;
}
