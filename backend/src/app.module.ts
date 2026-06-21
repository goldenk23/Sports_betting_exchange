
/**
 * what is module in nestJs: :"A module is a self-contained boundary (or box) that groups together closely related controllers, services, and database files into a single, organized unit."
 * Root Application Module
 * -----------------------
 * This is the main module of the NestJS application.
 *
 * Responsibilities:
 * - Load environment configuration
 * - Configure database connection
 * - Configure rate limiting
 * - Register global/shared services
 * - Manage dependency injection
 * - Act as the root container for all feature modules
 *
 * NestJS Architecture:
 * AppModule is the root module from which the entire
 * application dependency graph is built.
 *
 * Execution Flow:
 * AppModule
 *    ↓
 * Load ConfigModule (.env variables)
 *    ↓
 * Initialize Database Connection
 *    ↓
 * Configure Rate Limiting
 *    ↓
 * Register Providers/Services
 *    ↓
 * Load Feature Modules
 *    ↓
 * Application becomes ready
 */

import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ThrottlerModule } from '@nestjs/throttler';
import { getDatabaseConfig } from './config/database.config';
// Services
import { MatchingEngine } from './matching-engine/matching_engine';
import { PubSubService } from './redis/pubsub.service';
import { AuthModule } from './auth/auth.module';
import { WalletModule } from './wallet/wallet.module';
import {MarketModule} from './market/market.module';
import { OrderModule } from './order/order.module';
import { TradeModule } from './trade/trade.module';
import { PositionModule } from './position/position.module';

@Module({
  // imports includes third party or global modules that this module depends on and shared modules 
  imports: [
    // Load environment variables from .env file and make them globally available
    AuthModule,
    WalletModule,
    MarketModule,
    OrderModule,
    TradeModule,
    PositionModule,
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),

    /**
     * Create database connection for application using environment variables defined in .env file. TypeOrmModule.forRootAsync allows us to asynchronously load the database configuration using a factory function (getDatabaseConfig) that receives the ConfigService to access the environment variables. 
     */
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: getDatabaseConfig,
      inject: [ConfigService],
    }),

    // Rate Limiting
    ThrottlerModule.forRoot([{
      ttl: 60000,
      limit: 100,
    }]),

    
  ],

  //services managed by this module
  providers: [
    {
      provide: 'MATCHING_ENGINE',
      useClass: MatchingEngine,
    },
    {
      provide: 'PUBSUB_SERVICE',
      useClass: PubSubService,
    },
  ],
  //services that other modules can inject when they import AppModule
  exports: ['MATCHING_ENGINE', 'PUBSUB_SERVICE'],
})
export class AppModule {}