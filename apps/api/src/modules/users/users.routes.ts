import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import {
  createUserSchema,
  listUsersQuerySchema,
  redistributePortfolioSchema,
  teamsQuerySchema,
  updateUserSchema,
} from '@nexus/shared';
import { requireRoles } from '../../middleware/authorize.js';
import {
  createUser,
  getTeamsOverview,
  listUsers,
  redistributeUserPortfolio,
  updateUser,
} from './users.service.js';

const idParamsSchema = z.object({ id: z.string().min(1) });

export async function registerUsersAndTeamsRoutes(app: FastifyInstance): Promise<void> {
  const typed = app.withTypeProvider<ZodTypeProvider>();

  typed.get(
    '/users',
    {
      preValidation: [app.authenticate, requireRoles('ADMIN', 'MANAGER')],
      schema: { querystring: listUsersQuerySchema },
    },
    async (request, reply) => {
      const result = await listUsers(app.prisma, request.actor!, request.query);
      return reply.status(200).send(result);
    },
  );

  typed.post(
    '/users',
    {
      preValidation: [app.authenticate, app.verifyCsrf, requireRoles('ADMIN')],
      schema: { body: createUserSchema },
    },
    async (request, reply) => {
      const user = await createUser(app.prisma, request.actor!, request.body, request.ip);
      return reply.status(201).send({ data: user });
    },
  );

  typed.patch(
    '/users/:id',
    {
      preValidation: [app.authenticate, app.verifyCsrf, requireRoles('ADMIN')],
      schema: { params: idParamsSchema, body: updateUserSchema },
    },
    async (request, reply) => {
      const user = await updateUser(
        app.prisma,
        request.actor!,
        request.params.id,
        request.body,
        request.ip,
      );
      return reply.status(200).send({ data: user });
    },
  );

  typed.post(
    '/users/redistribute',
    {
      preValidation: [app.authenticate, app.verifyCsrf, requireRoles('ADMIN', 'MANAGER')],
      schema: { body: redistributePortfolioSchema },
    },
    async (request, reply) => {
      const summary = await redistributeUserPortfolio(
        app.prisma,
        request.actor!,
        request.body,
        request.ip,
      );
      return reply.status(200).send({ data: summary });
    },
  );

  typed.get(
    '/teams',
    {
      preValidation: [app.authenticate, requireRoles('ADMIN', 'MANAGER')],
      schema: { querystring: teamsQuerySchema },
    },
    async (request, reply) => {
      const overview = await getTeamsOverview(app.prisma, request.actor!, request.query);
      return reply.status(200).send({ data: overview });
    },
  );
}
