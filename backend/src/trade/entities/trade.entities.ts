import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { User } from '../../user/entities/user.entity';
import { Market } from '../../market/entities/market.entity';
import { Order } from '../../order/entities/order.entity';

// @Entity('trades') registers this class as the "trades" table in PostgreSQL.
// TypeORM reads all the decorators below and auto-creates/syncs the table on app startup
// (when synchronize: true is set in TypeOrmModule config).
@Entity('trades')
export class Trade {
    // Auto-generates a unique UUID as the primary key for each new row
    @PrimaryGeneratedColumn('uuid')
    id: string;

    // Column in DB: "market_id" of type uuid
    // @Index() creates a database index for faster lookups when querying trades by market
    @Column({name : 'market_id', type: 'uuid'})
    @Index()
    marketId: string;

    // @ManyToOne: many trades can belong to one market
    // @JoinColumn: creates a foreign key constraint — market_id REFERENCES markets(id)
    // The "market" property lets you load the full Market object via relations (not stored as a column)
    @ManyToOne(() => Market)
    @JoinColumn({ name: 'market_id' })
    market: Market;

    @Column({name : 'buy_order_id', type: 'uuid'})
    buyOrderId: string;

    // Foreign key: buy_order_id REFERENCES orders(id)
    @ManyToOne(() => Order)
    @JoinColumn({ name: 'buy_order_id' })
    buyOrder: Order;

    @Column({name : 'sell_order_id', type: 'uuid'})
    sellOrderId: string;

    // Foreign key: sell_order_id REFERENCES orders(id)
    @ManyToOne(() => Order)
    @JoinColumn({ name: 'sell_order_id' })
    sellOrder: Order;

    @Column({name : 'buyer_id', type: 'uuid'})
    buyerId: string;

    // Foreign key: buyer_id REFERENCES users(id)
    @ManyToOne(() => User)
    @JoinColumn({ name: 'buyer_id' })
    buyer: User;

    @Column({name : 'seller_id', type: 'uuid'})
    sellerId: string;

    // Foreign key: seller_id REFERENCES users(id)
    @ManyToOne(() => User)
    @JoinColumn({ name: 'seller_id' })
    seller: User;

    // 'YES' or 'NO' — which side of the contract this trade is for
    @Column({ name: 'contractType', length: 10})
    contractType: string;

    // Trade price with high precision (up to 8 decimal places)
    @Column({ name: 'price', type: 'decimal', precision: 18, scale: 8 })
    price: number;

    // Number of contracts traded
    @Column({ name: 'quantity', type: 'integer' })
    quantity: number;

    // @CreateDateColumn auto-fills with current timestamp when a row is inserted
    // @Index() for fast queries when sorting/filtering trades by time
    @CreateDateColumn({ name: 'created_at' })
    @Index()
    createdAt: Date;
}
