import { Catch } from '@nestjs/common';
import { GqlExceptionFilter } from '@nestjs/graphql';
import { GraphQLError } from 'graphql';

export type WalletErrorCode =
  'BAD_USER_INPUT' | 'NOT_FOUND' | 'INSUFFICIENT_FUNDS' | 'CURRENCY_MISMATCH';

export class WalletError extends GraphQLError {
  constructor(code: WalletErrorCode, message: string) {
    super(message, { extensions: { code } });
  }
}

// Keep the wallet error code intact for GraphQL clients.
@Catch(WalletError)
export class WalletErrorFilter implements GqlExceptionFilter {
  catch(error: WalletError): WalletError {
    return error;
  }
}
