import type { Prisma, PrismaClient } from '@prisma/client';
import type {
  CreateTaskInput,
  ListTasksQuery,
  PaginatedResponse,
  TaskDto,
  TaskPriority,
  TasksSummaryDto,
  TaskStatus,
  TaskType,
  UpdateTaskInput,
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

const taskInclude = {
  assignee: { select: { id: true, name: true } },
  createdBy: { select: { id: true, name: true } },
  customer: { select: { id: true, name: true } },
  deal: { select: { id: true, title: true } },
} as const;

type TaskWithRelations = Prisma.TaskGetPayload<{ include: typeof taskInclude }>;

function mapTaskToDto(t: TaskWithRelations, now: Date): TaskDto {
  const isOpen = t.status === 'PENDING' || t.status === 'IN_PROGRESS';
  return {
    id: t.id,
    organizationId: t.organizationId,
    assigneeId: t.assigneeId,
    assigneeName: t.assignee.name,
    createdById: t.createdById,
    createdByName: t.createdBy.name,
    customerId: t.customerId,
    customerName: t.customer?.name ?? null,
    dealId: t.dealId,
    dealTitle: t.deal?.title ?? null,
    title: t.title,
    description: t.description,
    type: t.type as TaskType,
    dueAt: t.dueAt.toISOString(),
    priority: t.priority as TaskPriority,
    status: t.status as TaskStatus,
    isOverdue: isOpen && t.dueAt.getTime() < now.getTime(),
    completedAt: t.completedAt ? t.completedAt.toISOString() : null,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  };
}

async function validateTaskLinks(
  prisma: PrismaClient,
  actor: ActorContext,
  customerId: string | null | undefined,
  dealId: string | null | undefined,
): Promise<{ customerId: string | null; dealId: string | null }> {
  let validCustomerId: string | null = customerId ?? null;
  let validDealId: string | null = dealId ?? null;

  if (validCustomerId) {
    const customer = await prisma.customer.findFirst({
      where: { id: validCustomerId, ...buildOwnerScopeWhere(actor, 'ownerId') },
      select: { id: true },
    });
    if (!customer) {
      throw Errors.unprocessable('Cliente vinculado invalido ou fora do seu escopo.', [
        { field: 'customerId', message: 'Selecione um cliente valido.' },
      ]);
    }
    validCustomerId = customer.id;
  }

  if (validDealId) {
    const deal = await prisma.deal.findFirst({
      where: { id: validDealId, ...buildOwnerScopeWhere(actor, 'ownerId') },
      select: { id: true, customerId: true },
    });
    if (!deal) {
      throw Errors.unprocessable('Oportunidade vinculada invalida ou fora do seu escopo.', [
        { field: 'dealId', message: 'Selecione uma oportunidade valida.' },
      ]);
    }
    if (validCustomerId && deal.customerId !== validCustomerId) {
      throw Errors.unprocessable('A oportunidade informada pertence a outro cliente.', [
        { field: 'dealId', message: 'Oportunidade incompativel com o cliente selecionado.' },
      ]);
    }
    validCustomerId = deal.customerId;
    validDealId = deal.id;
  }

  return { customerId: validCustomerId, dealId: validDealId };
}

export async function listTasks(
  prisma: PrismaClient,
  actor: ActorContext,
  query: ListTasksQuery,
  now = new Date(),
): Promise<PaginatedResponse<TaskDto> & { summary: TasksSummaryDto }> {
  const scopeWhere = buildOwnerScopeWhere(actor, 'assigneeId');
  const where: Prisma.TaskWhereInput = { ...scopeWhere };

  if (query.assigneeId) {
    if (!canAccessUserScope(actor, query.assigneeId)) {
      return {
        data: [],
        meta: { page: query.page, pageSize: query.pageSize, total: 0, totalPages: 0 },
        summary: { pendingCount: 0, overdueCount: 0, completedCount: 0 },
      };
    }
    where.assigneeId = query.assigneeId;
  }

  if (query.overdueOnly) {
    where.status = { in: ['PENDING', 'IN_PROGRESS'] };
    where.dueAt = { lt: now };
  } else if (query.status === 'OPEN') {
    where.status = { in: ['PENDING', 'IN_PROGRESS'] };
  } else if (query.status !== 'ALL') {
    where.status = query.status;
  }

  if (query.priority) where.priority = query.priority;
  if (query.type) where.type = query.type;
  if (query.customerId) where.customerId = query.customerId;
  if (query.dealId) where.dealId = query.dealId;

  if (query.from || query.to) {
    const existingDue = (where.dueAt as Prisma.DateTimeFilter | undefined) ?? {};
    where.dueAt = {
      ...existingDue,
      ...(query.from ? { gte: new Date(query.from) } : {}),
      ...(query.to ? { lte: new Date(query.to) } : {}),
    };
  }

  if (query.search) {
    where.OR = [
      { title: textContains(query.search) },
      { description: textContains(query.search) },
    ];
  }

  const [total, items, pendingCount, overdueCount, completedCount] = await Promise.all([
    prisma.task.count({ where }),
    prisma.task.findMany({
      where,
      include: taskInclude,
      orderBy: [{ dueAt: 'asc' }, { createdAt: 'desc' }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.task.count({
      where: { ...scopeWhere, status: { in: ['PENDING', 'IN_PROGRESS'] } },
    }),
    prisma.task.count({
      where: {
        ...scopeWhere,
        status: { in: ['PENDING', 'IN_PROGRESS'] },
        dueAt: { lt: now },
      },
    }),
    prisma.task.count({
      where: { ...scopeWhere, status: 'COMPLETED' },
    }),
  ]);

  return {
    data: items.map((t) => mapTaskToDto(t, now)),
    meta: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / query.pageSize),
    },
    summary: { pendingCount, overdueCount, completedCount },
  };
}

export async function createTask(
  prisma: PrismaClient,
  actor: ActorContext,
  input: CreateTaskInput,
  ipAddress: string | null,
): Promise<TaskDto> {
  const assigneeId = await resolveAssignableOwnerId(prisma, actor, input.assigneeId);
  const links = await validateTaskLinks(prisma, actor, input.customerId, input.dealId);

  const created = await prisma.$transaction(async (tx) => {
    const task = await tx.task.create({
      data: {
        organizationId: actor.organizationId,
        assigneeId,
        createdById: actor.userId,
        customerId: links.customerId,
        dealId: links.dealId,
        title: input.title,
        description: input.description ?? null,
        type: input.type,
        dueAt: new Date(input.dueAt),
        priority: input.priority,
        status: 'PENDING',
      },
      include: taskInclude,
    });

    await recordAuditLog(tx, {
      organizationId: actor.organizationId,
      actorId: actor.userId,
      entityType: 'TASK',
      entityId: task.id,
      action: 'TASK_CREATED',
      metadata: {
        title: task.title,
        type: task.type,
        assigneeId: task.assigneeId,
        dueAt: task.dueAt.toISOString(),
      },
      ipAddress,
    });

    return task;
  });

  return mapTaskToDto(created, new Date());
}

export async function updateTask(
  prisma: PrismaClient,
  actor: ActorContext,
  taskId: string,
  input: UpdateTaskInput,
  ipAddress: string | null,
): Promise<TaskDto> {
  const existing = await prisma.task.findFirst({
    where: { id: taskId, ...buildOwnerScopeWhere(actor, 'assigneeId') },
  });
  if (!existing) {
    throw Errors.notFound('Tarefa nao encontrada.');
  }

  const nextAssigneeId =
    input.assigneeId !== undefined
      ? await resolveAssignableOwnerId(prisma, actor, input.assigneeId)
      : existing.assigneeId;

  const links =
    input.customerId !== undefined || input.dealId !== undefined
      ? await validateTaskLinks(
          prisma,
          actor,
          input.customerId !== undefined ? input.customerId : existing.customerId,
          input.dealId !== undefined ? input.dealId : existing.dealId,
        )
      : { customerId: existing.customerId, dealId: existing.dealId };

  const nextStatus = (input.status ?? existing.status) as TaskStatus;
  let nextCompletedAt = existing.completedAt;
  if (nextStatus === 'COMPLETED' && existing.status !== 'COMPLETED') {
    nextCompletedAt = new Date();
  } else if (nextStatus !== 'COMPLETED') {
    nextCompletedAt = null;
  }

  const updated = await prisma.$transaction(async (tx) => {
    const saved = await tx.task.update({
      where: { id: existing.id },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.type !== undefined ? { type: input.type } : {}),
        ...(input.dueAt !== undefined ? { dueAt: new Date(input.dueAt) } : {}),
        ...(input.priority !== undefined ? { priority: input.priority } : {}),
        status: nextStatus,
        completedAt: nextCompletedAt,
        assigneeId: nextAssigneeId,
        customerId: links.customerId,
        dealId: links.dealId,
      },
      include: taskInclude,
    });

    await recordAuditLog(tx, {
      organizationId: actor.organizationId,
      actorId: actor.userId,
      entityType: 'TASK',
      entityId: saved.id,
      action: 'TASK_UPDATED',
      metadata: { updatedFields: Object.keys(input), status: nextStatus },
      ipAddress,
    });

    return saved;
  });

  return mapTaskToDto(updated, new Date());
}

