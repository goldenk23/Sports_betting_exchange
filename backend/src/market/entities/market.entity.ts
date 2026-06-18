import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    UpdateDateColumn,
    Index,
} from 'typeorm';

@Entity('markets')
export class Market {
    /**
     * primaryGeneratedColumn with uuid generates a UUID for each market entry
     */
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ length: 255 })
    title: string;

    @Column({ type: 'text' })
    description: string;

    @Column ( { length: 100 })
    category: string;

    @Column( { default: 'draft' })
    @Index()// Index decorator is used to create an index on the status column, which can improve query performance when filtering by status
    status: string;

    @Column( { name: 'expiry_date', type: 'timestamp' })
    @Index()// Index decorator is used to create an index on the expiry_date column, which can improve query performance when filtering by expiration date
    expirationDate: Date;

    @Column( { name: 'resolution_date', type: 'timestamp', nullable: true })
    resolutionDate: Date;

    @Column( { name: 'resolution', type: 'boolean', nullable: true })// nullable: true allows the resolution column to have null values, which can indicate that the resolution status is unknown or not applicable for certain markets
    isResolved: boolean;

    @Column( { name: 'last_trade_price', type: 'decimal', precision: 5, scale: 2, nullable: true })
    lastTradePrice: number;

    @Column( { name: 'total_volume', type: 'bigint', default: 0 })
    totalVolume: number;

    @Column( { name: 'total_liquidity', type: 'decimal', precision: 15, scale: 2, default: 0 })
    totalLiquidity: number;

    @Column( { type: 'jsonb', nullable: true })
    metadata: any;

    @CreateDateColumn( { name: 'created_at' })
    createdAt: Date;

    @UpdateDateColumn( { name: 'updated_at' })
    updatedAt: Date;
}