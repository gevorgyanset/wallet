import { Module } from '@nestjs/common';
import { MonthlyStatsService } from './monthly-stats.service.js';
import { UsersResolver } from './users.resolver.js';
import { UsersService } from './users.service.js';

// Monthly totals span all of a user's accounts in each currency.
@Module({
  providers: [UsersService, MonthlyStatsService, UsersResolver],
})
export class UsersModule {}
