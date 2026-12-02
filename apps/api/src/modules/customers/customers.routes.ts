import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import {
  createCustomerSchema,
  listCustomersQuerySchema,
  transferCustomerSchema,
  updateCustomerSchema,
} from '@nexus/shared';
import { requireRoles } from '../../middleware/authorize.js';
import {
  archiveCustomer,
  createCustomer,
  getCustomerDetail,
  listCustomers,
  restoreCustomer,
  transferCustomerOwner,
  updateCustomer,
} from './customers.service.js';

const idParamsSchema = z.object({ id: z.string().min(1) });

export async function registerCustomerRoutes(app: FastifyInstance): Promise<void> {
  const typed = app.withTypeProvider<ZodTypeProvider>();

  typed.get(
    '/customers',
    {
      preValidation: [app.authenticate],
      schema: { querystring: listCustomersQuerySchema },
    },
    async (request, reply) => {
      const result = await listCustomers(app.prisma, request.actor!, request.query);
      return reply.status(200).send(result);
    },
  );

  typed.post(
    '/customers',
    {
      preValidation: [app.authenticate, app.verifyCsrf],
      schema: { body: createCustomerSchema },
    },
    async (request, reply) => {
      const { customer, warnings } = await createCustomer(
        app.prisma,
        request.actor!,
        request.body,
        request.ip,
      );
      return reply.status(201).send({
        data: customer,
        ...(warnings.length > 0 ? { warnings } : {}),
      });
    },
  );

  typed.get(
    '/customers/:id',
    {
      preValidation: [app.authenticate],
      schema: { params: idParamsSchema },
    },
    async (request, reply) => {
      const detail = await getCustomerDetail(app.prisma, request.actor!, request.params.id);
      return reply.status(200).send({ data: detail });
    },
  );

  typed.patch(
    '/customers/:id',
    {
      preValidation: [app.authenticate, app.verifyCsrf],
      schema: { params: idParamsSchema, body: updateCustomerSchema },
    },
    async (request, reply) => {
      const { customer, warnings } = await updateCustomer(
        app.prisma,
        request.actor!,
        request.params.id,
        request.body,
        request.ip,
      );
      return reply.status(200).send({
        data: customer,
        ...(warnings.length > 0 ? { warnings } : {}),
      });
    },
  );

  typed.post(
    '/customers/:id/archive',
    {
      preValidation: [app.authenticate, app.verifyCsrf],
      schema: { params: idParamsSchema },
    },
    async (request, reply) => {
      const customer = await archiveCustomer(
        app.prisma,
        request.actor!,
        request.params.id,
        request.ip,
      );
      return reply.status(200).send({ data: customer });
    },
  );

  typed.post(
    '/customers/:id/restore',
    {
      preValidation: [app.authenticate, app.verifyCsrf],
      schema: { params: idParamsSchema },
    },
    async (request, reply) => {
      const customer = await restoreCustomer(
        app.prisma,
        request.actor!,
        request.params.id,
        request.ip,
      );
      return reply.status(200).send({ data: customer });
    },
  );

  typed.post(
    '/customers/:id/transfer',
    {
      preValidation: [app.authenticate, app.verifyCsrf, requireRoles('ADMIN', 'MANAGER')],
      schema: { params: idParamsSchema, body: transferCustomerSchema },
    },
    async (request, reply) => {
      const result = await transferCustomerOwner(
        app.prisma,
        request.actor!,
        request.params.id,
        request.body,
        request.ip,
      );
      return reply.status(200).send({
        data: result.customer,
        meta: { transferredDealsCount: result.transferredDealsCount },
      });
    },
  );
}
