import { PrismaClient } from '@prisma/client';

export const createPrisma = () => new PrismaClient();
export type { PrismaClient };
