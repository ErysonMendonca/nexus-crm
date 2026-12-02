import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { updateOrganizationSchema } from '@nexus/shared';
import { requireRoles } from '../../middleware/authorize.js';
import { recordAuditLog } from '../audit/audit.service.js';

export async function registerOrganizationRoutes(app: FastifyInstance): Promise<void> {
  const typed = app.withTypeProvider<ZodTypeProvider>();

  typed.get(
    '/organization',
    {
      preValidation: [app.authenticate],
    },
    async (request, reply) => {
      const org = await app.prisma.organization.findUniqueOrThrow({
        where: { id: request.actor!.organizationId },
      });

      return reply.status(200).send({
        data: {
          id: org.id,
          name: org.name,
          slug: org.slug,
          timezone: org.timezone,
          currency: org.currency,
        },
      });
    },
  );

  typed.patch(
    '/organization',
    {
      preValidation: [app.authenticate, app.verifyCsrf, requireRoles('ADMIN')],
      schema: { body: updateOrganizationSchema },
    },
    async (request, reply) => {
      const actor = request.actor!;
      const updated = await app.prisma.$transaction(async (tx) => {
        const saved = await tx.organization.update({
          where: { id: actor.organizationId },
          data: {
            ...(request.body.name !== undefined ? { name: request.body.name } : {}),
            ...(request.body.timezone !== undefined ? { timezone: request.body.timezone } : {}),
          },
        });

        await recordAuditLog(tx, {
          organizationId: actor.organizationId,
          actorId: actor.userId,
          entityType: 'ORGANIZATION',
          entityId: saved.id,
          action: 'ORGANIZATION_UPDATED',
          metadata: {
            name: saved.name,
            timezone: saved.timezone,
          },
          ipAddress: request.ip,
        });

        return saved;
      });

      return reply.status(200).send({
        data: {
          id: updated.id,
          name: updated.name,
          slug: updated.slug,
          timezone: updated.timezone,
          currency: updated.currency,
        },
      });
    },
  );
}
