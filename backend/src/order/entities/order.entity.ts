import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { User } from '../../user/entities/user.entity';
import { Market } from '../../market/entities/market.entity';

// @Entity('orders') maps this class to the "orders" table in PostgreSQL.
// TypeORM reads these decorators on startup and creates/syncs the table automatically.
@Entity('orders')
export class Order {
    // Auto-generates a unique UUID as the primary key for each new order
    @PrimaryGeneratedColumn('uuid')
    id: string;

    // DB column: "user_id" (uuid) — who placed this order
    // @Index() speeds up queries like "find all orders by this user"
    @Column({name : 'user_id', type: 'uuid'})
    @Index()
    userId: string;

    // Foreign key: user_id REFERENCES users(id)
    // Lets you load the full User object via relations (not stored as a separate column)
    @ManyToOne(() => User)
    @JoinColumn({ name: 'user_id' })
    user: User;

    // DB column: "market_id" (uuid) — which market this order belongs to
    // @Index() speeds up queries like "find all orders in this market"
    @Column({name : 'market_id', type: 'uuid'})
    @Index()
    marketId: string;

    // Foreign key: market_id REFERENCES markets(id)
    @ManyToOne(() => Market)
    @JoinColumn({ name: 'market_id' })
    market: Market;

    // 'BUY' or 'SELL' — which side of the trade this order is on
    @Column({ name: 'orderSide', length: 10 })
    side: string;

    // 'YES' or 'NO' — which contract type the user wants to trade
    @Column({ name: 'contractType', length: 10})
    contractType: string;

    // The price the user is willing to buy/sell at (high precision for accuracy)
    @Column({ name: 'price', type: 'decimal', precision: 18, scale: 8 })
    price: number;

    // Total number of contracts the user wants to trade
    @Column({ name: 'quantity', type: 'integer' })
    quantity: number;

    // How many contracts have been matched so far (supports partial fills)
    // Starts at 0, increases as trades execute against this order
    @Column({ name: 'filledQuantity', type: 'integer', default: 0 })
    filledQuantity: number;

    // Order lifecycle: 'pending' → 'partial' → 'filled' or 'cancelled'
    // @Index() speeds up queries for active orders (matching engine needs pending/partial orders fast)
    @Column({ name: 'status', length: 20, default: 'pending' })
    @Index()
    status: string;

    // Auto-fills with current timestamp when the order is first inserted
    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;

    // Auto-updates with current timestamp whenever the order row is modified
    @UpdateDateColumn({ name: 'updated_at' })
    updatedAt: Date;
}
