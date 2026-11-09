import { Controller, Get, Module, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

const startedAt = new Date();

/** Unauthenticated liveness/readiness probe: GET /api/health */
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async check() {
    const t0 = Date.now();
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      throw new ServiceUnavailableException({ status: 'error', database: 'unreachable' });
    }
    return {
      status: 'ok',
      database: 'ok',
      dbLatencyMs: Date.now() - t0,
      version: process.env.npm_package_version || '1.1.0',
      startedAt: startedAt.toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
    };
  }
}

@Module({ controllers: [HealthController] })
export class HealthModule {}
