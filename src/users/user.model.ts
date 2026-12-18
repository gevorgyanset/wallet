import { Field, Int, ObjectType } from '@nestjs/graphql';

// UsersResolver loads accounts and monthly stats only when requested.
@ObjectType()
export class User {
  @Field(() => Int)
  id!: number;

  @Field()
  name!: string;
}
