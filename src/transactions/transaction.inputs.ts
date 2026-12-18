import { Field, InputType, Int } from '@nestjs/graphql';
import { Decimal, DecimalScalar } from '../common/decimal.js';

// All three mutations take positive amounts. The account IDs determine
// which side of the transaction gets debited.
@InputType()
export class DepositInput {
  @Field(() => Int)
  accountId!: number;

  @Field(() => DecimalScalar)
  amount!: Decimal;
}

@InputType()
export class WithdrawInput {
  @Field(() => Int)
  accountId!: number;

  @Field(() => DecimalScalar)
  amount!: Decimal;
}

@InputType()
export class TransferInput {
  @Field(() => Int)
  fromAccountId!: number;

  @Field(() => Int)
  toAccountId!: number;

  @Field(() => DecimalScalar)
  amount!: Decimal;
}
