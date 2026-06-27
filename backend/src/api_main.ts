/**
 * Application Bootstrap File
 * --------------------------
 * This is the entry point of the NestJS backend application. (start running the server)
 *
 * Responsibilities:
 * - Create the NestJS application instance
 * - Load the root AppModule
 * - Configure global settings and middleware
 * - Enable CORS for frontend communication
 * - Apply global validation and transformation pipes
 * - Set API version prefix
 * - Start the HTTP server
 * usages:
 * cd backend
 * - `npm run start:dev` to start the server in development mode with hot-reloading
 * 
 * 
 * 
 *docker rm redis  (to stop and remove the redis container)
  docker run -d --name redis -p 6379:6379 redis:latest   --- to start redis server via docker
 */

// ===================
//     USAGE URLS
// ===================

/**
 * API Base URL: http://localhost:3001/api/v1
 * API Documentation (Swagger): http://localhost:3001/api/v1/docs
 * Health Check Endpoint: http://localhost:3001/api/v1/health
 * User Registration: POST http://localhost:3001/api/v1/auth/register                         (email, password, username)
 * User Login: POST http://localhost:3001/api/v1/auth/login                                   (email, password)
 * Get Wallet Info: GET http://localhost:3001/api/v1/wallet                                  
 * Deposit to Wallet: POST http://localhost:3001/api/v1/wallet/deposit                        (amount)
 * Withdraw from Wallet: POST http://localhost:3001/api/v1/wallet/withdraw                     (amount)
 * Get Transaction History: GET http://localhost:3001/api/v1/wallet/transactions
 * 
 * 🎯 Test all endpoints interactively at: http://localhost:3001/api/v1/docs
 */

import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/http-exception.filter';
import { Logger } from '@nestjs/common';
import { RedisIoAdapter } from './redis/redis-io.adapter';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule);
  const configService = app.get(ConfigService);

  // Global prefix
  app.setGlobalPrefix('api/v1');

  // CORS
  app.enableCors({
    origin: configService.get('FRONTEND_URL') || 'http://localhost:3000',
    credentials: true,
  });

  // Global validation pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );


  // Global exception filter
  app.useGlobalFilters(new AllExceptionsFilter());



  // Enable graceful shutdown
  app.enableShutdownHooks();

  // Handle shutdown signals
  process.on('SIGTERM', async () => {
    logger.log('SIGTERM received, closing application gracefully...');
    await app.close();
    process.exit(0);
  });

  process.on('SIGINT', async () => {
    logger.log('SIGINT received, closing application gracefully...');
    await app.close();
    process.exit(0);
  });


  // Swagger API Documentation
  const swaggerConfig = new DocumentBuilder()
    .setTitle('Sports Betting Exchange API')
    .setDescription('Real-time prediction market REST API with order matching engine')
    .setVersion('1.0')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Enter JWT token from login/register',
      },
      'JWT-auth',
    )
    .addTag('Auth', 'Authentication endpoints')
    .addTag('Wallet', 'Wallet management and transactions')
    .addTag('Markets', 'Market creation and management')
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/v1/docs', app, document);

  // setup resis adapter for WebSocket
  const redisIoAdapter = new RedisIoAdapter(app);// Create a new instance of the RedisIoAdapter, passing the NestJS application instance to it. This adapter will handle WebSocket connections using Redis for message broadcasting.
  await redisIoAdapter.connectToRedis(configService);
  app.useWebSocketAdapter(redisIoAdapter);


  const port = configService.get('PORT') || 3001;
  await app.listen(port);
  console.log(`🚀 Application running on: http://localhost:${port}`);
  console.log(`📚 API available at: http://localhost:${port}/api/v1`);
  console.log(`🔌 WebSocket available at: ws://localhost:${port}`);
  console.log(`📖 Swagger docs: http://localhost:${port}/api/v1/docs`);
}

bootstrap().catch((error) => {
  console.error('Failed to start application:', error);
  process.exit(1);
});