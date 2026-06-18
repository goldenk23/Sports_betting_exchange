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

@Entity('orders')
export class Order {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({name : 'user_id', type: 'uuid'})// this creates a column named 'user_id' in the database
    @Index() // creates an index on the 'user_id' column for faster queries
    userId: string;

    @ManyToOne(() => User)// defines a many-to-one relationship with the User entity (many orders can belong to one user)
    @JoinColumn({ name: 'user_id' })
    user: User;

    @Column({name : 'market_id', type: 'uuid'})// this creates a column named 'market_id' in the database
    @Index() 
    marketId: string;

    @ManyToOne(() => Market)// defines a many-to-one relationship with the Market entity (many orders can belong to one market)
    @JoinColumn({ name: 'market_id' })
    market: Market;

    @Column({ name: 'orderSide', length: 10 })
    side: string;

    @Column({ name: 'contractType', length: 10})
    contractType: string;

    @Column({ name: 'price', type: 'decimal', precision: 18, scale: 8 })
    price: number;

    @Column({ name: 'quantity', type: 'integer' })
    quantity: number;

    @Column({ name: 'filledQuantity', type: 'integer', default: 0 })
    filledQuantity: number;

    @Column({ name: 'status', length: 20, default: 'pending' })
    @Index()
    status: string;
    
    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at' })
    updatedAt: Date;

}