export async function completeTask(
  prisma: PrismaClient,
  actor: ActorContext,
  taskId: string,
  ipAddress: string | null,
): Promise<TaskDto> {
  const existing = await prisma.task.findFirst({
    where: { id: taskId, ...buildOwnerScopeWhere(actor, 'assigneeId') },
  });
  if (!existing) {
    throw Errors.notFound('Tarefa nao encontrada.');
  }

  const now = new Date();
  const completed = await prisma.$transaction(async (tx) => {
    const saved = await tx.task.update({
      where: { id: existing.id },
      data: {
        status: 'COMPLETED',
        completedAt: existing.completedAt ?? now,
      },
      include: taskInclude,
    });

    await recordAuditLog(tx, {
      organizationId: actor.organizationId,
      actorId: actor.userId,
      entityType: 'TASK',
      entityId: saved.id,
      action: 'TASK_COMPLETED',
      metadata: { title: saved.title },
      ipAddress,
    });

    return saved;
  });

  return mapTaskToDto(completed, now);
}

export async function reopenTask(
  prisma: PrismaClient,
  actor: ActorContext,
  taskId: string,
  ipAddress: string | null,
): Promise<TaskDto> {
  const existing = await prisma.task.findFirst({
    where: { id: taskId, ...buildOwnerScopeWhere(actor, 'assigneeId') },
  });
  if (!existing) {
    throw Errors.notFound('Tarefa nao encontrada.');
  }

  const reopened = await prisma.$transaction(async (tx) => {
    const saved = await tx.task.update({
      where: { id: existing.id },
      data: {
        status: 'PENDING',
        completedAt: null,
      },
      include: taskInclude,
    });

    await recordAuditLog(tx, {
      organizationId: actor.organizationId,
      actorId: actor.userId,
      entityType: 'TASK',
      entityId: saved.id,
      action: 'TASK_REOPENED',
      metadata: { title: saved.title },
      ipAddress,
    });

    return saved;
  });

  return mapTaskToDto(reopened, new Date());
}
