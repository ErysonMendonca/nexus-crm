import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import {
  createDealSchema,
  listDealsQuerySchema,
  moveDealSchema,
  transferDealSchema,
  updateDealSchema,
} from '@nexus/shared';
import { requireRoles } from '../../middleware/authorize.js';
import {
  archiveDeal,
  createDeal,
  getDealDetail,
  getDealHistory,
  listDeals,
  moveDealStage,
  restoreDeal,
  transferDealOwner,
  updateDeal,
} from './deals.service.js';

const idParamsSchema = z.object({ id: z.string().min(1) });

export async function registerDealRoutes(app: FastifyInstance): Promise<void> {
  const typed = app.withTypeProvider<ZodTypeProvider>();

  typed.get(
    '/deals',
    {
      preValidation: [app.authenticate],
      schema: { querystring: listDealsQuerySchema },
    },
    async (request, reply) => {
      const result = await listDeals(app.prisma, request.actor!, request.query);
      return reply.status(200).send(result);
    },
  );

  typed.post(
    '/deals',
    {
      preValidation: [app.authenticate, app.verifyCsrf],
      schema: { body: createDealSchema },
    },
    async (request, reply) => {
      const deal = await createDeal(app.prisma, request.actor!, request.body, request.ip);
      return reply.status(201).send({ data: deal });
    },
  );

  typed.get(
    '/deals/:id',
    {
      preValidation: [app.authenticate],
      schema: { params: idParamsSchema },
    },
    async (request, reply) => {
      const detail = await getDealDetail(app.prisma, request.actor!, request.params.id);
      return reply.status(200).send({ data: detail });
    },
  );

  typed.patch(
    '/deals/:id',
    {
      preValidation: [app.authenticate, app.verifyCsrf],
      schema: { params: idParamsSchema, body: updateDealSchema },
    },
    async (request, reply) => {
      const deal = await updateDeal(
        app.prisma,
        request.actor!,
        request.params.id,
        request.body,
        request.ip,
      );
      return reply.status(200).send({ data: deal });
    },
  );

  typed.post(
    '/deals/:id/move',
    {
      preValidation: [app.authenticate, app.verifyCsrf],
      schema: { params: idParamsSchema, body: moveDealSchema },
    },
    async (request, reply) => {
      const deal = await moveDealStage(
        app.prisma,
        request.actor!,
        request.params.id,
        request.body,
        request.ip,
      );
      return reply.status(200).send({ data: deal });
    },
  );

  typed.post(
    '/deals/:id/transfer',
    {
      preValidation: [app.authenticate, app.verifyCsrf, requireRoles('ADMIN', 'MANAGER')],
      schema: { params: idParamsSchema, body: transferDealSchema },
    },
    async (request, reply) => {
      const deal = await transferDealOwner(
        app.prisma,
        request.actor!,
        request.params.id,
        request.body,
        request.ip,
      );
      return reply.status(200).send({ data: deal });
    },
  );

  typed.post(
    '/deals/:id/archive',
    {
      preValidation: [app.authenticate, app.verifyCsrf],
      schema: { params: idParamsSchema },
    },
    async (request, reply) => {
      const deal = await archiveDeal(app.prisma, request.actor!, request.params.id, request.ip);
      return reply.status(200).send({ data: deal });
    },
  );

  typed.post(
    '/deals/:id/restore',
    {
      preValidation: [app.authenticate, app.verifyCsrf],
      schema: { params: idParamsSchema },
    },
    async (request, reply) => {
      const deal = await restoreDeal(app.prisma, request.actor!, request.params.id, request.ip);
      return reply.status(200).send({ data: deal });
    },
  );

  typed.get(
    '/deals/:id/history',
    {
      preValidation: [app.authenticate],
      schema: { params: idParamsSchema },
    },
    async (request, reply) => {
      const history = await getDealHistory(app.prisma, request.actor!, request.params.id);
      return reply.status(200).send({ data: history });
    },
  );
}
