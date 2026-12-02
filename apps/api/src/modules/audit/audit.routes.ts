import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import type { Prisma } from '@prisma/client';
import {
  listAuditLogsQuerySchema,
  type AuditEntityType,
  type AuditLogItemDto,
} from '@nexus/shared';
import { textContains } from '../../shared/db-filter.js';
import { canAccessUserScope } from '../../shared/scope.js';

export async function registerAuditRoutes(app: FastifyInstance): Promise<void> {
  const typed = app.withTypeProvider<ZodTypeProvider>();

  typed.get(
    '/audit-logs',
    {
      preValidation: [app.authenticate],
      schema: { querystring: listAuditLogsQuerySchema },
    },
    async (request, reply) => {
      const actor = request.actor!;
      const query = request.query;

      const where: Prisma.AuditLogWhereInput = {
        organizationId: actor.organizationId,
        ...(actor.visibleUserIds !== null ? { actorId: { in: actor.visibleUserIds } } : {}),
      };

      if (query.actorId) {
        if (!canAccessUserScope(actor, query.actorId)) {
          return reply.status(200).send({
            data: [],
            meta: { page: query.page, pageSize: query.pageSize, total: 0, totalPages: 0 },
          });
        }
        where.actorId = query.actorId;
      }

      if (query.entityType) where.entityType = query.entityType;
      if (query.action) where.action = textContains(query.action);

      if (query.from || query.to) {
        where.createdAt = {
          ...(query.from ? { gte: new Date(query.from) } : {}),
          ...(query.to ? { lte: new Date(query.to) } : {}),
        };
      }

      const [total, rows] = await Promise.all([
        app.prisma.auditLog.count({ where }),
        app.prisma.auditLog.findMany({
          where,
          include: {
            actor: { select: { name: true, email: true } },
          },
          orderBy: { createdAt: 'desc' },
          skip: (query.page - 1) * query.pageSize,
          take: query.pageSize,
        }),
      ]);

      const data: AuditLogItemDto[] = rows.map((r) => {
        let parsedMeta: Record<string, unknown> = {};
        try {
          parsedMeta = JSON.parse(r.metadataJson) as Record<string, unknown>;
        } catch {
          parsedMeta = {};
        }
        return {
          id: r.id,
          organizationId: r.organizationId,
          actorId: r.actorId,
          actorName: r.actor.name,
          actorEmail: r.actor.email,
          entityType: r.entityType as AuditEntityType,
          entityId: r.entityId,
          action: r.action,
          metadata: parsedMeta,
          ipAddress: r.ipAddress,
          createdAt: r.createdAt.toISOString(),
        };
      });

      return reply.status(200).send({
        data,
        meta: {
          page: query.page,
          pageSize: query.pageSize,
          total,
          totalPages: total === 0 ? 0 : Math.ceil(total / query.pageSize),
        },
      });
    },
  );
}
