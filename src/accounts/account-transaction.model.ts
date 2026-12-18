import { Field, Int, ObjectType } from '@nestjs/graphql';
import { Decimal, DecimalScalar } from '../common/decimal.js';
import { TransactionStatus } from '../common/transaction-status.js';

@ObjectType({ description: 'A transaction as seen from one account.' })
export class AccountTransaction {
  @Field(() => Int)
  id!: number;

  @Field(() => DecimalScalar, {
    description:
      'Negative when money left the account, positive when it came in.',
  })
  amount!: Decimal;

  @Field(() => TransactionStatus)
  status!: TransactionStatus;

  @Field(() => Int, {
    nullable: true,
    description:
      'The other side of the transaction; null for deposits and withdrawals.',
  })
  counterpartyAccountId!: number | null;

  @Field(() => Int, { nullable: true })
  parentId!: number | null;

  @Field()
  createdAt!: Date;

  // The loader uses this key to group rows by account after a batch read.
  accountId!: number;
}
