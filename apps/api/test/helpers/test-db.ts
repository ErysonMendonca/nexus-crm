import { execSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { PrismaClient } from '@prisma/client';
import type { AppEnv } from '../../src/config/env.js';
import { parseEnv } from '../../src/config/env.js';
import { createConfiguredPrismaClient } from '../../src/plugins/prisma.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const apiRoot = path.resolve(__dirname, '../..');
const testDbDir = path.join(apiRoot, 'test-db');

export interface TestDbContext {
  prisma: PrismaClient;
  env: AppEnv;
  dbFilePath: string;
  cleanup: () => Promise<void>;
}

export async function createTestDb(suiteName: string): Promise<TestDbContext> {
  fs.mkdirSync(testDbDir, { recursive: true });
  const uniqueSuffix = `${suiteName}-${crypto.randomBytes(6).toString('hex')}.db`;
  const dbFilePath = path.join(testDbDir, uniqueSuffix);
  const databaseUrl = `file:${dbFilePath.replace(/\\/g, '/')}`;

  execSync('npx prisma migrate deploy', {
    cwd: apiRoot,
    env: {
      ...process.env,
      DATABASE_URL: databaseUrl,
    },
    stdio: 'pipe',
  });

  const env = parseEnv({
    NODE_ENV: 'test',
    PORT: '3399',
    HOST: '127.0.0.1',
    DATABASE_URL: databaseUrl,
    JWT_ACCESS_SECRET: 'test-secret-key-with-more-than-thirty-two-characters-123456',
    ACCESS_TOKEN_TTL_SECONDS: '900',
    REFRESH_TOKEN_TTL_DAYS: '7',
    CORS_ORIGIN: 'http://localhost:5173,http://127.0.0.1:5173',
    COOKIE_SECURE: 'false',
    DEFAULT_TIMEZONE: 'America/Recife',
    LOG_LEVEL: 'silent',
  });

  const prisma = await createConfiguredPrismaClient(databaseUrl);

  return {
    prisma,
    env,
    dbFilePath,
    cleanup: async () => {
      await prisma.$disconnect();
      for (const suffix of ['', '-wal', '-shm', '-journal']) {
        const target = `${dbFilePath}${suffix}`;
        if (fs.existsSync(target)) {
          try {
            fs.unlinkSync(target);
          } catch {
            // Ignora lock transitorio do Windows apos disconnect
          }
        }
      }
    },
  };
}

export function extractCookiesMap(setCookieHeader: string | string[] | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!setCookieHeader) return cookies;
  const list = Array.isArray(setCookieHeader) ? setCookieHeader : [setCookieHeader];
  for (const item of list) {
    const firstPart = item.split(';')[0];
    if (!firstPart) continue;
    const eqIndex = firstPart.indexOf('=');
    if (eqIndex <= 0) continue;
    const name = firstPart.slice(0, eqIndex).trim();
    const value = firstPart.slice(eqIndex + 1).trim();
    cookies[name] = value;
  }
  return cookies;
}

export function buildCookieHeader(cookies: Record<string, string>): string {
  return Object.entries(cookies)
    .filter(([, value]) => value.length > 0)
    .map(([name, value]) => `${name}=${value}`)
    .join('; ');
}
