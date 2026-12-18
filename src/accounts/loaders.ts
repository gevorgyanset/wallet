import { Injectable } from '@nestjs/common';
import DataLoader from 'dataloader';
import { AccountTransaction } from './account-transaction.model.js';
import { Account } from './account.model.js';
import {
  AccountsService,
  zeroBalance,
  type Balance,
} from './accounts.service.js';

export interface Loaders {
  accountsByUser: DataLoader<number, Account[]>;
  balances: DataLoader<number, Balance>;
  transactions: DataLoader<number, AccountTransaction[]>;
}

// One set of loaders per GraphQL request (see the context in AppModule):
// fields asked for several accounts are fetched with one query, and nothing
// is cached between requests.
@Injectable()
export class LoadersFactory {
  constructor(private readonly accounts: AccountsService) {}

  create(): Loaders {
    return {
      accountsByUser: new DataLoader<number, Account[]>(async (userIds) => {
        const accounts = await this.accounts.findByUserIds([...userIds]);
        // DataLoader expects results in key order, including empty lists.
        return userIds.map((id) => accounts.filter((a) => a.userId === id));
      }),

      balances: new DataLoader<number, Balance>(async (accountIds) => {
        const balances = await this.accounts.getBalances([...accountIds]);
        return accountIds.map((id) => balances.get(id) ?? zeroBalance());
      }),

      transactions: new DataLoader<number, AccountTransaction[]>(
        async (accountIds) => {
          const entries = await this.accounts.getTransactions([...accountIds]);
          return accountIds.map((id) =>
            entries.filter((e) => e.accountId === id),
          );
        },
      ),
    };
  }
}
