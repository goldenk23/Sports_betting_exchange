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

@Entity('transactions')
export class Transaction {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({name: 'user_id', type: 'uuid'})
    @Index()
    userId: string;

    /**
     * many transactions can belong to one user ===> many to one relationship
     * user_id is a foreign key which is connecting user and transaction tables
     */
    @ManyToOne(() => User)
    @JoinColumn({ name: 'user_id' })
    user: User;

    @Column({length: 255})
    @Index()
    type: string; // e.g., 'deposit', 'withdrawal', 'transfer'

    @Column({type: 'decimal', precision: 15, scale: 2})
    amount: number;

    @Column({ name: 'balance_before', type: 'decimal', precision: 15, scale: 2 })
    balanceBefore: number;

    @Column({ name: 'balance_after', type: 'decimal', precision: 15, scale: 2 })
    balanceAfter: number;

    // Tagged reference string linking the transaction to its cause, e.g.
    // 'order-pending', 'order-cancel-<uuid>', 'trade-<uuid>'. VARCHAR (not UUID)
    // because the app stores these prefixed tags; the `type` column records the kind.
    @Column({name: 'reference_id', type: 'varchar', length: 255, nullable: true})
    @Index()
    referenceId: string;

    @Column({ type: 'jsonb', nullable: true })
    metadata: any; // Additional metadata for the transaction

    @CreateDateColumn({name: 'created_at'})
    createdAt: Date;

}