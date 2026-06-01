 import{
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    UpdateDateColumn,
    Index,
 } from 'typeorm';

@Entity('users')
export class User {
    @PrimaryGeneratedColumn('uuid')// Automatically generates a unique identifier for each user using UUID format.
    id: string;

    @Column({ unique: true })// Ensures that each email address is unique in the database.
    @Index() // Adds an index to the email column for faster lookups.
    email: string;

    @Column()// Stores the hashed password for the user.
    password: string;
    
    @Column({ length: 100 })
    name: string;

    @Column({ default: 'active' })
    status: string;

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at' })
    updatedAt: Date;
}
