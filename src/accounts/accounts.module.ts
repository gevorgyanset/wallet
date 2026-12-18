import { Module } from '@nestjs/common';
import { AccountsResolver } from './accounts.resolver.js';
import { AccountsService } from './accounts.service.js';
import { LoadersFactory } from './loaders.js';

@Module({
  providers: [AccountsService, AccountsResolver, LoadersFactory],
  // GraphQL needs the loader factory. Debits use the service directly.
  exports: [AccountsService, LoadersFactory],
})
export class AccountsModule {}
