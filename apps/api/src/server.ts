import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { parseEnv } from './config/env.js';
import { createConfiguredPrismaClient } from './plugins/prisma.js';
import { buildApp } from './app.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../.env') });

async function start(): Promise<void> {
  const env = parseEnv(process.env);
  const prisma = await createConfiguredPrismaClient(env.DATABASE_URL);
  const app = await buildApp({ env, prisma });

  const shutdown = async (signal: string) => {
    app.log.info({ signal }, 'Encerrando Nexus CRM API...');
    await app.close();
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  await app.listen({ host: env.HOST, port: env.PORT });
}

start().catch((err) => {
  console.error('Falha ao iniciar Nexus CRM API:', err);
  process.exit(1);
});
