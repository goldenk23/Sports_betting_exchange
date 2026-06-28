/**
 * ============================================================================
 *  app.module.ts  —  THE ROOT MODULE (the app's "wiring diagram")
 * ============================================================================
 *
 * WHAT IS A MODULE?
 *   In NestJS a "module" is a labelled box that groups related code (controllers
 *   + services + entities) into one unit. Example: AuthModule holds everything
 *   about authentication. Modules keep a big app organised and let features be
 *   reused/tested independently.
 *
 * WHAT IS THE *ROOT* MODULE?
 *   AppModule is the top of the tree. api_main.ts hands AppModule to
 *   NestFactory.create(), and Nest reads it to discover EVERY other module the
 *   app needs. Think of AppModule as the table of contents for the whole backend.
 *
 * HOW IT INTERACTS WITH THE REST:
 *   - It IMPORTS each feature module (Auth, Wallet, Market, Order, ...). Importing
 *     a module makes that feature's routes + services part of the running app.
 *   - It sets up shared infrastructure once for everyone: config (.env), the
 *     database connection, and rate limiting.
 *
 * STARTUP ORDER (what happens when the app boots):
 *   Load .env (ConfigModule) -> open DB connection (TypeOrmModule)
 *   -> configure rate limiting -> initialise every feature module -> app ready.
 *   (Note: the ORDER of items in the `imports` array does NOT matter — Nest works
 *    out the correct dependency order itself.)
 * ============================================================================
 */

// `@Module` is a "decorator" — the @-symbol attaches metadata to the class below
// it. Nest reads that metadata to understand how to assemble the app.
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config'; // .env loading + reading
import { TypeOrmModule } from '@nestjs/typeorm'; // connects the app to PostgreSQL
import { ThrottlerModule } from '@nestjs/throttler'; // rate limiting (caps requests per user)
import { getDatabaseConfig } from './config/database.config'; // OUR function that builds the DB settings

// --- Our feature modules: each is a self-contained slice of the product ---
import { AuthModule } from './auth/auth.module'; // register / login / JWT
import { WalletModule } from './wallet/wallet.module'; // balances, deposits, withdrawals
import { MarketModule } from './market/market.module'; // create / activate / resolve markets
import { OrderModule } from './order/order.module'; // place / cancel orders (uses the matching engine)
import { TradeModule } from './trade/trade.module'; // records executed trades
import { PositionModule } from './position/position.module'; // tracks what each user holds
import { SettlementModule } from './settlement/settlement.module'; // pays out when a market resolves
import { HealthModule } from './health/health.module'; // the /health "is the server alive?" endpoint
import { GatewayModule } from './gateway/gateway.module'; // the WebSocket real-time layer

/**
 * The @Module({...}) decorator describes this module. The object inside has known
 * keys; here we only use `imports`. (Other keys you'll meet later: `controllers`,
 * `providers`, `exports`.) Because AppModule mostly just *assembles* other modules,
 * `imports` is all it needs.
 */
@Module({
  imports: [
    // --- Feature modules: importing them activates their routes + services ---
    AuthModule,
    WalletModule,
    MarketModule,
    OrderModule,
    TradeModule,
    PositionModule,
    SettlementModule,
    HealthModule,
    GatewayModule, // (cleanup: this used to be listed twice; one entry is enough)

    /**
     * ConfigModule.forRoot(...) loads the .env file into memory once.
     * `isGlobal: true` means every other module can inject ConfigService WITHOUT
     * re-importing ConfigModule — it's available app-wide. `forRoot` is the
     * convention for "configure this module once, at the root".
     */
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env', // which file to read variables from
    }),

    /**
     * TypeOrmModule.forRootAsync(...) opens the single shared PostgreSQL connection.
     *
     * Why "Async"? Because the connection settings (host, password, etc.) live in
     * .env, and we can only read them AFTER ConfigModule has loaded. So instead of
     * hard-coding settings, we give Nest a recipe:
     *   - imports: [ConfigModule]      -> make ConfigModule available to the factory
     *   - useFactory: getDatabaseConfig -> call this function to BUILD the settings
     *   - inject: [ConfigService]       -> hand ConfigService into that function as its argument
     * So Nest does: getDatabaseConfig(configService) -> returns the DB config object.
     * This pattern (factory + inject) is how you build config from runtime values.
     */
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: getDatabaseConfig,
      inject: [ConfigService],
    }),

    /**
     * ThrottlerModule = rate limiting: "no more than `limit` requests per `ttl`".
     * Here: 100 requests per 60000 ms (60s) window. This protects the API from
     * abuse/spam. The array form allows multiple named limits if needed.
     * NOTE: configuring it here only DEFINES the limit. To actually ENFORCE it on
     * routes, a ThrottlerGuard must be applied (globally via APP_GUARD, or per-route
     * with @UseGuards). Worth remembering if a load test does NOT get throttled.
     */
    ThrottlerModule.forRoot([{
      ttl: 60000,
      limit: 100,
    }]),
  ],
})
// `export` makes this class importable elsewhere (api_main.ts imports it).
// The class body is empty because all the work is declared in the decorator above.
export class AppModule { }
