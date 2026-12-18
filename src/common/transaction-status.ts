import { registerEnumType } from '@nestjs/graphql';
import { TransactionStatus } from '../generated/prisma/client.js';

// Register the Prisma enum once so both transaction types share it.
registerEnumType(TransactionStatus, { name: 'TransactionStatus' });

export { TransactionStatus };
