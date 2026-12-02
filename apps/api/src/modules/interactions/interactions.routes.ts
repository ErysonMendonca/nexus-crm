import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import {
  createInteractionSchema,
  listInteractionsQuerySchema,
} from '@nexus/shared';
import {
  createCustomerInteraction,
  listCustomerInteractions,
} from './interactions.service.js';

const customerIdParamsSchema = z.object({ id: z.string().min(1) });

export async function registerInteractionRoutes(app: FastifyInstance): Promise<void> {
  const typed = app.withTypeProvider<ZodTypeProvider>();

  typed.get(
    '/customers/:id/interactions',
    {
      preValidation: [app.authenticate],
      schema: {
        params: customerIdParamsSchema,
        querystring: listInteractionsQuerySchema,
      },
    },
    async (request, reply) => {
      const result = await listCustomerInteractions(
        app.prisma,
        request.actor!,
        request.params.id,
        request.query,
      );
      return reply.status(200).send(result);
    },
  );

  typed.post(
    '/customers/:id/interactions',
    {
      preValidation: [app.authenticate, app.verifyCsrf],
      schema: {
        params: customerIdParamsSchema,
        body: createInteractionSchema,
      },
    },
    async (request, reply) => {
      const interaction = await createCustomerInteraction(
        app.prisma,
        request.actor!,
        request.params.id,
        request.body,
        request.ip,
      );
      return reply.status(201).send({ data: interaction });
    },
  );
}
