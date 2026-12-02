import type { Prisma, PrismaClient } from '@prisma/client';
import type {
  CreateInteractionInput,
  InteractionDto,
  InteractionType,
  ListInteractionsQuery,
  PaginatedResponse,
} from '@nexus/shared';
import { Errors } from '../../shared/http-error.js';
import { buildOwnerScopeWhere, type ActorContext } from '../../shared/scope.js';
import { recordAuditLog } from '../audit/audit.service.js';

export async function listCustomerInteractions(
  prisma: PrismaClient,
  actor: ActorContext,
  customerId: string,
  query: ListInteractionsQuery,
): Promise<PaginatedResponse<InteractionDto>> {
  const customer = await prisma.customer.findFirst({
    where: {
      id: customerId,
      ...buildOwnerScopeWhere(actor, 'ownerId'),
    },
    select: { id: true },
  });

  if (!customer) {
    throw Errors.notFound('Cliente nao encontrado.');
  }

  const where: Prisma.InteractionWhereInput = {
    organizationId: actor.organizationId,
    customerId: customer.id,
    ...(query.dealId ? { dealId: query.dealId } : {}),
    ...(query.type ? { type: query.type } : {}),
  };

  const [total, items] = await Promise.all([
    prisma.interaction.count({ where }),
    prisma.interaction.findMany({
      where,
      include: {
        author: { select: { id: true, name: true } },
        deal: { select: { id: true, title: true } },
      },
      orderBy: [{ occurredAt: 'desc' }, { createdAt: 'desc' }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
  ]);

  return {
    data: items.map((i) => ({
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
    meta: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / query.pageSize),
    },
  };
}

export async function createCustomerInteraction(
  prisma: PrismaClient,
  actor: ActorContext,
  customerId: string,
  input: CreateInteractionInput,
  ipAddress: string | null,
): Promise<InteractionDto> {
  const customer = await prisma.customer.findFirst({
    where: {
      id: customerId,
      ...buildOwnerScopeWhere(actor, 'ownerId'),
    },
    select: { id: true },
  });

  if (!customer) {
    throw Errors.notFound('Cliente nao encontrado.');
  }

  let validDealId: string | null = null;
  if (input.dealId) {
    const deal = await prisma.deal.findFirst({
      where: {
        id: input.dealId,
        customerId: customer.id,
        ...buildOwnerScopeWhere(actor, 'ownerId'),
      },
      select: { id: true },
    });

    if (!deal) {
      throw Errors.unprocessable(
        'A oportunidade informada nao pertence a este cliente ou esta fora do seu escopo.',
        [{ field: 'dealId', message: 'Selecione uma oportunidade valida deste cliente.' }],
      );
    }
    validDealId = deal.id;
  }

  const created = await prisma.$transaction(async (tx) => {
    const interaction = await tx.interaction.create({
      data: {
        organizationId: actor.organizationId,
        customerId: customer.id,
        dealId: validDealId,
        authorId: actor.userId,
        type: input.type,
        content: input.content,
        occurredAt: input.occurredAt ? new Date(input.occurredAt) : new Date(),
      },
      include: {
        author: { select: { id: true, name: true } },
        deal: { select: { id: true, title: true } },
      },
    });

    await recordAuditLog(tx, {
      organizationId: actor.organizationId,
      actorId: actor.userId,
      entityType: 'INTERACTION',
      entityId: interaction.id,
      action: 'INTERACTION_CREATED',
      metadata: {
        customerId: interaction.customerId,
        dealId: interaction.dealId,
        type: interaction.type,
      },
      ipAddress,
    });

    return interaction;
  });

  return {
    id: created.id,
    organizationId: created.organizationId,
    customerId: created.customerId,
    dealId: created.dealId,
    dealTitle: created.deal?.title ?? null,
    authorId: created.authorId,
    authorName: created.author.name,
    type: created.type as InteractionType,
    content: created.content,
    occurredAt: created.occurredAt.toISOString(),
    createdAt: created.createdAt.toISOString(),
  };
}
