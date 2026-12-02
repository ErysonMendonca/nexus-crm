import type { Prisma, PrismaClient } from '@prisma/client';
import type {
  CreateDealInput,
  DealDto,
  DealHistoryEventType,
  DealHistoryItemDto,
  DealPriority,
  InteractionDto,
  InteractionType,
  KanbanBoardDto,
  KanbanColumnDto,
  ListDealsQuery,
  MoveDealInput,
  PaginatedResponse,
  PipelineStageDto,
  StageType,
  TransferDealInput,
  UpdateDealInput,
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

const dealInclude = {
  customer: { select: { id: true, name: true, companyName: true } },
  owner: { select: { id: true, name: true } },
  stage: { select: { id: true, name: true, color: true, type: true } },
} as const;

type DealWithRelations = Prisma.DealGetPayload<{ include: typeof dealInclude }>;

function mapDealToDto(d: DealWithRelations): DealDto {
  return {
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
  };
}

function buildDealsWhere(actor: ActorContext, query: ListDealsQuery): Prisma.DealWhereInput | null {
  const where: Prisma.DealWhereInput = { ...buildOwnerScopeWhere(actor, 'ownerId') };

  if (query.archived === 'active') {
    where.archivedAt = null;
  } else if (query.archived === 'archived') {
    where.archivedAt = { not: null };
  }

  if (query.stageId) {
    where.stageId = query.stageId;
  }

  if (query.customerId) {
    where.customerId = query.customerId;
  }

  if (query.priority) {
    where.priority = query.priority;
  }

  if (query.ownerId) {
    if (!canAccessUserScope(actor, query.ownerId)) {
      return null;
    }
    where.ownerId = query.ownerId;
  }

  if (query.search) {
    where.OR = [
      { title: textContains(query.search) },
      { customer: { name: textContains(query.search) } },
      { customer: { companyName: textContains(query.search) } },
    ];
  }

  return where;
}

export async function listDeals(
  prisma: PrismaClient,
  actor: ActorContext,
  query: ListDealsQuery,
): Promise<PaginatedResponse<DealDto> | { data: KanbanBoardDto }> {
  const where = buildDealsWhere(actor, query);

  if (query.view === 'kanban') {
    const stages = await prisma.pipelineStage.findMany({
      where: { organizationId: actor.organizationId },
      orderBy: { position: 'asc' },
    });

    const deals = where
      ? await prisma.deal.findMany({
          where: { ...where, archivedAt: null },
          include: dealInclude,
          orderBy: [{ updatedAt: 'desc' }],
        })
      : [];

    const dealsByStage = new Map<string, DealDto[]>();
    for (const s of stages) {
      dealsByStage.set(s.id, []);
    }

    let totalOpenAmountCents = 0;
    for (const d of deals) {
      const dto = mapDealToDto(d);
      const bucket = dealsByStage.get(d.stageId);
      if (bucket) {
        bucket.push(dto);
      }
      if (d.stage.type === 'OPEN') {
        totalOpenAmountCents += d.amountCents;
      }
    }

    const columns: KanbanColumnDto[] = stages.map((s) => {
      const stageDeals = dealsByStage.get(s.id) ?? [];
      const totalAmountCents = stageDeals.reduce((sum, item) => sum + item.amountCents, 0);
      const stageDto: PipelineStageDto = {
        id: s.id,
        organizationId: s.organizationId,
        name: s.name,
        position: s.position,
        color: s.color,
        type: s.type as StageType,
        isDefault: s.isDefault,
      };
      return {
        stage: stageDto,
        count: stageDeals.length,
        totalAmountCents,
        deals: stageDeals,
      };
    });

    return {
      data: {
        columns,
        totalDeals: deals.length,
        totalOpenAmountCents,
      },
    };
  }

  if (!where) {
    return {
      data: [],
      meta: { page: query.page, pageSize: query.pageSize, total: 0, totalPages: 0 },
    };
  }

  const [total, items] = await Promise.all([
    prisma.deal.count({ where }),
    prisma.deal.findMany({
      where,
      include: dealInclude,
      orderBy: [{ updatedAt: 'desc' }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
  ]);

  return {
    data: items.map(mapDealToDto),
    meta: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / query.pageSize),
    },
  };
}

export async function createDeal(
  prisma: PrismaClient,
  actor: ActorContext,
  input: CreateDealInput,
  ipAddress: string | null,
): Promise<DealDto> {
  const ownerId = await resolveAssignableOwnerId(prisma, actor, input.ownerId);

  const [customer, stage] = await Promise.all([
    prisma.customer.findFirst({
      where: {
        id: input.customerId,
        ...buildOwnerScopeWhere(actor, 'ownerId'),
      },
      select: { id: true, archivedAt: true },
    }),
    prisma.pipelineStage.findFirst({
      where: {
        id: input.stageId,
        organizationId: actor.organizationId,
      },
    }),
  ]);

  if (!customer) {
    throw Errors.unprocessable('Cliente nao encontrado ou fora do seu escopo.', [
      { field: 'customerId', message: 'Selecione um cliente valido.' },
    ]);
  }
  if (customer.archivedAt !== null) {
    throw Errors.unprocessable('Nao e possivel criar oportunidade para um cliente arquivado.', [
      { field: 'customerId', message: 'Restaure o cliente antes de criar uma oportunidade.' },
    ]);
  }
  if (!stage) {
    throw Errors.unprocessable('Etapa do funil invalida para esta organizacao.', [
      { field: 'stageId', message: 'Selecione uma etapa valida.' },
    ]);
  }

  const trimmedLossReason = input.lossReason?.trim() ?? null;
  if (stage.type === 'LOST' && (!trimmedLossReason || trimmedLossReason.length < 3)) {
    throw Errors.unprocessable(
      'Informe o motivo da perda ao registrar uma oportunidade em etapa perdida.',
      [{ field: 'lossReason', message: 'Motivo obrigatorio (minimo de 3 caracteres).' }],
      'LOSS_REASON_REQUIRED',
    );
  }

  const now = new Date();
  const isClosedStage = stage.type === 'WON' || stage.type === 'LOST';

  const created = await prisma.$transaction(async (tx) => {
    const deal = await tx.deal.create({
      data: {
        organizationId: actor.organizationId,
        customerId: customer.id,
        ownerId,
        stageId: stage.id,
        title: input.title,
        amountCents: input.amountCents,
        priority: input.priority,
        expectedCloseAt: input.expectedCloseAt ? new Date(input.expectedCloseAt) : null,
        closedAt: isClosedStage ? now : null,
        lossReason: stage.type === 'LOST' ? trimmedLossReason : null,
      },
      include: dealInclude,
    });

    await tx.dealHistory.create({
      data: {
        organizationId: actor.organizationId,
        dealId: deal.id,
        actorId: actor.userId,
        eventType: 'CREATED',
        toStageId: stage.id,
        toOwnerId: ownerId,
        note: stage.type === 'LOST' ? trimmedLossReason : null,
      },
    });

    await recordAuditLog(tx, {
      organizationId: actor.organizationId,
      actorId: actor.userId,
      entityType: 'DEAL',
      entityId: deal.id,
      action: 'DEAL_CREATED',
      metadata: {
        title: deal.title,
        amountCents: deal.amountCents,
        stageId: deal.stageId,
        ownerId: deal.ownerId,
        customerId: deal.customerId,
      },
      ipAddress,
    });

    return deal;
  });

  return mapDealToDto(created);
}

export async function getDealHistory(
  prisma: PrismaClient,
  actor: ActorContext,
  dealId: string,
): Promise<DealHistoryItemDto[]> {
  const deal = await prisma.deal.findFirst({
    where: {
      id: dealId,
      ...buildOwnerScopeWhere(actor, 'ownerId'),
    },
    select: { id: true },
  });

  if (!deal) {
    throw Errors.notFound('Oportunidade nao encontrada.');
  }

  const rows = await prisma.dealHistory.findMany({
    where: {
      organizationId: actor.organizationId,
      dealId: deal.id,
    },
    include: {
      actor: { select: { id: true, name: true } },
      fromStage: { select: { id: true, name: true } },
      toStage: { select: { id: true, name: true } },
      fromOwner: { select: { id: true, name: true } },
      toOwner: { select: { id: true, name: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  return rows.map((h) => ({
    id: h.id,
    dealId: h.dealId,
    eventType: h.eventType as DealHistoryEventType,
    actorId: h.actorId,
    actorName: h.actor.name,
    fromStageId: h.fromStageId,
    fromStageName: h.fromStage?.name ?? null,
    toStageId: h.toStageId,
    toStageName: h.toStage?.name ?? null,
    fromOwnerId: h.fromOwnerId,
    fromOwnerName: h.fromOwner?.name ?? null,
    toOwnerId: h.toOwnerId,
    toOwnerName: h.toOwner?.name ?? null,
    note: h.note,
    createdAt: h.createdAt.toISOString(),
  }));
}

export async function getDealDetail(
  prisma: PrismaClient,
  actor: ActorContext,
  dealId: string,
): Promise<{
  deal: DealDto;
  history: DealHistoryItemDto[];
  interactions: InteractionDto[];
}> {
  const deal = await prisma.deal.findFirst({
    where: {
      id: dealId,
      ...buildOwnerScopeWhere(actor, 'ownerId'),
    },
    include: dealInclude,
  });

  if (!deal) {
    throw Errors.notFound('Oportunidade nao encontrada.');
  }

  const [history, interactions] = await Promise.all([
    getDealHistory(prisma, actor, deal.id),
    prisma.interaction.findMany({
      where: {
        organizationId: actor.organizationId,
        dealId: deal.id,
      },
      include: {
        author: { select: { id: true, name: true } },
        deal: { select: { id: true, title: true } },
      },
      orderBy: [{ occurredAt: 'desc' }, { createdAt: 'desc' }],
    }),
  ]);

  return {
    deal: mapDealToDto(deal),
    history,
    interactions: interactions.map((i) => ({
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
  };
}

export async function updateDeal(
  prisma: PrismaClient,
  actor: ActorContext,
  dealId: string,
  input: UpdateDealInput,
  ipAddress: string | null,
): Promise<DealDto> {
  const existing = await prisma.deal.findFirst({
    where: {
      id: dealId,
      ...buildOwnerScopeWhere(actor, 'ownerId'),
    },
    include: { stage: true },
  });

  if (!existing) {
    throw Errors.notFound('Oportunidade nao encontrada.');
  }

  if (existing.stage.type === 'LOST' && input.lossReason !== undefined) {
    const trimmed = input.lossReason?.trim() ?? '';
    if (trimmed.length < 3) {
      throw Errors.unprocessable(
        'O motivo da perda nao pode ficar vazio em uma oportunidade perdida.',
        [{ field: 'lossReason', message: 'Motivo obrigatorio (minimo de 3 caracteres).' }],
        'LOSS_REASON_REQUIRED',
      );
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    const saved = await tx.deal.update({
      where: {
        organizationId_id: {
          organizationId: actor.organizationId,
          id: existing.id,
        },
      },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.amountCents !== undefined ? { amountCents: input.amountCents } : {}),
        ...(input.priority !== undefined ? { priority: input.priority } : {}),
        ...(input.expectedCloseAt !== undefined
          ? { expectedCloseAt: input.expectedCloseAt ? new Date(input.expectedCloseAt) : null }
          : {}),
        ...(input.lossReason !== undefined ? { lossReason: input.lossReason } : {}),
      },
      include: dealInclude,
    });

    await recordAuditLog(tx, {
      organizationId: actor.organizationId,
      actorId: actor.userId,
      entityType: 'DEAL',
      entityId: saved.id,
      action: 'DEAL_UPDATED',
      metadata: { updatedFields: Object.keys(input) },
      ipAddress,
    });

    return saved;
  });

  return mapDealToDto(updated);
}

export async function moveDealStage(
  prisma: PrismaClient,
  actor: ActorContext,
  dealId: string,
  input: MoveDealInput,
  ipAddress: string | null,
): Promise<DealDto> {
  const existing = await prisma.deal.findFirst({
    where: {
      id: dealId,
      ...buildOwnerScopeWhere(actor, 'ownerId'),
    },
    include: { stage: true },
  });

  if (!existing) {
    throw Errors.notFound('Oportunidade nao encontrada.');
  }
  if (existing.archivedAt !== null) {
    throw Errors.unprocessable('Restaure a oportunidade antes de movimenta-la no funil.');
  }

  const targetStage = await prisma.pipelineStage.findFirst({
    where: {
      id: input.toStageId,
      organizationId: actor.organizationId,
    },
  });

  if (!targetStage) {
    throw Errors.unprocessable('Etapa de destino invalida para esta organizacao.', [
      { field: 'toStageId', message: 'Selecione uma etapa valida.' },
    ]);
  }

  if (existing.stageId === targetStage.id) {
    const unchanged = await prisma.deal.findUniqueOrThrow({
      where: { id: existing.id },
      include: dealInclude,
    });
    return mapDealToDto(unchanged);
  }

  const trimmedLossReason = input.lossReason?.trim() ?? null;
  if (targetStage.type === 'LOST' && (!trimmedLossReason || trimmedLossReason.length < 3)) {
    throw Errors.unprocessable(
      'Informe o motivo da perda ao mover uma oportunidade para etapa perdida.',
      [{ field: 'lossReason', message: 'Motivo obrigatorio (minimo de 3 caracteres).' }],
      'LOSS_REASON_REQUIRED',
    );
  }

  const now = new Date();
  const wasClosed = existing.stage.type === 'WON' || existing.stage.type === 'LOST';
  const isReopening = wasClosed && targetStage.type === 'OPEN';

  let nextClosedAt: Date | null = existing.closedAt;
  let nextLossReason: string | null = existing.lossReason;

  if (targetStage.type === 'WON') {
    nextClosedAt = now;
    nextLossReason = null;
  } else if (targetStage.type === 'LOST') {
    nextClosedAt = now;
    nextLossReason = trimmedLossReason;
  } else if (isReopening) {
    // D5: reabertura limpa closedAt e lossReason preservando 100% do historico
    nextClosedAt = null;
    nextLossReason = null;
  } else {
    nextClosedAt = null;
    nextLossReason = null;
  }

  const eventType: DealHistoryEventType = isReopening ? 'REOPENED' : 'STAGE_CHANGED';

  const moved = await prisma.$transaction(async (tx) => {
    const saved = await tx.deal.update({
      where: {
        organizationId_id: {
          organizationId: actor.organizationId,
          id: existing.id,
        },
      },
      data: {
        stageId: targetStage.id,
        closedAt: nextClosedAt,
        lossReason: nextLossReason,
      },
      include: dealInclude,
    });

    await tx.dealHistory.create({
      data: {
        organizationId: actor.organizationId,
        dealId: saved.id,
        actorId: actor.userId,
        eventType,
        fromStageId: existing.stageId,
        toStageId: targetStage.id,
        note:
          targetStage.type === 'LOST'
            ? input.note
              ? `${trimmedLossReason} — ${input.note}`
              : trimmedLossReason
            : (input.note ?? null),
      },
    });

    await recordAuditLog(tx, {
      organizationId: actor.organizationId,
      actorId: actor.userId,
      entityType: 'DEAL',
      entityId: saved.id,
      action: isReopening ? 'DEAL_REOPENED' : 'DEAL_STAGE_MOVED',
      metadata: {
        fromStageId: existing.stageId,
        fromStageName: existing.stage.name,
        toStageId: targetStage.id,
        toStageName: targetStage.name,
        stageType: targetStage.type,
        lossReason: nextLossReason,
      },
      ipAddress,
    });

    return saved;
  });

  return mapDealToDto(moved);
}

export async function transferDealOwner(
  prisma: PrismaClient,
  actor: ActorContext,
  dealId: string,
  input: TransferDealInput,
  ipAddress: string | null,
): Promise<DealDto> {
  const existing = await prisma.deal.findFirst({
    where: {
      id: dealId,
      ...buildOwnerScopeWhere(actor, 'ownerId'),
    },
  });

  if (!existing) {
    throw Errors.notFound('Oportunidade nao encontrada.');
  }

  const newOwnerId = await resolveAssignableOwnerId(prisma, actor, input.newOwnerId);

  const transferred = await prisma.$transaction(async (tx) => {
    const saved = await tx.deal.update({
      where: {
        organizationId_id: {
          organizationId: actor.organizationId,
          id: existing.id,
        },
      },
      data: { ownerId: newOwnerId },
      include: dealInclude,
    });

    if (newOwnerId !== existing.ownerId) {
      await tx.dealHistory.create({
        data: {
          organizationId: actor.organizationId,
          dealId: saved.id,
          actorId: actor.userId,
          eventType: 'OWNER_CHANGED',
          fromStageId: existing.stageId,
          toStageId: existing.stageId,
          fromOwnerId: existing.ownerId,
          toOwnerId: newOwnerId,
          note: input.note ?? null,
        },
      });
    }

    await recordAuditLog(tx, {
      organizationId: actor.organizationId,
      actorId: actor.userId,
      entityType: 'DEAL',
      entityId: saved.id,
      action: 'DEAL_TRANSFERRED',
      metadata: {
        fromOwnerId: existing.ownerId,
        toOwnerId: newOwnerId,
        note: input.note ?? null,
      },
      ipAddress,
    });

    return saved;
  });

  return mapDealToDto(transferred);
}

export async function archiveDeal(
  prisma: PrismaClient,
  actor: ActorContext,
  dealId: string,
  ipAddress: string | null,
): Promise<DealDto> {
  const existing = await prisma.deal.findFirst({
    where: {
      id: dealId,
      ...buildOwnerScopeWhere(actor, 'ownerId'),
    },
  });

  if (!existing) {
    throw Errors.notFound('Oportunidade nao encontrada.');
  }

  const archived = await prisma.$transaction(async (tx) => {
    const saved = await tx.deal.update({
      where: {
        organizationId_id: {
          organizationId: actor.organizationId,
          id: existing.id,
        },
      },
      data: { archivedAt: existing.archivedAt ?? new Date() },
      include: dealInclude,
    });

    await tx.dealHistory.create({
      data: {
        organizationId: actor.organizationId,
        dealId: saved.id,
        actorId: actor.userId,
        eventType: 'ARCHIVED',
        fromStageId: existing.stageId,
        toStageId: existing.stageId,
      },
    });

    await recordAuditLog(tx, {
      organizationId: actor.organizationId,
      actorId: actor.userId,
      entityType: 'DEAL',
      entityId: saved.id,
      action: 'DEAL_ARCHIVED',
      metadata: { title: saved.title },
      ipAddress,
    });

    return saved;
  });

  return mapDealToDto(archived);
}

export async function restoreDeal(
  prisma: PrismaClient,
  actor: ActorContext,
  dealId: string,
  ipAddress: string | null,
): Promise<DealDto> {
  const existing = await prisma.deal.findFirst({
    where: {
      id: dealId,
      ...buildOwnerScopeWhere(actor, 'ownerId'),
    },
  });

  if (!existing) {
    throw Errors.notFound('Oportunidade nao encontrada.');
  }

  const restored = await prisma.$transaction(async (tx) => {
    const saved = await tx.deal.update({
      where: {
        organizationId_id: {
          organizationId: actor.organizationId,
          id: existing.id,
        },
      },
      data: { archivedAt: null },
      include: dealInclude,
    });

    await tx.dealHistory.create({
      data: {
        organizationId: actor.organizationId,
        dealId: saved.id,
        actorId: actor.userId,
        eventType: 'RESTORED',
        fromStageId: existing.stageId,
        toStageId: existing.stageId,
      },
    });

    await recordAuditLog(tx, {
      organizationId: actor.organizationId,
      actorId: actor.userId,
      entityType: 'DEAL',
      entityId: saved.id,
      action: 'DEAL_RESTORED',
      metadata: { title: saved.title },
      ipAddress,
    });

    return saved;
  });

  return mapDealToDto(restored);
}
