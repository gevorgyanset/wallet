import { Prisma } from '../generated/prisma/client.js';

// A transfer appears twice when both accounts are in the batch.
// The sender sees a debit and the recipient sees a credit.
export function accountEntries(Ids: number[]): Prisma.Sql {
  return Prisma.sql`
      SELECT id, account_from AS account_id, account_to AS counterparty_id,
             -amount AS amount, status, parent_id, created_at
      FROM transactions
      WHERE account_from = ANY(${Ids})
      UNION ALL
      SELECT id, account_to, account_from, amount, status, parent_id, created_at
      FROM transactions
      WHERE account_to = ANY(${Ids})
    `;
}
