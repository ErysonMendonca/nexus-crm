import { z } from 'zod';
import { AUDIT_ENTITY_TYPES, type AuditEntityType } from '../enums.js';

const optionalDate = z
  .string()
  .trim()
  .optional()
  .refine((v) => v === undefined || v === '' || !Number.isNaN(Date.parse(v)), {
    message: 'Data invalida.',
  });

export const listAuditLogsQuerySchema = z.object({
  entityType: z.enum(AUDIT_ENTITY_TYPES).optional(),
  action: z.string().trim().max(80).optional(),
  actorId: z.string().min(1).optional(),
  from: optionalDate,
  to: optionalDate,
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(30),
});

export type ListAuditLogsQuery = z.infer<typeof listAuditLogsQuerySchema>;

export interface AuditLogItemDto {
  id: string;
  organizationId: string;
  actorId: string;
  actorName: string;
  actorEmail: string;
  entityType: AuditEntityType;
  entityId: string;
  action: string;
  metadata: Record<string, unknown>;
  ipAddress: string | null;
  createdAt: string;
}
