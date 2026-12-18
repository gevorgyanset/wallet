import { GraphQLError, GraphQLScalarType, Kind } from 'graphql';
import { Prisma } from '../generated/prisma/client.js';

export type Decimal = Prisma.Decimal;
export const Decimal = Prisma.Decimal;

const DECIMAL_PATTERN = /^-?\d{1,16}(\.\d{1,2})?$/;

function parseDecimal(value: string): Decimal {
  if (!DECIMAL_PATTERN.test(value)) {
    throw new GraphQLError(`amount is not valid "${value}"`);
  }
  return new Decimal(value);
}

export const DecimalScalar = new GraphQLScalarType<Decimal, string>({
  name: 'Decimal',
  description: 'Decimal type',
  serialize(value) {
    if (!Decimal.isDecimal(value)) {
      throw new GraphQLError('the value is non-decimal');
    }
    return value.toFixed(2);
  },

  parseValue(value) {
    if (typeof value !== 'string') {
      throw new GraphQLError('Decimal must be a string ');
    }
    return parseDecimal(value);
  },
  // Numeric literals still have their original text here. JSON variables
  // need strings because a parsed number may already have lost precision.
  parseLiteral(ast) {
    if (
      ast.kind !== Kind.INT &&
      ast.kind !== Kind.STRING &&
      ast.kind !== Kind.FLOAT
    ) {
      throw new GraphQLError('Decimal literal must be a string or a number ');
    }
    return parseDecimal(ast.value);
  },
});
