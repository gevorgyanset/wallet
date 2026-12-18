import { Context, Parent, ResolveField, Resolver } from '@nestjs/graphql';
import { Decimal, DecimalScalar } from '../common/decimal.js';
import { AccountTransaction } from './account-transaction.model.js';
import { Account } from './account.model.js';
import type { Loaders } from './loaders.js';

@Resolver(() => Account)
export class AccountsResolver {
  // Both money fields share one balance lookup per account.
  @ResolveField(() => DecimalScalar, {
    description: 'Sum of completed transactions.',
  })
  async balance(
    @Parent() account: Account,
    @Context('loaders') loaders: Loaders,
  ): Promise<Decimal> {
    const { balance } = await loaders.balances.load(account.id);
    return balance;
  }

  @ResolveField(() => DecimalScalar, {
    description: 'Balance minus money reserved by pending outgoing holds.',
  })
  async available(
    @Parent() account: Account,
    @Context('loaders') loaders: Loaders,
  ): Promise<Decimal> {
    const { available } = await loaders.balances.load(account.id);
    return available;
  }

  @ResolveField(() => [AccountTransaction], {
    description: 'All transactions of the account, oldest first.',
  })
  transactions(
    @Parent() account: Account,
    @Context('loaders') loaders: Loaders,
  ): Promise<AccountTransaction[]> {
    return loaders.transactions.load(account.id);
  }
}
