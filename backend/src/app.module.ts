
/**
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

@Module({
  /**
   *  Load .env file and make environment variables available throughout NestJs application
   */
  imports: [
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

    // Feature modules will be added here
  ],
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
  exports: ['MATCHING_ENGINE', 'PUBSUB_SERVICE'],
})
export class AppModule {}