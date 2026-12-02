import type { Prisma, PrismaClient } from '@prisma/client';
import type {
  CreateUserInput,
  ListUsersQuery,
  MemberMetricsDto,
  PaginatedResponse,
  RedistributePortfolioInput,
  TeamGroupDto,
  TeamsOverviewDto,
  TeamsQuery,
  UpdateUserInput,
  UserListItemDto,
  UserRole,
} from '@nexus/shared';
import { resolvePeriodRange } from '../../shared/dates.js';
import { textContains } from '../../shared/db-filter.js';
import { Errors } from '../../shared/http-error.js';
import { hashPassword } from '../../shared/password.js';
import type { ActorContext } from '../../shared/scope.js';
import { recordAuditLog } from '../audit/audit.service.js';
import { calculateConversionRate } from '../reports/metrics.service.js';

type UserRowWithMeta = Prisma.UserGetPayload<{
  select: {
    id: true;
    organizationId: true;
    name: true;
    email: true;
    role: true;
    active: true;
    managerId: true;
    lastLoginAt: true;
    createdAt: true;
    manager: { select: { name: true } };
  };
}>;

async function validateManagerInOrg(
  prisma: PrismaClient,
  organizationId: string,
  managerId: string | null | undefined,
  selfUserId?: string,
): Promise<string | null> {
  if (!managerId) return null;
  if (selfUserId && managerId === selfUserId) {
    throw Errors.unprocessable('Um usuario nao pode ser gerente de si mesmo.', [
      { field: 'managerId', message: 'Selecione outro gerente.' },
    ]);
  }

  const manager = await prisma.user.findFirst({
    where: {
      id: managerId,
      organizationId,
      active: true,
      role: { in: ['MANAGER', 'ADMIN'] },
    },
    select: { id: true },
  });

  if (!manager) {
    throw Errors.unprocessable(
      'Gerente invalido: deve estar ativo, possuir perfil Gerente ou Administrador e pertencer a mesma organizacao.',
      [{ field: 'managerId', message: 'Gerente nao encontrado ou inativo nesta organizacao.' }],
    );
  }

  return manager.id;
}

async function attachUserCounts(
  prisma: PrismaClient,
  organizationId: string,
  users: UserRowWithMeta[],
): Promise<UserListItemDto[]> {
  if (users.length === 0) return [];
  const ids = users.map((u) => u.id);

  const [customerCounts, openDealCounts] = await Promise.all([
    prisma.customer.groupBy({
      by: ['ownerId'],
      where: { organizationId, archivedAt: null, ownerId: { in: ids } },
      _count: { _all: true },
    }),
    prisma.deal.groupBy({
      by: ['ownerId'],
      where: {
        organizationId,
        archivedAt: null,
        stage: { type: 'OPEN' },
        ownerId: { in: ids },
      },
      _count: { _all: true },
    }),
  ]);

  const custMap = new Map(customerCounts.map((r) => [r.ownerId, r._count._all]));
  const dealMap = new Map(openDealCounts.map((r) => [r.ownerId, r._count._all]));

  return users.map((u) => ({
    id: u.id,
    organizationId: u.organizationId,
    name: u.name,
    email: u.email,
    role: u.role as UserRole,
    active: u.active,
    managerId: u.managerId,
    managerName: u.manager?.name ?? null,
    activeCustomersCount: custMap.get(u.id) ?? 0,
    openDealsCount: dealMap.get(u.id) ?? 0,
    lastLoginAt: u.lastLoginAt ? u.lastLoginAt.toISOString() : null,
    createdAt: u.createdAt.toISOString(),
  }));
}

export async function listUsers(
  prisma: PrismaClient,
  actor: ActorContext,
  query: ListUsersQuery,
): Promise<PaginatedResponse<UserListItemDto>> {
  const where: Prisma.UserWhereInput = {
    organizationId: actor.organizationId,
    ...(actor.visibleUserIds !== null ? { id: { in: actor.visibleUserIds } } : {}),
  };

  if (query.role) where.role = query.role;
  if (query.active === 'true') where.active = true;
  if (query.active === 'false') where.active = false;
  if (query.search) {
    where.OR = [{ name: textContains(query.search) }, { email: textContains(query.search) }];
  }

  const [total, rows] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      select: {
        id: true,
        organizationId: true,
        name: true,
        email: true,
        role: true,
        active: true,
        managerId: true,
        lastLoginAt: true,
        createdAt: true,
        manager: { select: { name: true } },
      },
      orderBy: [{ active: 'desc' }, { name: 'asc' }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
  ]);

  const data = await attachUserCounts(prisma, actor.organizationId, rows);

  return {
    data,
    meta: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / query.pageSize),
    },
  };
}

