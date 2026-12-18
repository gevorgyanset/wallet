import { Injectable } from '@nestjs/common';
import { Decimal } from '../common/decimal.js';
import { PrismaService, type Db } from '../prisma/prisma.service.js';
import { accountEntries } from './account-entries.js';
import { AccountTransaction } from './account-transaction.model.js';
import { Account } from './account.model.js';

export interface Balance {
  balance: Decimal;
  available: Decimal;
}

export const zeroBalance = (): Balance => ({
  balance: new Decimal(0),
  available: new Decimal(0),
});

@Injectable()
export class AccountsService {
  constructor(private readonly prisma: PrismaService) {}

  findByUserIds(userIds: number[]): Promise<Account[]> {
    return this.prisma.account.findMany({
      where: { userId: { in: userIds } },
      orderBy: { id: 'asc' },
    });
  }

  async getBalances(
    accountIds: number[],
    db: Db = this.prisma,
  ): Promise<Map<number, Balance>> {
    // A failed capture releases the hold too. Checking only for completed
    // children would leave those funds reserved.
    const rows = await db.$queryRaw<
      { accountId: number; balance: Decimal; held: Decimal }[]
    >`
      SELECT e.account_id AS "accountId",
             COALESCE(SUM(e.amount) FILTER (WHERE e.status = 'COMPLETED'), 0) AS balance,
             COALESCE(SUM(-e.amount) FILTER (
               WHERE e.status = 'HELD' AND e.amount < 0
                 AND NOT EXISTS (SELECT 1 FROM transactions c WHERE c.parent_id = e.id)
             ), 0) AS held
      FROM (${accountEntries(accountIds)}) e
      GROUP BY e.account_id
    `;

    return new Map(
      rows.map((row) => [
        row.accountId,
        { balance: row.balance, available: row.balance.minus(row.held) },
      ]),
    );
  }

  async getBalance(accountId: number, db: Db = this.prisma): Promise<Balance> {
    const balances = await this.getBalances([accountId], db);
    return balances.get(accountId) ?? zeroBalance();
  }

  getTransactions(accountIds: number[]): Promise<AccountTransaction[]> {
    return this.prisma.$queryRaw<AccountTransaction[]>`
      SELECT e.id, e.account_id AS "accountId", e.amount, e.status,
             e.counterparty_id AS "counterpartyAccountId",
             e.parent_id AS "parentId", e.created_at AS "createdAt"
      FROM (${accountEntries(accountIds)}) e
      ORDER BY e.created_at, e.id
    `;
  }
}
