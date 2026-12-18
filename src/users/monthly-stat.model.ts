import { Field, Int, ObjectType } from '@nestjs/graphql';
import { Decimal, DecimalScalar } from '../common/decimal.js';

@ObjectType({
  description:
    "A user's income and expense in one calendar month and currency.",
})
export class MonthlyStat {
  @Field({ description: 'Calendar month, YYYY-MM.' })
  month!: string;

  // A month can appear more than once when the user holds several currencies.
  @Field()
  currency!: string;

  @Field(() => DecimalScalar, {
    description:
      'Money received from other users or deposited, net of reversals.',
  })
  income!: Decimal;

  @Field(() => DecimalScalar, {
    description:
      'Money paid to other users or withdrawn, net of refunds. Negative in a month where refunds exceed spending.',
  })
  expense!: Decimal;

  @Field(() => Int, {
    description: 'Number of transactions counted in income and expense.',
  })
  count!: number;
}
