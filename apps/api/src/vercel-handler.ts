import type { IncomingMessage, ServerResponse } from 'node:http';
import type { FastifyInstance } from 'fastify';
import { parseEnv } from './config/env.js';
import { createConfiguredPrismaClient } from './plugins/prisma.js';
import { buildApp } from './app.js';

let appPromise: Promise<FastifyInstance> | null = null;

function getApp(): Promise<FastifyInstance> {
  if (!appPromise) {
    appPromise = (async () => {
      const env = parseEnv(process.env);
      const prisma = await createConfiguredPrismaClient(env.DATABASE_URL);
      const app = await buildApp({ env, prisma });
      await app.ready();
      return app;
    })().catch((err) => {
      appPromise = null;
      throw err;
    });
  }
  return appPromise;
}

export async function handleVercelRequest(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  const app = await getApp();
  app.server.emit('request', req, res);
}
