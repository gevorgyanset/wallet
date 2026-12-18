import { ApolloServerPluginLandingPageLocalDefault } from '@apollo/server/plugin/landingPage/default';
import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import { Logger, Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { GraphQLModule } from '@nestjs/graphql';
import { AccountsModule } from './accounts/accounts.module.js';
import { LoadersFactory } from './accounts/loaders.js';
import { WalletErrorFilter } from './common/errors.js';
import { HealthController } from './health/health.controller.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { TransactionsModule } from './transactions/transactions.module.js';
import { UsersModule } from './users/users.module.js';

const logger = new Logger('GraphQL');

@Module({
  imports: [
    PrismaModule,
    AccountsModule,
    UsersModule,
    TransactionsModule,
    GraphQLModule.forRootAsync<ApolloDriverConfig>({
      driver: ApolloDriver,
      imports: [AccountsModule],
      inject: [LoadersFactory],
      useFactory: (loaders: LoadersFactory) => ({
        autoSchemaFile: true,
        sortSchema: true,
        playground: false,
        plugins: [ApolloServerPluginLandingPageLocalDefault()],
        // Each request gets a fresh cache, even on the same HTTP connection.
        context: () => ({ loaders: loaders.create() }),
        // Unexpected errors (database, bugs) are logged, not sent to clients.
        formatError: (formatted, error) => {
          if (formatted.extensions?.code !== 'INTERNAL_SERVER_ERROR') {
            return formatted;
          }
          logger.error(error);
          return {
            message: 'Internal server error',
            extensions: { code: 'INTERNAL_SERVER_ERROR' },
          };
        },
      }),
    }),
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_FILTER, useClass: WalletErrorFilter }],
})
export class AppModule {}
