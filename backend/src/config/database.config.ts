import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';

export const getDatabaseConfig = (
  configService: ConfigService,
): TypeOrmModuleOptions => ({
  type: 'postgres',
  host: configService.get('DATABASE_HOST'),
  port: configService.get('DATABASE_PORT'),
  username: configService.get('DATABASE_USER'),
  password: configService.get('DATABASE_PASSWORD'),
  database: configService.get('DATABASE_NAME'),
  entities: [__dirname + '/../**/*.entity{.ts,.js}'],
  synchronize: false, // Use migrations in production
  // ponytail: query logging is OFF unless DATABASE_LOGGING=true. Synchronous
  // per-query console writes are a major throughput killer under load, so the
  // safe default is off; flip the env var on only when debugging queries.
  logging: configService.get('DATABASE_LOGGING') === 'true',
  // Connection pooling configuration
  extra: {
    max: configService.get('DATABASE_POOL_SIZE') || 20,
    min: configService.get('DATABASE_POOL_MIN') || 5,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 2000,
  },
});