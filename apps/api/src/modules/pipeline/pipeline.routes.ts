import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import {
  createPipelineStageSchema,
  deletePipelineStageQuerySchema,
  reorderPipelineStagesSchema,
  updatePipelineStageSchema,
} from '@nexus/shared';
import { requireRoles } from '../../middleware/authorize.js';
import {
  createPipelineStage,
  deletePipelineStage,
  listPipelineStages,
  reorderPipelineStages,
  updatePipelineStage,
} from './pipeline.service.js';

const idParamsSchema = z.object({ id: z.string().min(1) });

export async function registerPipelineRoutes(app: FastifyInstance): Promise<void> {
  const typed = app.withTypeProvider<ZodTypeProvider>();

  typed.get(
    '/pipeline/stages',
    {
      preValidation: [app.authenticate],
    },
    async (request, reply) => {
      const stages = await listPipelineStages(app.prisma, request.actor!.organizationId);
      return reply.status(200).send({ data: stages });
    },
  );

  typed.post(
    '/pipeline/stages',
    {
      preValidation: [app.authenticate, app.verifyCsrf, requireRoles('ADMIN')],
      schema: { body: createPipelineStageSchema },
    },
    async (request, reply) => {
      const stage = await createPipelineStage(app.prisma, request.actor!, request.body, request.ip);
      return reply.status(201).send({ data: stage });
    },
  );

  typed.patch(
    '/pipeline/stages/:id',
    {
      preValidation: [app.authenticate, app.verifyCsrf, requireRoles('ADMIN')],
      schema: { params: idParamsSchema, body: updatePipelineStageSchema },
    },
    async (request, reply) => {
      const stage = await updatePipelineStage(
        app.prisma,
        request.actor!,
        request.params.id,
        request.body,
        request.ip,
      );
      return reply.status(200).send({ data: stage });
    },
  );

  typed.post(
    '/pipeline/stages/reorder',
    {
      preValidation: [app.authenticate, app.verifyCsrf, requireRoles('ADMIN')],
      schema: { body: reorderPipelineStagesSchema },
    },
    async (request, reply) => {
      const stages = await reorderPipelineStages(
        app.prisma,
        request.actor!,
        request.body,
        request.ip,
      );
      return reply.status(200).send({ data: stages });
    },
  );

  typed.delete(
    '/pipeline/stages/:id',
    {
      preValidation: [app.authenticate, app.verifyCsrf, requireRoles('ADMIN')],
      schema: {
        params: idParamsSchema,
        querystring: deletePipelineStageQuerySchema,
      },
    },
    async (request, reply) => {
      const body = request.body as { transferToStageId?: string } | undefined;
      const transferId = request.query.transferToStageId ?? body?.transferToStageId;

      await deletePipelineStage(
        app.prisma,
        request.actor!,
        request.params.id,
        transferId,
        request.ip,
      );
      return reply.status(204).send();
    },
  );
}
