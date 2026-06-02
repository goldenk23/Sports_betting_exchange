import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToOne,
  JoinColumn,
} from 'typeorm';
import { User } from '../../user/entities/user.entity';

@Entity('wallets')
export class Wallet {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({name: 'user_id', type: 'uuid', unique: true})
    @Index()
    userId: string;


    /**
     * one user one wallet  === > one to one relationship
     * user_id is a foreign key which is connecting user and wallet tables
     */
    @OneToOne(() => User)
    @JoinColumn({ name: 'user_id' })
    user: User;

    @Column({type: 'decimal', precision: 10, scale: 2, default: 0})
    balance: number;

    @Column({name: 'locked_balance', type: 'decimal', precision: 10, scale: 2, default: 0})
    lockedBalance: number;

    @CreateDateColumn({name: 'created_at'})
    createdAt: Date;

    @UpdateDateColumn({name: 'updated_at'})
    updatedAt: Date;
}