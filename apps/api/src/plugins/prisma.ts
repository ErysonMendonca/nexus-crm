import { PrismaClient } from '@prisma/client';
import { isPostgresDatabase } from '../shared/db-filter.js';

export async function createConfiguredPrismaClient(databaseUrl?: string): Promise<PrismaClient> {
  const prisma = new PrismaClient(
    databaseUrl
      ? {
          datasources: {
            db: { url: databaseUrl },
          },
        }
      : undefined,
  );

  await prisma.$connect();

  if (!isPostgresDatabase(databaseUrl)) {
    await prisma.$queryRawUnsafe('PRAGMA foreign_keys = ON;');
    await prisma.$queryRawUnsafe('PRAGMA journal_mode = WAL;');
    await prisma.$queryRawUnsafe('PRAGMA synchronous = NORMAL;');
    await prisma.$queryRawUnsafe('PRAGMA busy_timeout = 5000;');
  }

  return prisma;
}
