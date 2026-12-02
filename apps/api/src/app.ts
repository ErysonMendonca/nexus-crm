import Fastify, { type FastifyInstance } from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import jwt from '@fastify/jwt';
import rateLimit from '@fastify/rate-limit';
import {
  serializerCompiler,
  validatorCompiler,
} from 'fastify-type-provider-zod';
import type { PrismaClient } from '@prisma/client';
import type { AppEnv } from './config/env.js';
import { createAuthenticateHook } from './middleware/authenticate.js';
import { createCsrfDoubleSubmitHook } from './middleware/csrf.js';
import { globalErrorHandler } from './middleware/error-handler.js';
import { registerAuthRoutes } from './modules/auth/auth.routes.js';
import { registerAssignableUsersRoutes } from './modules/users/assignable.routes.js';
import { registerUsersAndTeamsRoutes } from './modules/users/users.routes.js';
import { registerCustomerRoutes } from './modules/customers/customers.routes.js';
import { registerPipelineRoutes } from './modules/pipeline/pipeline.routes.js';
import { registerDealRoutes } from './modules/deals/deals.routes.js';
import { registerInteractionRoutes } from './modules/interactions/interactions.routes.js';
import { registerDashboardRoutes } from './modules/reports/dashboard.routes.js';
import { registerReportRoutes } from './modules/reports/reports.routes.js';
import { registerGoalRoutes } from './modules/goals/goals.routes.js';
import { registerTaskRoutes } from './modules/tasks/tasks.routes.js';
import { registerOrganizationRoutes } from './modules/organizations/organizations.routes.js';
import { registerAuditRoutes } from './modules/audit/audit.routes.js';

export interface RateLimitConfig {
  globalMax: number;
  globalWindowMs: number;
  loginMax: number;
  loginWindowMs: number;
  changePasswordMax: number;
  changePasswordWindowMs: number;
}

export interface BuildAppOptions {
  env: AppEnv;
  prisma: PrismaClient;
  rateLimitOverrides?: Partial<RateLimitConfig>;
}

declare module 'fastify' {
  interface FastifyInstance {
    env: AppEnv;
    prisma: PrismaClient;
    rateLimitConfig: RateLimitConfig;
    authenticate: ReturnType<typeof createAuthenticateHook>;
    verifyCsrf: ReturnType<typeof createCsrfDoubleSubmitHook>;
  }
}

export async function buildApp(options: BuildAppOptions): Promise<FastifyInstance> {
  const { env, prisma } = options;

  const rateLimitConfig: RateLimitConfig = {
    globalMax: env.NODE_ENV === 'test' ? 1000 : 120,
    globalWindowMs: 60_000,
    loginMax: 5,
    loginWindowMs: 15 * 60_000,
    changePasswordMax: 5,
    changePasswordWindowMs: 15 * 60_000,
    ...options.rateLimitOverrides,
  };

  const app = Fastify({
    logger:
      env.NODE_ENV === 'test'
        ? false
        : {
            level: env.LOG_LEVEL,
            redact: {
              paths: [
                'req.headers.cookie',
                'req.headers.authorization',
                'req.body.password',
                'req.body.currentPassword',
                'req.body.newPassword',
              ],
              censor: '[REDACTED]',
            },
          },
    trustProxy: env.TRUST_PROXY,
  });

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  app.decorate('env', env);
  app.decorate('prisma', prisma);
  app.decorate('rateLimitConfig', rateLimitConfig);
  app.decorate('authenticate', createAuthenticateHook(app));
  app.decorate('verifyCsrf', createCsrfDoubleSubmitHook(env));

  await app.register(helmet, {
    contentSecurityPolicy: false,
    frameguard: { action: 'deny' },
  });

  await app.register(cors, {
    origin: env.CORS_ORIGIN,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'X-CSRF-Token'],
  });

  await app.register(cookie);

  await app.register(jwt, {
    secret: env.JWT_ACCESS_SECRET,
  });

  await app.register(rateLimit, {
    global: true,
    max: rateLimitConfig.globalMax,
    timeWindow: rateLimitConfig.globalWindowMs,
  });

  app.setErrorHandler(globalErrorHandler);

  app.register(
    async (api) => {
      api.get('/health', async (_request, reply) => {
        await prisma.$queryRawUnsafe('SELECT 1');
        return reply.status(200).send({
          status: 'ok',
          db: 'up',
          timestamp: new Date().toISOString(),
        });
      });

      await registerAuthRoutes(api);
      await registerAssignableUsersRoutes(api);
      await registerUsersAndTeamsRoutes(api);
      await registerCustomerRoutes(api);
      await registerPipelineRoutes(api);
      await registerDealRoutes(api);
      await registerInteractionRoutes(api);
      await registerDashboardRoutes(api);
      await registerReportRoutes(api);
      await registerGoalRoutes(api);
      await registerTaskRoutes(api);
      await registerOrganizationRoutes(api);
      await registerAuditRoutes(api);
    },
    { prefix: '/api/v1' },
  );

  return app;
}
