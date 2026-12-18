import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { User } from './user.model.js';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  findByName(name: string): Promise<User | null> {
    // A missing name maps to null on the nullable GraphQL user field.
    return this.prisma.user.findUnique({ where: { name } });
  }
}