export async function createUser(
  prisma: PrismaClient,
  actor: ActorContext,
  input: CreateUserInput,
  ipAddress: string | null,
): Promise<UserListItemDto> {
  const existingEmail = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true },
  });
  if (existingEmail) {
    throw Errors.conflict('Ja existe um usuario cadastrado com este e-mail.', [
      { field: 'email', message: 'E-mail ja utilizado.' },
    ]);
  }

  const validManagerId =
    input.role === 'CONSULTANT'
      ? await validateManagerInOrg(prisma, actor.organizationId, input.managerId)
      : null;

  const passwordHash = await hashPassword(input.password);

  const created = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        organizationId: actor.organizationId,
        name: input.name,
        email: input.email,
        passwordHash,
        role: input.role,
        managerId: validManagerId,
        active: true,
        themePreference: 'dark',
      },
      select: {
        id: true,
        organizationId: true,
        name: true,
        email: true,
        role: true,
        active: true,
        managerId: true,
        lastLoginAt: true,
        createdAt: true,
        manager: { select: { name: true } },
      },
    });

    await recordAuditLog(tx, {
      organizationId: actor.organizationId,
      actorId: actor.userId,
      entityType: 'USER',
      entityId: user.id,
      action: 'USER_CREATED',
      metadata: {
        name: user.name,
        email: user.email,
        role: user.role,
        managerId: user.managerId,
      },
      ipAddress,
    });

    return user;
  });

  const [dto] = await attachUserCounts(prisma, actor.organizationId, [created]);
  return dto!;
}

export async function updateUser(
  prisma: PrismaClient,
  actor: ActorContext,
  targetUserId: string,
  input: UpdateUserInput,
  ipAddress: string | null,
): Promise<UserListItemDto> {
  const target = await prisma.user.findFirst({
    where: {
      id: targetUserId,
      organizationId: actor.organizationId,
    },
  });

  if (!target) {
    throw Errors.notFound('Usuario nao encontrado.');
  }

  const nextRole = (input.role ?? target.role) as UserRole;
  const nextActive = input.active ?? target.active;

  if (target.id === actor.userId && nextActive === false) {
    throw Errors.unprocessable('Voce nao pode desativar a propria conta.');
  }

  if (target.role === 'ADMIN' && (nextRole !== 'ADMIN' || !nextActive)) {
    const otherActiveAdmins = await prisma.user.count({
      where: {
        organizationId: actor.organizationId,
        role: 'ADMIN',
        active: true,
        id: { not: target.id },
      },
    });
    if (otherActiveAdmins === 0) {
      throw Errors.unprocessable(
        'A organizacao deve manter pelo menos um administrador ativo.',
      );
    }
  }

  let nextManagerId: string | null = target.managerId;
  if (nextRole !== 'CONSULTANT') {
    nextManagerId = null;
  } else if (input.managerId !== undefined) {
    nextManagerId = await validateManagerInOrg(
      prisma,
      actor.organizationId,
      input.managerId,
      target.id,
    );
  }

  const isDeactivating = target.active && !nextActive;
  const isActivating = !target.active && nextActive;
  const now = new Date();

  const updated = await prisma.$transaction(async (tx) => {
    const saved = await tx.user.update({
      where: {
        organizationId_id: {
          organizationId: actor.organizationId,
          id: target.id,
        },
      },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        role: nextRole,
        managerId: nextManagerId,
        active: nextActive,
        ...(isDeactivating ? { tokenVersion: { increment: 1 } } : {}),
      },
      select: {
        id: true,
        organizationId: true,
        name: true,
        email: true,
        role: true,
        active: true,
        managerId: true,
        lastLoginAt: true,
        createdAt: true,
        manager: { select: { name: true } },
      },
    });

    if (isDeactivating) {
      await tx.session.updateMany({
        where: { userId: target.id, revokedAt: null },
        data: { revokedAt: now },
      });
    }

    await recordAuditLog(tx, {
      organizationId: actor.organizationId,
      actorId: actor.userId,
      entityType: 'USER',
      entityId: saved.id,
      action: isDeactivating
        ? 'USER_DEACTIVATED'
        : isActivating
          ? 'USER_ACTIVATED'
          : 'USER_UPDATED',
      metadata: {
        previousRole: target.role,
        nextRole,
        previousManagerId: target.managerId,
        nextManagerId,
        active: nextActive,
      },
      ipAddress,
    });

    return saved;
  });

  const [dto] = await attachUserCounts(prisma, actor.organizationId, [updated]);
  return dto!;
}

