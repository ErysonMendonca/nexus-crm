import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import {
  createGoalSchema,
  listGoalsQuerySchema,
  updateGoalSchema,
} from '@nexus/shared';
import { requireRoles } from '../../middleware/authorize.js';
import {
  archiveGoal,
  createGoal,
  getGoalsOverview,
  updateGoal,
} from './goals.service.js';

const idParamsSchema = z.object({ id: z.string().min(1) });

export async function registerGoalRoutes(app: FastifyInstance): Promise<void> {
  const typed = app.withTypeProvider<ZodTypeProvider>();

  typed.get(
    '/goals',
    {
      preValidation: [app.authenticate],
      schema: { querystring: listGoalsQuerySchema },
    },
    async (request, reply) => {
      const overview = await getGoalsOverview(app.prisma, request.actor!, request.query);
      return reply.status(200).send({ data: overview });
    },
  );

  typed.post(
    '/goals',
    {
      preValidation: [app.authenticate, app.verifyCsrf, requireRoles('ADMIN', 'MANAGER')],
      schema: { body: createGoalSchema },
    },
    async (request, reply) => {
      const created = await createGoal(app.prisma, request.actor!, request.body, request.ip);
      return reply.status(201).send({ data: created });
    },
  );

  typed.patch(
    '/goals/:id',
    {
      preValidation: [app.authenticate, app.verifyCsrf, requireRoles('ADMIN', 'MANAGER')],
      schema: { params: idParamsSchema, body: updateGoalSchema },
    },
    async (request, reply) => {
      const updated = await updateGoal(
        app.prisma,
        request.actor!,
        request.params.id,
        request.body,
        request.ip,
      );
      return reply.status(200).send({ data: updated });
    },
  );

  typed.post(
    '/goals/:id/archive',
    {
      preValidation: [app.authenticate, app.verifyCsrf, requireRoles('ADMIN', 'MANAGER')],
      schema: { params: idParamsSchema },
    },
    async (request, reply) => {
      const archived = await archiveGoal(app.prisma, request.actor!, request.params.id, request.ip);
      return reply.status(200).send({ data: archived });
    },
  );
}
