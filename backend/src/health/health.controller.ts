import { Controller, Get } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { ConfigService } from '@nestjs/config';

@Controller('health')
export class HealthController {
  constructor(
    @InjectDataSource() private dataSource: DataSource,
    private configService: ConfigService,
  ) {}

  @Get()
  async healthCheck() {
    const dbHealthy = this.dataSource.isInitialized;
    const status = dbHealthy ? 'healthy' : 'unhealthy';

    return {
      status,
      timestamp: new Date().toISOString(),
      environment: this.configService.get('NODE_ENV'),
      services: {
        database: dbHealthy ? 'connected' : 'disconnected',
        api: 'running',
      },
      uptime: process.uptime(),
    };
  }

  @Get('ready')
  async readinessCheck() {
    // Check if all critical services are ready
    const dbHealthy = this.dataSource.isInitialized;

    if (!dbHealthy) {
      return {
        status: 'not ready',
        reason: 'Database not connected',
      };
    }

    return {
      status: 'ready',
      timestamp: new Date().toISOString(),
    };
  }

  @Get('live')
  async livenessCheck() {
    // Simple liveness check
    return {
      status: 'alive',
      timestamp: new Date().toISOString(),
    };
  }
}