export async function redistributeUserPortfolio(
  prisma: PrismaClient,
  actor: ActorContext,
  input: RedistributePortfolioInput,
  ipAddress: string | null,
): Promise<{ transferredCustomersCount: number; transferredDealsCount: number }> {
  if (actor.visibleUserIds !== null) {
    if (
      !actor.visibleUserIds.includes(input.fromUserId) ||
      !actor.visibleUserIds.includes(input.toUserId)
    ) {
      throw Errors.forbidden(
        'Gerentes so podem redistribuir carteiras entre membros da propria equipe.',
      );
    }
  }

  const [fromUser, toUser] = await Promise.all([
    prisma.user.findFirst({
      where: { id: input.fromUserId, organizationId: actor.organizationId },
      select: { id: true, name: true },
    }),
    prisma.user.findFirst({
      where: { id: input.toUserId, organizationId: actor.organizationId, active: true },
      select: { id: true, name: true },
    }),
  ]);

  if (!fromUser) {
    throw Errors.notFound('Usuario de origem nao encontrado.');
  }
  if (!toUser) {
    throw Errors.unprocessable(
      'Usuario de destino deve estar ativo e pertencer a mesma organizacao.',
      [{ field: 'toUserId', message: 'Selecione um usuario ativo desta organizacao.' }],
    );
  }

  return prisma.$transaction(async (tx) => {
    const customersResult = await tx.customer.updateMany({
      where: {
        organizationId: actor.organizationId,
        ownerId: fromUser.id,
        archivedAt: null,
      },
      data: { ownerId: toUser.id },
    });

    let transferredDealsCount = 0;

    if (input.includeOpenDeals) {
      const openDeals = await tx.deal.findMany({
        where: {
          organizationId: actor.organizationId,
          ownerId: fromUser.id,
          archivedAt: null,
          stage: { type: 'OPEN' },
        },
        select: { id: true, stageId: true },
      });

      for (const deal of openDeals) {
        await tx.deal.update({
          where: {
            organizationId_id: {
              organizationId: actor.organizationId,
              id: deal.id,
            },
          },
          data: { ownerId: toUser.id },
        });

        await tx.dealHistory.create({
          data: {
            organizationId: actor.organizationId,
            dealId: deal.id,
            actorId: actor.userId,
            eventType: 'OWNER_CHANGED',
            fromStageId: deal.stageId,
            toStageId: deal.stageId,
            fromOwnerId: fromUser.id,
            toOwnerId: toUser.id,
            note:
              input.note ??
              `Redistribuicao de carteira de ${fromUser.name} para ${toUser.name}.`,
          },
        });
        transferredDealsCount += 1;
      }
    }

    await recordAuditLog(tx, {
      organizationId: actor.organizationId,
      actorId: actor.userId,
      entityType: 'USER',
      entityId: fromUser.id,
      action: 'PORTFOLIO_REDISTRIBUTED',
      metadata: {
        fromUserId: fromUser.id,
        toUserId: toUser.id,
        transferredCustomersCount: customersResult.count,
        transferredDealsCount,
        note: input.note ?? null,
      },
      ipAddress,
    });

    return {
      transferredCustomersCount: customersResult.count,
      transferredDealsCount,
    };
  });
}

