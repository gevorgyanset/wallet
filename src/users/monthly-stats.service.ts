import { Injectable } from '@nestjs/common';
import { accountEntries } from '../accounts/account-entries.js';
import { Account } from '../accounts/account.model.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { MonthlyStat } from './monthly-stat.model.js';

@Injectable()
export class MonthlyStatsService {
  constructor(private readonly prisma: PrismaService) {}

  // A March refund for a February purchase reduces March expenses.
  // The original purchase sets the category, and the refund sets the month.
  getForAccounts(
    accounts: Account[],
    timeZone: string,
  ): Promise<MonthlyStat[]> {
    if (accounts.length === 0) {
      return Promise.resolve([]);
    }
    const ids = accounts.map((a) => a.id);

    return this.prisma.$queryRaw<MonthlyStat[]>`
      WITH RECURSIVE entries AS (
        SELECT e.id, e.account_id, e.amount, e.parent_id, e.created_at, a.currency
        FROM (${accountEntries(ids)}) e
        JOIN accounts a ON a.id = e.account_id
        WHERE e.status = 'COMPLETED'
          AND (e.counterparty_id IS NULL OR e.counterparty_id <> ALL(${ids}))
      ),
      -- Walk from every entry up to the first transaction of its chain and
      -- remember whether that one took money out of the same account.
      chain AS (
        SELECT e.id AS entry_id, e.account_id, e.parent_id, e.amount < 0 AS outgoing
        FROM entries e
        UNION ALL
        SELECT c.entry_id, c.account_id, p.parent_id,
               p.account_from IS NOT DISTINCT FROM c.account_id
        FROM chain c
        JOIN transactions p ON p.id = c.parent_id
      ),
      roots AS (
        SELECT entry_id, outgoing AS is_expense FROM chain WHERE parent_id IS NULL
      )
      SELECT to_char(e.created_at AT TIME ZONE ${timeZone}, 'YYYY-MM') AS month,
             e.currency,
             COALESCE(SUM(e.amount) FILTER (WHERE NOT r.is_expense), 0) AS income,
             COALESCE(SUM(-e.amount) FILTER (WHERE r.is_expense), 0) AS expense,
             COUNT(*)::int AS count
      FROM entries e
      JOIN roots r ON r.entry_id = e.id
      GROUP BY month, e.currency
      ORDER BY month, e.currency
    `;
  }
}
