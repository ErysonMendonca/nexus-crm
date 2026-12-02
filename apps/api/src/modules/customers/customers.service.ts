import type { Prisma, PrismaClient } from '@prisma/client';
import type {
  CreateCustomerInput,
  CustomerClassification,
  CustomerDto,
  DealDto,
  DealPriority,
  InteractionDto,
  InteractionType,
  ListCustomersQuery,
  PaginatedResponse,
  StageType,
  TransferCustomerInput,
  UpdateCustomerInput,
} from '@nexus/shared';
import { textContains } from '../../shared/db-filter.js';
import { Errors } from '../../shared/http-error.js';
import {
  buildOwnerScopeWhere,
  canAccessUserScope,
  resolveAssignableOwnerId,
  type ActorContext,
} from '../../shared/scope.js';
import { recordAuditLog } from '../audit/audit.service.js';

type CustomerWithRelations = Prisma.CustomerGetPayload<{
  include: {
    owner: { select: { id: true; name: true; email: true } };
    _count: { select: { deals: true } };
  };
}>;

function mapCustomerToDto(record: CustomerWithRelations): CustomerDto {
  return {
    id: record.id,
    organizationId: record.organizationId,
    ownerId: record.ownerId,
    owner: record.owner,
    name: record.name,
    companyName: record.companyName,
    email: record.email,
    phone: record.phone,
    classification: record.classification as CustomerClassification,
    notes: record.notes,
    archivedAt: record.archivedAt ? record.archivedAt.toISOString() : null,
    dealsCount: record._count.deals,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

function digitsOnly(value: string | null | undefined): string {
  return value ? value.replace(/\D/g, '') : '';
}

async function assertUniqueActiveEmail(
  prisma: PrismaClient | Prisma.TransactionClient,
  organizationId: string,
  email: string | null | undefined,
  excludeCustomerId?: string,
): Promise<void> {
  if (!email) return;
  const normalized = email.trim().toLowerCase();
  const duplicate = await prisma.customer.findFirst({
    where: {
      organizationId,
      archivedAt: null,
      email: normalized,
      ...(excludeCustomerId ? { id: { not: excludeCustomerId } } : {}),
    },
    select: { id: true },
  });

  if (duplicate) {
    throw Errors.conflict(
      'Ja existe um cliente ativo cadastrado com este e-mail nesta organizacao.',
      [{ field: 'email', message: 'E-mail ja utilizado por outro cliente ativo.' }],
    );
  }
}

async function findDuplicatePhoneWarnings(
  prisma: PrismaClient,
  organizationId: string,
  phone: string | null | undefined,
  excludeCustomerId?: string,
): Promise<string[]> {
  const targetDigits = digitsOnly(phone);
  if (targetDigits.length < 8) return [];

  const candidates = await prisma.customer.findMany({
    where: {
      organizationId,
      archivedAt: null,
      phone: { not: null },
      ...(excludeCustomerId ? { id: { not: excludeCustomerId } } : {}),
    },
    select: { phone: true },
  });

  const hasMatch = candidates.some((c) => digitsOnly(c.phone) === targetDigits);
  return hasMatch
    ? ['Aviso: ja existe outro cliente ativo com este mesmo telefone nesta organizacao.']
    : [];
}

export async function listCustomers(
  prisma: PrismaClient,
  actor: ActorContext,
  query: ListCustomersQuery,
): Promise<PaginatedResponse<CustomerDto>> {
  const scopeWhere = buildOwnerScopeWhere(actor, 'ownerId');
  const where: Prisma.CustomerWhereInput = { ...scopeWhere };

  if (query.archived === 'active') {
    where.archivedAt = null;
  } else if (query.archived === 'archived') {
    where.archivedAt = { not: null };
  }

  if (query.classification) {
    where.classification = query.classification;
  }

  if (query.ownerId) {
    if (!canAccessUserScope(actor, query.ownerId)) {
      return {
        data: [],
        meta: { page: query.page, pageSize: query.pageSize, total: 0, totalPages: 0 },
      };
    }
    where.ownerId = query.ownerId;
  }

  if (query.search) {
    where.OR = [
      { name: textContains(query.search) },
      { companyName: textContains(query.search) },
      { email: textContains(query.search) },
      { phone: textContains(query.search) },
    ];
  }

  const [total, items] = await Promise.all([
    prisma.customer.count({ where }),
    prisma.customer.findMany({
      where,
      include: {
        owner: { select: { id: true, name: true, email: true } },
        _count: { select: { deals: true } },
      },
      orderBy: { [query.sortBy]: query.sortDir },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
  ]);

  return {
    data: items.map(mapCustomerToDto),
    meta: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / query.pageSize),
    },
  };
}

export async function createCustomer(
  prisma: PrismaClient,
  actor: ActorContext,
  input: CreateCustomerInput,
  ipAddress: string | null,
): Promise<{ customer: CustomerDto; warnings: string[] }> {
  const ownerId = await resolveAssignableOwnerId(prisma, actor, input.ownerId);
  const normalizedEmail = input.email ? input.email.trim().toLowerCase() : null;

  await assertUniqueActiveEmail(prisma, actor.organizationId, normalizedEmail);
  const warnings = await findDuplicatePhoneWarnings(prisma, actor.organizationId, input.phone);

  const created = await prisma.$transaction(async (tx) => {
    const customer = await tx.customer.create({
      data: {
        organizationId: actor.organizationId,
        ownerId,
        name: input.name,
        companyName: input.companyName ?? null,
        email: normalizedEmail,
        phone: input.phone ?? null,
        classification: input.classification,
        notes: input.notes ?? null,
      },
      include: {
        owner: { select: { id: true, name: true, email: true } },
        _count: { select: { deals: true } },
      },
    });

    await recordAuditLog(tx, {
      organizationId: actor.organizationId,
      actorId: actor.userId,
      entityType: 'CUSTOMER',
      entityId: customer.id,
      action: 'CUSTOMER_CREATED',
      metadata: {
        name: customer.name,
        ownerId: customer.ownerId,
        classification: customer.classification,
      },
      ipAddress,
    });

    return customer;
  });

  return { customer: mapCustomerToDto(created), warnings };
}

export async function getCustomerDetail(
  prisma: PrismaClient,
  actor: ActorContext,
  customerId: string,
): Promise<{
  customer: CustomerDto;
  deals: DealDto[];
  recentInteractions: InteractionDto[];
  pendingTasksCount: number;
}> {
  const customer = await prisma.customer.findFirst({
    where: {
      id: customerId,
      ...buildOwnerScopeWhere(actor, 'ownerId'),
    },
    include: {
      owner: { select: { id: true, name: true, email: true } },
      _count: { select: { deals: true } },
    },
  });

  if (!customer) {
    throw Errors.notFound('Cliente nao encontrado.');
  }

  const [deals, interactions, pendingTasksCount] = await Promise.all([
    prisma.deal.findMany({
      where: {
        customerId: customer.id,
        ...buildOwnerScopeWhere(actor, 'ownerId'),
      },
      include: {
        customer: { select: { id: true, name: true, companyName: true } },
        owner: { select: { id: true, name: true } },
        stage: { select: { id: true, name: true, color: true, type: true } },
      },
      orderBy: [{ archivedAt: 'asc' }, { updatedAt: 'desc' }],
    }),
    prisma.interaction.findMany({
      where: {
        organizationId: actor.organizationId,
        customerId: customer.id,
      },
      include: {
        author: { select: { id: true, name: true } },
        deal: { select: { id: true, title: true } },
      },
      orderBy: [{ occurredAt: 'desc' }, { createdAt: 'desc' }],
      take: 30,
    }),
    prisma.task.count({
      where: {
        organizationId: actor.organizationId,
        customerId: customer.id,
        status: { in: ['PENDING', 'IN_PROGRESS'] },
      },
    }),
  ]);

  return {
    customer: mapCustomerToDto(customer),
    deals: deals.map((d) => ({
      id: d.id,
      organizationId: d.organizationId,
      customerId: d.customerId,
      customerName: d.customer.name,
      customerCompanyName: d.customer.companyName,
      ownerId: d.ownerId,
      ownerName: d.owner.name,
      stageId: d.stageId,
      stageName: d.stage.name,
      stageColor: d.stage.color,
      stageType: d.stage.type as StageType,
      title: d.title,
      amountCents: d.amountCents,
      priority: d.priority as DealPriority,
      expectedCloseAt: d.expectedCloseAt ? d.expectedCloseAt.toISOString() : null,
      closedAt: d.closedAt ? d.closedAt.toISOString() : null,
      lossReason: d.lossReason,
      archivedAt: d.archivedAt ? d.archivedAt.toISOString() : null,
      createdAt: d.createdAt.toISOString(),
      updatedAt: d.updatedAt.toISOString(),
    })),
    recentInteractions: interactions.map((i) => ({
      id: i.id,
      organizationId: i.organizationId,
      customerId: i.customerId,
      dealId: i.dealId,
      dealTitle: i.deal?.title ?? null,
      authorId: i.authorId,
      authorName: i.author.name,
      type: i.type as InteractionType,
      content: i.content,
      occurredAt: i.occurredAt.toISOString(),
      createdAt: i.createdAt.toISOString(),
    })),
    pendingTasksCount,
  };
}

export async function updateCustomer(
  prisma: PrismaClient,
  actor: ActorContext,
  customerId: string,
  input: UpdateCustomerInput,
  ipAddress: string | null,
): Promise<{ customer: CustomerDto; warnings: string[] }> {
  const existing = await prisma.customer.findFirst({
    where: {
      id: customerId,
      ...buildOwnerScopeWhere(actor, 'ownerId'),
    },
  });

  if (!existing) {
    throw Errors.notFound('Cliente nao encontrado.');
  }

  const nextEmail =
    input.email !== undefined
      ? input.email
        ? input.email.trim().toLowerCase()
        : null
      : existing.email;

  if (existing.archivedAt === null && nextEmail !== existing.email) {
    await assertUniqueActiveEmail(prisma, actor.organizationId, nextEmail, existing.id);
  }

  const nextPhone = input.phone !== undefined ? input.phone : existing.phone;
  const warnings =
    existing.archivedAt === null && input.phone !== undefined
      ? await findDuplicatePhoneWarnings(prisma, actor.organizationId, nextPhone, existing.id)
      : [];

  const updated = await prisma.$transaction(async (tx) => {
    const saved = await tx.customer.update({
      where: {
        organizationId_id: {
          organizationId: actor.organizationId,
          id: existing.id,
        },
      },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.companyName !== undefined ? { companyName: input.companyName } : {}),
        ...(input.email !== undefined ? { email: nextEmail } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.classification !== undefined ? { classification: input.classification } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
      },
      include: {
        owner: { select: { id: true, name: true, email: true } },
        _count: { select: { deals: true } },
      },
    });

    await recordAuditLog(tx, {
      organizationId: actor.organizationId,
      actorId: actor.userId,
      entityType: 'CUSTOMER',
      entityId: saved.id,
      action: 'CUSTOMER_UPDATED',
      metadata: { updatedFields: Object.keys(input) },
      ipAddress,
    });

    return saved;
  });

  return { customer: mapCustomerToDto(updated), warnings };
}

export async function archiveCustomer(
  prisma: PrismaClient,
  actor: ActorContext,
  customerId: string,
  ipAddress: string | null,
): Promise<CustomerDto> {
  const existing = await prisma.customer.findFirst({
    where: {
      id: customerId,
      ...buildOwnerScopeWhere(actor, 'ownerId'),
    },
  });

  if (!existing) {
    throw Errors.notFound('Cliente nao encontrado.');
  }

  const archived = await prisma.$transaction(async (tx) => {
    const saved = await tx.customer.update({
      where: {
        organizationId_id: {
          organizationId: actor.organizationId,
          id: existing.id,
        },
      },
      data: { archivedAt: existing.archivedAt ?? new Date() },
      include: {
        owner: { select: { id: true, name: true, email: true } },
        _count: { select: { deals: true } },
      },
    });

    await recordAuditLog(tx, {
      organizationId: actor.organizationId,
      actorId: actor.userId,
      entityType: 'CUSTOMER',
      entityId: saved.id,
      action: 'CUSTOMER_ARCHIVED',
      metadata: { name: saved.name },
      ipAddress,
    });

    return saved;
  });

  return mapCustomerToDto(archived);
}

export async function restoreCustomer(
  prisma: PrismaClient,
  actor: ActorContext,
  customerId: string,
  ipAddress: string | null,
): Promise<CustomerDto> {
  const existing = await prisma.customer.findFirst({
    where: {
      id: customerId,
      ...buildOwnerScopeWhere(actor, 'ownerId'),
    },
  });

  if (!existing) {
    throw Errors.notFound('Cliente nao encontrado.');
  }

  await assertUniqueActiveEmail(prisma, actor.organizationId, existing.email, existing.id);

  const restored = await prisma.$transaction(async (tx) => {
    const saved = await tx.customer.update({
      where: {
        organizationId_id: {
          organizationId: actor.organizationId,
          id: existing.id,
        },
      },
      data: { archivedAt: null },
      include: {
        owner: { select: { id: true, name: true, email: true } },
        _count: { select: { deals: true } },
      },
    });

    await recordAuditLog(tx, {
      organizationId: actor.organizationId,
      actorId: actor.userId,
      entityType: 'CUSTOMER',
      entityId: saved.id,
      action: 'CUSTOMER_RESTORED',
      metadata: { name: saved.name },
      ipAddress,
    });

    return saved;
  });

  return mapCustomerToDto(restored);
}

export async function transferCustomerOwner(
  prisma: PrismaClient,
  actor: ActorContext,
  customerId: string,
  input: TransferCustomerInput,
  ipAddress: string | null,
): Promise<{ customer: CustomerDto; transferredDealsCount: number }> {
  const existing = await prisma.customer.findFirst({
    where: {
      id: customerId,
      ...buildOwnerScopeWhere(actor, 'ownerId'),
    },
  });

  if (!existing) {
    throw Errors.notFound('Cliente nao encontrado.');
  }

  const newOwnerId = await resolveAssignableOwnerId(prisma, actor, input.newOwnerId);

  const result = await prisma.$transaction(async (tx) => {
    const updatedCustomer = await tx.customer.update({
      where: {
        organizationId_id: {
          organizationId: actor.organizationId,
          id: existing.id,
        },
      },
      data: { ownerId: newOwnerId },
      include: {
        owner: { select: { id: true, name: true, email: true } },
        _count: { select: { deals: true } },
      },
    });

    let transferredDealsCount = 0;

    if (input.transferOpenDeals && newOwnerId !== existing.ownerId) {
      const openDeals = await tx.deal.findMany({
        where: {
          organizationId: actor.organizationId,
          customerId: existing.id,
          archivedAt: null,
          stage: { type: 'OPEN' },
          ownerId: { not: newOwnerId },
        },
        select: { id: true, ownerId: true, stageId: true },
      });

      for (const deal of openDeals) {
        await tx.deal.update({
          where: {
            organizationId_id: {
              organizationId: actor.organizationId,
              id: deal.id,
            },
          },
          data: { ownerId: newOwnerId },
        });

        await tx.dealHistory.create({
          data: {
            organizationId: actor.organizationId,
            dealId: deal.id,
            actorId: actor.userId,
            eventType: 'OWNER_CHANGED',
            fromStageId: deal.stageId,
            toStageId: deal.stageId,
            fromOwnerId: deal.ownerId,
            toOwnerId: newOwnerId,
            note: input.note ?? 'Transferencia conjunta de responsavel do cliente.',
          },
        });
        transferredDealsCount += 1;
      }
    }

    await recordAuditLog(tx, {
      organizationId: actor.organizationId,
      actorId: actor.userId,
      entityType: 'CUSTOMER',
      entityId: existing.id,
      action: 'CUSTOMER_TRANSFERRED',
      metadata: {
        fromOwnerId: existing.ownerId,
        toOwnerId: newOwnerId,
        transferredDealsCount,
        note: input.note ?? null,
      },
      ipAddress,
    });

    return { customer: updatedCustomer, transferredDealsCount };
  });

  return {
    customer: mapCustomerToDto(result.customer),
    transferredDealsCount: result.transferredDealsCount,
  };
}
