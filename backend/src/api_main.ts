/**
 * ============================================================================
 *  api_main.ts  —  THE APPLICATION ENTRY POINT ("bootstrap" file)
 * ============================================================================
 *
 * BIG PICTURE (read this first):
 *   When you run `npm run start:dev`, Node executes THIS file. Its single job
 *   is to "boot up" the server: build the app, configure global behaviour, and
 *   start listening for HTTP/WebSocket requests. Think of it as the ignition
 *   switch of a car — it doesn't drive, it just starts everything correctly.
 *
 * HOW IT CONNECTS TO THE REST OF THE CODE:
 *   api_main.ts  ->  loads AppModule (app.module.ts)
 *                      ->  AppModule pulls in every feature module
 *                            (Auth, Wallet, Market, Order, ...)
 *                              ->  each module wires up its controllers + services
 *   So this file touches almost nothing directly; it just starts the chain.
 *
 * USEFUL URLs (once running):
 *   API base      : http://localhost:3001/api/v1
 *   Swagger docs  : http://localhost:3001/api/v1/docs
 *   Health check  : http://localhost:3001/api/v1/health
 *   Register      : POST /api/v1/auth/register   (email, password, username)
 *   Login         : POST /api/v1/auth/login      (email, password)
 *   Wallet        : GET  /api/v1/wallet
 *   Deposit       : POST /api/v1/wallet/deposit  (amount)
 * ============================================================================
 */

// ---------------------------------------------------------------------------
// IMPORTS — pulling in the tools we need.
// `import { X } from 'pkg'` means "grab the named export X out of package pkg".
// ---------------------------------------------------------------------------
import { NestFactory } from '@nestjs/core'; // the "factory" that builds a Nest app instance
import { ValidationPipe } from '@nestjs/common'; // auto-validates incoming request bodies
import { ConfigService } from '@nestjs/config'; // reads values from .env (e.g. PORT, FRONTEND_URL)
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger'; // auto-generates API docs
import { AppModule } from './app.module'; // OUR root module — the whole app in one box
import { AllExceptionsFilter } from './common/filters/http-exception.filter'; // turns errors into clean JSON
import { Logger } from '@nestjs/common'; // Nest's built-in logger (nicer than console.log)
import { RedisIoAdapter } from './redis/redis-io.adapter'; // lets WebSockets work across many servers via Redis

/**
 * `async function` = a function that can use `await` inside it.
 * `await` means "pause here until this slow thing (a Promise) finishes, then
 * continue". Booting a server involves slow steps (DB connect, Redis connect),
 * so the whole bootstrap is async.
 */
