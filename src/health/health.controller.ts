import { Controller, Get } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async check(): Promise<{ status: string }> {
    // Compose waits for a working database connection before starting nginx.
    await this.prisma.$queryRaw`SELECT 1`;
    return { status: 'ok' };
  }
}
