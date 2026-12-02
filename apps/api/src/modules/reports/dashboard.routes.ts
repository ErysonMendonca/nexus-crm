import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { dashboardQuerySchema } from '@nexus/shared';
import { getDashboardMetrics } from './metrics.service.js';

export async function registerDashboardRoutes(app: FastifyInstance): Promise<void> {
  const typed = app.withTypeProvider<ZodTypeProvider>();

  typed.get(
    '/dashboard',
    {
      preValidation: [app.authenticate],
      schema: {
        querystring: dashboardQuerySchema,
      },
    },
    async (request, reply) => {
      const data = await getDashboardMetrics(app.prisma, request.actor!, request.query);
      return reply.status(200).send({ data });
    },
  );
}
