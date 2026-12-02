import type { Prisma, PrismaClient } from '@prisma/client';
import type { AuditEntityType } from '@nexus/shared';

const SENSITIVE_KEY_PATTERN = /pass(word)?|secret|token|hash|cookie|authorization|jwt/i;

function sanitizeValue(value: unknown, depth = 0): unknown {
  if (depth > 4) return '[TRUNCATED]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (Array.isArray(value)) {
    return value.slice(0, 50).map((item) => sanitizeValue(item, depth + 1));
  }
  if (typeof value === 'object') {
    const clean: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        continue;
      }
      clean[key] = sanitizeValue(val, depth + 1);
    }
    return clean;
  }
  return String(value);
}

export function sanitizeAuditMetadata(metadata: Record<string, unknown> = {}): string {
  return JSON.stringify(sanitizeValue(metadata));
}

export interface RecordAuditParams {
  organizationId: string;
  actorId: string;
  entityType: AuditEntityType;
  entityId: string;
  action: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
}

export async function recordAuditLog(
  client: PrismaClient | Prisma.TransactionClient,
  params: RecordAuditParams,
): Promise<void> {
  await client.auditLog.create({
    data: {
      organizationId: params.organizationId,
      actorId: params.actorId,
      entityType: params.entityType,
      entityId: params.entityId,
      action: params.action,
      metadataJson: sanitizeAuditMetadata(params.metadata),
      ipAddress: params.ipAddress ?? null,
    },
  });
}
