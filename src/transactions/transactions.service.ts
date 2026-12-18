import { Injectable } from '@nestjs/common';
import { AccountsService } from '../accounts/accounts.service.js';
import { Decimal } from '../common/decimal.js';
import { WalletError } from '../common/errors.js';
import { TransactionStatus } from '../common/transaction-status.js';
import { PrismaService, type Db } from '../prisma/prisma.service.js';
import {
  DepositInput,
  TransferInput,
  WithdrawInput,
} from './transaction.inputs.js';
import { Transaction } from './transaction.model.js';

interface LockedAccount {
  id: number;
  currency: string;
}

@Injectable()
export class TransactionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accounts: AccountsService,
  ) {}

  // A deposit only adds money, so there is nothing to lock.
  async deposit({ accountId, amount }: DepositInput): Promise<Transaction> {
    assertPositive(amount);
    const account = await this.prisma.account.findUnique({
      where: { id: accountId },
    });
    if (!account) {
      throw accountNotFound(accountId);
    }
    return this.create(this.prisma, null, accountId, amount);
  }

  withdraw({ accountId, amount }: WithdrawInput): Promise<Transaction> {
    assertPositive(amount);
    return this.prisma.$transaction(async (tx) => {
      await this.lockAccount(tx, accountId);
      await this.assertAvailable(tx, accountId, amount);
      return this.create(tx, accountId, null, amount);
    });
  }

  transfer({
    fromAccountId,
    toAccountId,
    amount,
  }: TransferInput): Promise<Transaction> {
    assertPositive(amount);
    if (fromAccountId === toAccountId) {
      throw new WalletError(
        'BAD_USER_INPUT',
        'Cannot transfer to the same account',
      );
    }
    return this.prisma.$transaction(async (tx) => {
      const from = await this.lockAccount(tx, fromAccountId);
      const to = await tx.account.findUnique({ where: { id: toAccountId } });
      if (!to) {
        throw accountNotFound(toAccountId);
      }
      if (to.currency !== from.currency) {
        throw new WalletError(
          'CURRENCY_MISMATCH',
          `Cannot transfer from a ${from.currency} account to a ${to.currency} account`,
        );
      }
      await this.assertAvailable(tx, fromAccountId, amount);
      return this.create(tx, fromAccountId, toAccountId, amount);
    });
  }

  // Both replicas lock the source account before reading available funds.
  // Keep that read in a separate statement so at READ COMMITTED it sees
  // the previous debit even if we had to wait for the lock.
  //
  // The foreign key check takes KEY SHARE on the recipient. NO KEY UPDATE
  // lets transfers in opposite directions pass each other's FK checks.
  private async lockAccount(tx: Db, accountId: number): Promise<LockedAccount> {
    const [account] = await tx.$queryRaw<LockedAccount[]>`
      SELECT id, currency FROM accounts WHERE id = ${accountId} FOR NO KEY UPDATE
    `;
    if (!account) {
      throw accountNotFound(accountId);
    }
    return account;
  }

  private async assertAvailable(
    tx: Db,
    accountId: number,
    amount: Decimal,
  ): Promise<void> {
    const { available } = await this.accounts.getBalance(accountId, tx);
    if (available.lessThan(amount)) {
      throw new WalletError(
        'INSUFFICIENT_FUNDS',
        `Account ${accountId} has ${available.toFixed(2)} available, ${amount.toFixed(2)} requested`,
      );
    }
  }

  private create(
    db: Db,
    accountFromId: number | null,
    accountToId: number | null,
    amount: Decimal,
  ): Promise<Transaction> {
    return db.transaction.create({
      data: {
        accountFromId,
        accountToId,
        amount,
        status: TransactionStatus.COMPLETED,
      },
    });
  }
}

function assertPositive(amount: Decimal): void {
  if (amount.lessThanOrEqualTo(0)) {
    throw new WalletError('BAD_USER_INPUT', 'Amount must be greater than zero');
  }
}

function accountNotFound(accountId: number): WalletError {
  return new WalletError('NOT_FOUND', `Account ${accountId} not found`);
}
