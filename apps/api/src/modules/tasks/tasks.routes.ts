import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import {
  createTaskSchema,
  listTasksQuerySchema,
  updateTaskSchema,
} from '@nexus/shared';
import {
  completeTask,
  createTask,
  listTasks,
  reopenTask,
  updateTask,
} from './tasks.service.js';

const idParamsSchema = z.object({ id: z.string().min(1) });

export async function registerTaskRoutes(app: FastifyInstance): Promise<void> {
  const typed = app.withTypeProvider<ZodTypeProvider>();

  typed.get(
    '/tasks',
    {
      preValidation: [app.authenticate],
      schema: { querystring: listTasksQuerySchema },
    },
    async (request, reply) => {
      const result = await listTasks(app.prisma, request.actor!, request.query);
      return reply.status(200).send(result);
    },
  );

  typed.post(
    '/tasks',
    {
      preValidation: [app.authenticate, app.verifyCsrf],
      schema: { body: createTaskSchema },
    },
    async (request, reply) => {
      const task = await createTask(app.prisma, request.actor!, request.body, request.ip);
      return reply.status(201).send({ data: task });
    },
  );

  typed.patch(
    '/tasks/:id',
    {
      preValidation: [app.authenticate, app.verifyCsrf],
      schema: { params: idParamsSchema, body: updateTaskSchema },
    },
    async (request, reply) => {
      const task = await updateTask(
        app.prisma,
        request.actor!,
        request.params.id,
        request.body,
        request.ip,
      );
      return reply.status(200).send({ data: task });
    },
  );

  typed.post(
    '/tasks/:id/complete',
    {
      preValidation: [app.authenticate, app.verifyCsrf],
      schema: { params: idParamsSchema },
    },
    async (request, reply) => {
      const task = await completeTask(app.prisma, request.actor!, request.params.id, request.ip);
      return reply.status(200).send({ data: task });
    },
  );

  typed.post(
    '/tasks/:id/reopen',
    {
      preValidation: [app.authenticate, app.verifyCsrf],
      schema: { params: idParamsSchema },
    },
    async (request, reply) => {
      const task = await reopenTask(app.prisma, request.actor!, request.params.id, request.ip);
      return reply.status(200).send({ data: task });
    },
  );
}