async function bootstrap() {
  // A named logger. The string 'Bootstrap' is just a label that shows up in log
  // lines so you can tell WHERE a log came from.
  const logger = new Logger('Bootstrap');

  // STEP 1: Build the application object from our root module.
  // `bufferLogs: true` holds early log output until we set the real logger level
  // below, so even startup logs respect LOG_LEVEL (no unbuffered debug spam).
  const app = await NestFactory.create(AppModule, { bufferLogs: true });

  // Ask the running app for its ConfigService instance so we can read .env values.
  // `app.get(X)` = "give me the single shared instance of X that Nest already created".
  const configService = app.get(ConfigService);

  // Apply the log level from LOG_LEVEL (.env or a real env var). Nest otherwise
  // logs EVERY level including debug — fine for dev, but under load those
  // synchronous console writes wreck throughput. Levels are ordered most- to
  // least-verbose; we keep the chosen level and everything more severe.
  // e.g. LOG_LEVEL=warn -> ['warn','error','fatal'] (benchmark/prod default);
  //      LOG_LEVEL=debug -> full chatter (local debugging).
  const levelOrder = ['verbose', 'debug', 'log', 'warn', 'error', 'fatal'] as const;
  const wanted = (configService.get('LOG_LEVEL') || 'log').toString().trim().toLowerCase().split(/\s+/)[0];
  const startIdx = levelOrder.indexOf(wanted as any);
  app.useLogger(levelOrder.slice(startIdx === -1 ? 2 : startIdx) as any);

  // STEP 2: Put every route under a common prefix.
  // After this, a controller route like @Get('health') answers at /api/v1/health,
  // NOT /health. Versioning the API ('v1') lets you ship a 'v2' later without
  // breaking old clients.
  app.setGlobalPrefix('api/v1');

  // STEP 3: CORS = "Cross-Origin Resource Sharing".
  // Browsers block a website on origin A from calling an API on origin B unless
  // the API explicitly allows it. Our frontend (http://localhost:3000) is a
  // different origin from this API (port 3001), so we must allow it here.
  app.enableCors({
    // Read the allowed frontend URL from .env; fall back to localhost:3000 if unset.
    // `a || b` means "use a, but if a is empty/undefined use b".
    origin: configService.get('FRONTEND_URL') || 'http://localhost:3000',
    credentials: true, // allow cookies / auth headers to be sent along
  });

  // STEP 4: A global "validation pipe".
  // A pipe runs BEFORE your controller code and inspects the incoming request.
  // This one checks request bodies against your DTO classes (e.g. PlaceOrderDto)
  // and rejects bad input automatically, so your services can trust the data.
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // strip out any fields not declared in the DTO (ignore junk)
      forbidNonWhitelisted: true, // ...or go further: REJECT the request if it has extra fields
      transform: true, // convert the plain JSON into an actual DTO class instance
      transformOptions: {
        // e.g. turn the string "10" from a query param into the number 10 automatically
        enableImplicitConversion: true,
      },
    }),
  );

  // STEP 5: A global exception filter.
  // Whenever ANY route throws an error, this catches it and formats a consistent
  // JSON error response (instead of leaking a raw stack trace to the client).
  app.useGlobalFilters(new AllExceptionsFilter());

  // STEP 6: Graceful shutdown.
  // Tells Nest to run cleanup hooks (close DB pool, disconnect Redis) when the
  // process is asked to stop, so we don't drop connections abruptly.
  app.enableShutdownHooks();

  // `process` is the running Node program. It emits "signals" when the OS asks it
  // to stop. We listen for two common ones and shut down cleanly.
  // SIGTERM = polite "please stop" (e.g. from Docker/Kubernetes).
  process.on('SIGTERM', async () => {
    logger.log('SIGTERM received, closing application gracefully...');
    await app.close(); // finish in-flight work, release resources
    process.exit(0); // exit code 0 = "stopped normally"
  });

  // SIGINT = you pressing Ctrl+C in the terminal.
  process.on('SIGINT', async () => {
    logger.log('SIGINT received, closing application gracefully...');
    await app.close();
    process.exit(0);
  });

  // STEP 7: Swagger — auto-generated, interactive API documentation.
  // DocumentBuilder is a "builder pattern": each .setX()/.addX() call configures
  // one thing and returns the builder again, so you can chain calls, ending in .build().
  const swaggerConfig = new DocumentBuilder()
    .setTitle('Sports Betting Exchange API')
    .setDescription('Real-time prediction market REST API with order matching engine')
    .setVersion('1.0')
    .addBearerAuth(
      // Describe how auth works so the docs show a "paste your token" box.
      {
        type: 'http',
        scheme: 'bearer', // we send "Authorization: Bearer <token>"
        bearerFormat: 'JWT',
        description: 'Enter JWT token from login/register',
      },
      'JWT-auth', // a name we can reference from controllers with @ApiBearerAuth('JWT-auth')
    )
    // Tags just group endpoints into sections in the docs UI.
    .addTag('Auth', 'Authentication endpoints')
    .addTag('Wallet', 'Wallet management and transactions')
    .addTag('Markets', 'Market creation and management')
    .build();

  // Scan the whole app and produce the OpenAPI document from the config + your decorators.
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  // Serve that interactive documentation UI at /api/v1/docs.
  SwaggerModule.setup('api/v1/docs', app, document);

  // STEP 8: WebSocket support via Redis.
  // Plain WebSockets only work if all clients connect to the SAME server process.
  // The RedisIoAdapter routes real-time messages through Redis so that, even with
  // multiple server instances, a trade published by one is delivered to clients
  // connected to another. We build it, connect it to Redis, then tell Nest to use it.
  const redisIoAdapter = new RedisIoAdapter(app);
  await redisIoAdapter.connectToRedis(configService); // <-- if Redis is DOWN, boot fails here
  app.useWebSocketAdapter(redisIoAdapter);

  // STEP 9: Start listening.
  // Read the port from .env (default 3001). `await app.listen(port)` actually
  // opens the network socket — from here the server is alive and accepting requests.
  const port = configService.get('PORT') || 3001;
  await app.listen(port);

  console.log(`🚀 Application running on: http://localhost:${port}`);
  console.log(`📚 API available at: http://localhost:${port}/api/v1`);
  console.log(`🔌 WebSocket available at: ws://localhost:${port}`);
  console.log(`📖 Swagger docs: http://localhost:${port}/api/v1/docs`);
}

// ---------------------------------------------------------------------------
// ACTUALLY RUN IT.
// bootstrap() returns a Promise. `.catch(...)` handles the case where booting
// fails (e.g. DB/Redis unreachable): we print the error and exit with code 1
// (a non-zero exit code signals "crashed/failed" to the OS and tools).
// ---------------------------------------------------------------------------
bootstrap().catch((error) => {
  console.error('Failed to start application:', error);
  process.exit(1);
});
