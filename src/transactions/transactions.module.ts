import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts/accounts.module.js';
import { TransactionsResolver } from './transactions.resolver.js';
import { TransactionsService } from './transactions.service.js';

@Module({
  // Debits use the same hold calculation as the account query.
  imports: [AccountsModule],
  providers: [TransactionsService, TransactionsResolver],
})
export class TransactionsModule {}
