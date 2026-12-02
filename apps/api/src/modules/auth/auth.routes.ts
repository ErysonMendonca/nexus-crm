import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import {
  changePasswordSchema,
  getPermissionsForRole,
  loginSchema,
  updatePreferencesSchema,
} from '@nexus/shared';
import { clearAuthCookies, COOKIE_NAMES, setAuthCookies } from './cookies.js';
import {
  changeUserPassword,
  loginWithEmailPassword,
  logoutSession,
  rotateRefreshSession,
  updateUserPreferences,
} from './auth.service.js';
import { createOriginCheckHook } from '../../middleware/csrf.js';
import { Errors } from '../../shared/http-error.js';

export async function registerAuthRoutes(app: FastifyInstance): Promise<void> {
  const typed = app.withTypeProvider<ZodTypeProvider>();
  const originCheck = createOriginCheckHook(app.env);

  typed.post(
    '/auth/login',
    {
      preHandler: [originCheck],
      config: {
        rateLimit: {
          hook: 'preValidation',
          max: app.rateLimitConfig.loginMax,
          timeWindow: app.rateLimitConfig.loginWindowMs,
          keyGenerator: (request) => {
            const body = request.body as { email?: string } | undefined;
            const normalizedEmail =
              typeof body?.email === 'string' ? body.email.trim().toLowerCase() : 'unknown';
            return `${request.ip}:${normalizedEmail}`;
          },
        },
      },
      schema: {
        body: loginSchema,
      },
    },
    async (request, reply) => {
      const result = await loginWithEmailPassword(app, request.body, {
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'] ?? null,
      });

      setAuthCookies(reply, app.env, result.tokens);
      return reply.status(200).send({ data: result.me });
    },
  );

  typed.post(
    '/auth/refresh',
    {
      preHandler: [originCheck],
    },
    async (request, reply) => {
      const rawRefresh = request.cookies[COOKIE_NAMES.REFRESH];
      if (!rawRefresh) {
        clearAuthCookies(reply, app.env);
        throw Errors.unauthorized('Refresh token ausente.', 'SESSION_EXPIRED');
      }

      try {
        const result = await rotateRefreshSession(app, rawRefresh, {
          ipAddress: request.ip,
          userAgent: request.headers['user-agent'] ?? null,
        });
        setAuthCookies(reply, app.env, result.tokens);
        return reply.status(200).send({ data: { refreshed: true } });
      } catch (err) {
        clearAuthCookies(reply, app.env);
        throw err;
      }
    },
  );

  typed.post(
    '/auth/logout',
    {
      preValidation: [app.authenticate, app.verifyCsrf],
    },
    async (request, reply) => {
      await logoutSession(app, {
        sessionId: request.sessionId!,
        userId: request.actor!.userId,
        organizationId: request.actor!.organizationId,
        ipAddress: request.ip,
      });

      clearAuthCookies(reply, app.env);
      return reply.status(204).send();
    },
  );

  typed.get(
    '/auth/me',
    {
      preValidation: [app.authenticate],
    },
    async (request, reply) => {
      const user = request.authUser!;
      const organization = request.authOrganization!;
      return reply.status(200).send({
        data: {
          user,
          organization,
          permissions: getPermissionsForRole(user.role),
        },
      });
    },
  );

  typed.post(
    '/auth/change-password',
    {
      preValidation: [app.authenticate, app.verifyCsrf],
      config: {
        rateLimit: {
          hook: 'preHandler',
          max: app.rateLimitConfig.changePasswordMax,
          timeWindow: app.rateLimitConfig.changePasswordWindowMs,
          keyGenerator: (request) => request.actor?.userId ?? request.ip,
        },
      },
      schema: {
        body: changePasswordSchema,
      },
    },
    async (request, reply) => {
      const result = await changeUserPassword(app, {
        userId: request.actor!.userId,
        organizationId: request.actor!.organizationId,
        currentSessionId: request.sessionId!,
        input: request.body,
        ipAddress: request.ip,
      });

      setAuthCookies(reply, app.env, result.tokens);
      return reply.status(200).send({ data: { updated: true } });
    },
  );

  typed.patch(
    '/auth/preferences',
    {
      preValidation: [app.authenticate, app.verifyCsrf],
      schema: {
        body: updatePreferencesSchema,
      },
    },
    async (request, reply) => {
      const updatedUser = await updateUserPreferences(app, {
        userId: request.actor!.userId,
        organizationId: request.actor!.organizationId,
        input: request.body,
        ipAddress: request.ip,
      });

      return reply.status(200).send({ data: updatedUser });
    },
  );
}
