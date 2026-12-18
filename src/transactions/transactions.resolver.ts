import { Args, Mutation, Resolver } from '@nestjs/graphql';
import {
  DepositInput,
  TransferInput,
  WithdrawInput,
} from './transaction.inputs.js';
import { Transaction } from './transaction.model.js';
import { TransactionsService } from './transactions.service.js';

// Each mutation returns the ledger row, even when two accounts are involved.
@Resolver()
export class TransactionsResolver {
  constructor(private readonly transactions: TransactionsService) {}

  @Mutation(() => Transaction, { description: 'Puts money on an account.' })
  deposit(@Args('input') input: DepositInput): Promise<Transaction> {
    return this.transactions.deposit(input);
  }

  @Mutation(() => Transaction, {
    description:
      'Takes money from an account. Fails with INSUFFICIENT_FUNDS when the amount is above what is available.',
  })
  withdraw(@Args('input') input: WithdrawInput): Promise<Transaction> {
    return this.transactions.withdraw(input);
  }

  @Mutation(() => Transaction, {
    description:
      'Moves money between two accounts in the same currency. Fails with INSUFFICIENT_FUNDS or CURRENCY_MISMATCH.',
  })
  transfer(@Args('input') input: TransferInput): Promise<Transaction> {
    return this.transactions.transfer(input);
  }
}
