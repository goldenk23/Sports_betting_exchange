/**
 * ═══════════════════════════════════════════════════════════════════════════
 *                           AUTH MODULE
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * PURPOSE: Complete authentication system for the betting exchange
 * 
 * This module is the "authentication toolbox" that provides everything needed
 * for JWT-based user authentication. Other modules import this to get access
 * to authentication features.
 * 
 * ───────────────────────────────────────────────────────────────────────────
 *                         ARCHITECTURE DIAGRAM
 * ───────────────────────────────────────────────────────────────────────────
 * 
 *                          ┌─────────────────┐
 *                          │   AuthModule    │
 *                          │  (This File)    │
 *                          └────────┬────────┘
 *                                   │
 *                ┌──────────────────┼──────────────────┐
 *                │                  │                  │
 *         ┌──────▼──────┐   ┌──────▼──────┐   ┌──────▼──────┐
 *         │   IMPORTS   │   │ CONTROLLERS │   │  PROVIDERS  │
 *         │  (Tools)    │   │  (Routes)   │   │   (Logic)   │
 *         └──────┬──────┘   └──────┬──────┘   └──────┬──────┘
 *                │                  │                  │
 *      ┌─────────┼─────────┐        │         ┌────────┼────────┐
 *      │         │         │        │         │        │        │
 *  ┌───▼───┐ ┌──▼──┐ ┌────▼────┐   │    ┌────▼────┐ ┌─▼──────┐
 *  │ User  │ │Pass-│ │   JWT   │   │    │  Auth   │ │  JWT   │
 *  │  DB   │ │port │ │ Config  │   │    │ Service │ │Strategy│
 *  └───────┘ └─────┘ └─────────┘   │    └─────────┘ └────────┘
 *                                   │
 *                            ┌──────▼──────┐
 *                            │    Auth     │
 *                            │ Controller  │
 *                            └──────┬──────┘
 *                                   │
 *                        ┌──────────┼──────────┐
 *                        │                     │
 *                 POST /auth/login    POST /auth/register
 * 
 * ───────────────────────────────────────────────────────────────────────────
 *                         AUTHENTICATION FLOW
 * ───────────────────────────────────────────────────────────────────────────
 * 
 * 1. User hits POST /auth/login with {email, password}
 *         ↓
 * 2. AuthController receives request
 *         ↓
 * 3. AuthController calls AuthService.login()
 *         ↓
 * 4. AuthService validates password, creates JWT token using JwtService
 *         ↓
 * 5. Token returned to user: {access_token: "eyJhbGc..."}
 *         ↓
 * 6. User sends token in future requests: Authorization: Bearer eyJhbGc...
 *         ↓
 * 7. JwtStrategy validates token (using secret from JwtModule config)
 *         ↓
 * 8. User object attached to req.user
 *         ↓
 * 9. Protected route handler executes with authenticated user!
 * 
 * ───────────────────────────────────────────────────────────────────────────
 *                         WHAT OTHER MODULES GET
 * ───────────────────────────────────────────────────────────────────────────
 * 
 * When OrdersModule (or any module) imports AuthModule:
 * 
 *   imports: [AuthModule]
 * 
 * They get access to:
 *   ✓ JwtStrategy - Verifies JWT tokens and loads user from database
 *   ✓ JwtService - Creates and verifies JWT tokens programmatically
 *   ✓ AuthService - Handles login, register, and authentication logic

 * ═══════════════════════════════════════════════════════════════════════════
 */

import { Module } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtStrategy } from './jwt.strategy';
import { User } from '../user/entities/user.entity';
import { Wallet } from '../wallet/entities/wallet.entity';

@Module({
  imports: [
    // Give this module access to User database table
    TypeOrmModule.forFeature([User, Wallet]),

    // Register Passport.js with JWT as default authentication strategy
    PassportModule.register({ defaultStrategy: 'jwt' }),

    // Configure JWT token creation (secret key, expiration time)
    // Uses async registration to load config from environment variables
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        secret: configService.get('JWT_SECRET'), // Secret key for signing tokens
        signOptions: {
          expiresIn: configService.get('JWT_EXPIRES_IN') || '1d', // Token expires in 1 day
        },
      }),
      inject: [ConfigService],
    }),
  ],

  // API endpoints for authentication (login, register)
  controllers: [AuthController],

  // Business logic for authentication
  providers: [
    AuthService,   // Handles login, register, password validation
    JwtStrategy,   // Validates JWT tokens and loads user from database
  ],

  // Make these available to other modules that import AuthModule
  exports: [
    AuthService,   // Other modules can use auth logic
    JwtStrategy,   // Other modules can protect routes with JWT
    JwtModule,     // Other modules can use JwtService (e.g., WebSocket auth)
  ],
})
export class AuthModule {}