export async function getTeamsOverview(
  prisma: PrismaClient,
  actor: ActorContext,
  query: TeamsQuery,
  now = new Date(),
): Promise<TeamsOverviewDto> {
  const org = await prisma.organization.findUniqueOrThrow({
    where: { id: actor.organizationId },
    select: { timezone: true },
  });

  const period = resolvePeriodRange(
    {
      preset: query.preset,
      periodStart: query.periodStart,
      periodEnd: query.periodEnd,
    },
    org.timezone,
    now,
  );

  const visibleUsers = await prisma.user.findMany({
    where: {
      organizationId: actor.organizationId,
      ...(actor.visibleUserIds !== null ? { id: { in: actor.visibleUserIds } } : {}),
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      active: true,
      managerId: true,
    },
    orderBy: [{ role: 'asc' }, { name: 'asc' }],
  });

  const userIds = visibleUsers.map((u) => u.id);

  const [closedDeals, openDeals, customerCounts] = await Promise.all([
    prisma.deal.findMany({
      where: {
        organizationId: actor.organizationId,
        archivedAt: null,
        ownerId: { in: userIds },
        closedAt: { gte: period.startUtc, lte: period.endUtc },
        stage: { type: { in: ['WON', 'LOST'] } },
      },
      select: {
        ownerId: true,
        amountCents: true,
        stage: { select: { type: true } },
      },
    }),
    prisma.deal.findMany({
      where: {
        organizationId: actor.organizationId,
        archivedAt: null,
        ownerId: { in: userIds },
        stage: { type: 'OPEN' },
      },
      select: { ownerId: true, amountCents: true },
    }),
    prisma.customer.groupBy({
      by: ['ownerId'],
      where: {
        organizationId: actor.organizationId,
        archivedAt: null,
        ownerId: { in: userIds },
      },
      _count: { _all: true },
    }),
  ]);

  const metricsMap = new Map<string, MemberMetricsDto>();
  const custMap = new Map(customerCounts.map((c) => [c.ownerId, c._count._all]));

  for (const u of visibleUsers) {
    metricsMap.set(u.id, {
      userId: u.id,
      name: u.name,
      email: u.email,
      role: u.role as UserRole,
      active: u.active,
      wonRevenueCents: 0,
      wonCount: 0,
      lostCount: 0,
      conversionRate: 0,
      openPipelineCents: 0,
      openDealsCount: 0,
      activeCustomersCount: custMap.get(u.id) ?? 0,
    });
  }

  for (const d of closedDeals) {
    const m = metricsMap.get(d.ownerId);
    if (!m) continue;
    if (d.stage.type === 'WON') {
      m.wonRevenueCents += d.amountCents;
      m.wonCount += 1;
    } else {
      m.lostCount += 1;
    }
  }

  for (const d of openDeals) {
    const m = metricsMap.get(d.ownerId);
    if (!m) continue;
    m.openPipelineCents += d.amountCents;
    m.openDealsCount += 1;
  }

  for (const m of metricsMap.values()) {
    m.conversionRate = calculateConversionRate(m.wonCount, m.lostCount);
  }

  const summarizeGroup = (members: MemberMetricsDto[]) => {
    const wonRevenueCents = members.reduce((acc, m) => acc + m.wonRevenueCents, 0);
    const wonCount = members.reduce((acc, m) => acc + m.wonCount, 0);
    const lostCount = members.reduce((acc, m) => acc + m.lostCount, 0);
    const openPipelineCents = members.reduce((acc, m) => acc + m.openPipelineCents, 0);
    const openDealsCount = members.reduce((acc, m) => acc + m.openDealsCount, 0);
    const activeCustomersCount = members.reduce((acc, m) => acc + m.activeCustomersCount, 0);
    return {
      wonRevenueCents,
      wonCount,
      lostCount,
      conversionRate: calculateConversionRate(wonCount, lostCount),
      openPipelineCents,
      openDealsCount,
      activeCustomersCount,
    };
  };

  const managers = visibleUsers.filter((u) => u.role === 'MANAGER');
  const assignedIds = new Set<string>();
  const teams: TeamGroupDto[] = [];

  for (const mgr of managers) {
    const teamMembersRaw = visibleUsers.filter(
      (u) => u.id === mgr.id || u.managerId === mgr.id,
    );
    const members = teamMembersRaw.map((u) => {
      assignedIds.add(u.id);
      return metricsMap.get(u.id)!;
    });
    teams.push({
      id: `team_${mgr.id}`,
      name: `Equipe ${mgr.name}`,
      managerId: mgr.id,
      managerName: mgr.name,
      totals: summarizeGroup(members),
      members,
    });
  }

  const unassigned = visibleUsers
    .filter((u) => !assignedIds.has(u.id))
    .map((u) => metricsMap.get(u.id)!);

  if (unassigned.length > 0) {
    teams.push({
      id: 'team_unassigned',
      name: 'Administracao e Sem Equipe Vinculada',
      managerId: null,
      managerName: null,
      totals: summarizeGroup(unassigned),
      members: unassigned,
    });
  }

  return {
    period: {
      startDate: period.startDate,
      endDate: period.endDate,
      timezone: period.timezone,
    },
    teams,
  };
}
