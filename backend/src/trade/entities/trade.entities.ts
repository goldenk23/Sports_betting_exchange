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
@Entity('trades')
export class Trade {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({name : 'market_id', type: 'uuid'})
    @Index()
    marketId: string;

    @ManyToOne(() => Market)// many trades can belong to one market
    @JoinColumn({ name: 'market_id' })
    market: Market;

    @Column({name : 'buy_order_id', type: 'uuid'})
    buyOrderId: string;

    @ManyToOne(() => Order)// many trades can belong to one order
    @JoinColumn({ name: 'buy_order_id' })
    buyOrder: Order;

    @Column({name : 'sell_order_id', type: 'uuid'})
    sellOrderId: string;

    @ManyToOne(() => Order)// many trades can belong to one order
    @JoinColumn({ name: 'sell_order_id' })
    sellOrder: Order;

    @Column({name : 'buyer_id', type: 'uuid'})
    buyerId: string;

    @ManyToOne(() => User)// many trades can belong to one user
    @JoinColumn({ name: 'buyer_id' })
    buyer: User;

    @Column({name : 'seller_id', type: 'uuid'})
    sellerId: string;

    @ManyToOne(() => User)// many trades can belong to one user
    @JoinColumn({ name: 'seller_id' })
    seller: User;

    @Column({ name: 'contractType', length: 10})
    contractType: string;

    @Column({ name: 'price', type: 'decimal', precision: 18, scale: 8 })
    price: number;

    @Column({ name: 'quantity', type: 'integer' })
    quantity: number;

    @CreateDateColumn({ name: 'created_at' })
    @Index()
    createdAt: Date;
}