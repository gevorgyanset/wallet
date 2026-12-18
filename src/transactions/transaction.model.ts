import { Field, Int, ObjectType } from '@nestjs/graphql';
import { Decimal, DecimalScalar } from '../common/decimal.js';
import { TransactionStatus } from '../common/transaction-status.js';

@ObjectType()
export class Transaction {
  @Field(() => Int)
  id!: number;

  @Field(() => Int, {
    nullable: true,
    description: 'Debited account; null for deposits.',
  })
  accountFromId!: number | null;

  @Field(() => Int, {
    nullable: true,
    description: 'Credited account; null for withdrawals.',
  })
  accountToId!: number | null;

  // Mutation results keep the positive amount stored in the ledger.
  // Only account history gives the debit a minus sign.
  @Field(() => DecimalScalar)
  amount!: Decimal;

  @Field(() => TransactionStatus)
  status!: TransactionStatus;

  @Field(() => Int, { nullable: true })
  parentId!: number | null;

  @Field()
  createdAt!: Date;
}
