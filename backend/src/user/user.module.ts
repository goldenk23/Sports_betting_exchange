
import { Module } from '@nestjs/common';// Import the Module decorator from NestJS
import { TypeOrmModule } from '@nestjs/typeorm';// This helps to connect entities/repositories to the database
import { User } from './entities/user.entity';// Import the User entity which defines the database schema for users

@Module({
    imports: [TypeOrmModule.forFeature([User])],// registers the User repository inside this module.(This module can now perform database operations on User entity.)
    exports: [TypeOrmModule],// Export TypeOrmModule so that it can be used in other modules that import UserModule
})
export class UserModule {}// Define the UserModule class
