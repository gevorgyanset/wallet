import {
  Args,
  Context,
  Parent,
  Query,
  ResolveField,
  Resolver,
} from '@nestjs/graphql';
import { Account } from '../accounts/account.model.js';
import type { Loaders } from '../accounts/loaders.js';
import { WalletError } from '../common/errors.js';
import { MonthlyStat } from './monthly-stat.model.js';
import { MonthlyStatsService } from './monthly-stats.service.js';
import { User } from './user.model.js';
import { UsersService } from './users.service.js';

@Resolver(() => User)
export class UsersResolver {
  constructor(
    private readonly users: UsersService,
    private readonly stats: MonthlyStatsService,
  ) {}

  @Query(() => User, {
    nullable: true,
    description: 'Finds a user by name. The match is exact and case-sensitive.',
  })
  user(@Args('name') name: string): Promise<User | null> {
    return this.users.findByName(name);
  }

  @ResolveField(() => [Account])
  accounts(
    @Parent() user: User,
    @Context('loaders') loaders: Loaders,
  ): Promise<Account[]> {
    return loaders.accountsByUser.load(user.id);
  }

  @ResolveField(() => [MonthlyStat])
  async monthlyStats(
    @Parent() user: User,
    @Context('loaders') loaders: Loaders,
    @Args('timeZone', {
      defaultValue: 'UTC',
      description:
        'IANA time zone that months are cut in, e.g. "Europe/Berlin".',
    })
    timeZone: string,
  ): Promise<MonthlyStat[]> {
    if (!isValidTimeZone(timeZone)) {
      throw new WalletError(
        'BAD_USER_INPUT',
        `Unknown time zone "${timeZone}"`,
      );
    }
    // Reuse the account list if the query also asks for user.accounts.
    const accounts = await loaders.accountsByUser.load(user.id);
    return this.stats.getForAccounts(accounts, timeZone);
  }
}

function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}
