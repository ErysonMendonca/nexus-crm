import type { Prisma, PrismaClient } from '@prisma/client';
import type {
  ConsultantRankingItemDto,
  CreateGoalInput,
  GoalScope,
  GoalsOverviewResponseDto,
  GoalWithProgressDto,
  ListGoalsQuery,
  UpdateGoalInput,
  UserRole,
} from '@nexus/shared';
import {
  diffDaysInclusive,
  formatDateOnly,
  getLocalDateParts,
  resolvePeriodRange,
  zonedEndOfDayUtc,
  zonedStartOfDayUtc,
} from '../../shared/dates.js';
import { Errors } from '../../shared/http-error.js';
import type { ActorContext } from '../../shared/scope.js';
import { recordAuditLog } from '../audit/audit.service.js';
import {
  calculateConversionRate,
  calculateGoalProgress,
} from '../reports/metrics.service.js';

function scopeSortOrder(scope: string): number {
  if (scope === 'ORGANIZATION') return 0;
  if (scope === 'TEAM') return 1;
  return 2;
}

function assertManagerCanManageGoal(
  actor: ActorContext,
  goal: { scope: string; userId: string | null; managerId: string | null },
): void {
  if (actor.role === 'ADMIN') return;
  if (actor.role !== 'MANAGER') {
    throw Errors.forbidden('Seu perfil nao pode gerenciar metas.');
  }
  if (goal.scope === 'ORGANIZATION') {
    throw Errors.forbidden('Apenas administradores podem gerenciar metas da organizacao.');
  }
  if (goal.scope === 'TEAM' && goal.managerId !== actor.userId) {
    throw Errors.forbidden('Gerentes so podem gerenciar a meta da propria equipe.');
  }
  if (goal.scope === 'INDIVIDUAL' && (!goal.userId || !actor.visibleUserIds?.includes(goal.userId))) {
    throw Errors.forbidden('Gerentes so podem gerenciar metas individuais da propria equipe.');
  }
}

export async function getGoalsOverview(
  prisma: PrismaClient,
  actor: ActorContext,
  query: ListGoalsQuery,
  now = new Date(),
): Promise<GoalsOverviewResponseDto> {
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

  // Filtro de visibilidade de metas por perfil (Seção 03 + D3)
  const visibilityConditions: Prisma.GoalWhereInput[] = [];
  if (actor.role === 'ADMIN') {
    // ve todas as metas da organizacao
  } else if (actor.role === 'MANAGER') {
    const teamIds = actor.visibleUserIds ?? [actor.userId];
    visibilityConditions.push(
      { scope: 'TEAM', managerId: actor.userId },
      { scope: 'INDIVIDUAL', userId: { in: teamIds } },
    );
  } else {
    visibilityConditions.push({ scope: 'INDIVIDUAL', userId: actor.userId });
  }

  const goalsWhere: Prisma.GoalWhereInput = {
    organizationId: actor.organizationId,
    ...(query.includeArchived ? {} : { archivedAt: null }),
    ...(query.scope ? { scope: query.scope } : {}),
    periodStart: { lte: period.endUtc },
    periodEnd: { gte: period.startUtc },
    ...(visibilityConditions.length > 0 ? { OR: visibilityConditions } : {}),
  };

  const [rawGoals, allOrgUsers] = await Promise.all([
    prisma.goal.findMany({
      where: goalsWhere,
      include: {
        user: { select: { id: true, name: true } },
        manager: { select: { id: true, name: true } },
      },
      orderBy: [{ periodStart: 'desc' }, { createdAt: 'desc' }],
    }),
    prisma.user.findMany({
      where: { organizationId: actor.organizationId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        active: true,
        managerId: true,
        manager: { select: { name: true } },
      },
    }),
  ]);

  const subordinatesByManager = new Map<string, string[]>();
  for (const u of allOrgUsers) {
    if (u.managerId) {
      const list = subordinatesByManager.get(u.managerId) ?? [];
      list.push(u.id);
      subordinatesByManager.set(u.managerId, list);
    }
  }

  const todayDateStr = formatDateOnly(getLocalDateParts(now, org.timezone));

  // Apura progresso real de cada meta sobre sua propria janela [periodStart, periodEnd]
  const goalsWithProgress: GoalWithProgressDto[] = await Promise.all(
    rawGoals.map(async (g) => {
      const startDate = formatDateOnly(getLocalDateParts(g.periodStart, org.timezone));
      const endDate = formatDateOnly(getLocalDateParts(g.periodEnd, org.timezone));
      const totalDays = Math.max(diffDaysInclusive(startDate, endDate), 1);

      let elapsedDays = 0;
      if (todayDateStr >= startDate && todayDateStr <= endDate) {
        elapsedDays = diffDaysInclusive(startDate, todayDateStr);
      } else if (todayDateStr > endDate) {
        elapsedDays = totalDays;
      }

      let ownerFilter: Prisma.DealWhereInput = {};
      if (g.scope === 'INDIVIDUAL' && g.userId) {
        ownerFilter = { ownerId: g.userId };
      } else if (g.scope === 'TEAM' && g.managerId) {
        const teamUserIds = [g.managerId, ...(subordinatesByManager.get(g.managerId) ?? [])];
        ownerFilter = { ownerId: { in: teamUserIds } };
      }

      const wonAgg = await prisma.deal.aggregate({
        where: {
          organizationId: actor.organizationId,
          archivedAt: null,
          ...ownerFilter,
          stage: { type: 'WON' },
          closedAt: { gte: g.periodStart, lte: g.periodEnd },
        },
        _sum: { amountCents: true },
      });

      const achievedCents = wonAgg._sum.amountCents ?? 0;
      const progress = calculateGoalProgress({
        goalId: g.id,
        scope: g.scope as GoalScope,
        targetCents: g.targetCents,
        achievedCents,
        elapsedDays,
        totalDays,
      });

      return {
        id: g.id,
        organizationId: g.organizationId,
        scope: g.scope as GoalScope,
        userId: g.userId,
        userName: g.user?.name ?? null,
        managerId: g.managerId,
        managerName: g.manager?.name ?? null,
        periodStart: g.periodStart.toISOString(),
        periodEnd: g.periodEnd.toISOString(),
        startDate,
        endDate,
        targetCents: g.targetCents,
        achievedCents: progress.achievedCents,
        percentage: progress.percentage,
        remainingCents: progress.remainingCents ?? 0,
        surplusCents: progress.surplusCents,
        projectedCents: progress.projectedCents,
        isEstimate: progress.isEstimate,
        elapsedDays: progress.elapsedDays,
        totalDays: progress.totalDays,
        archivedAt: g.archivedAt ? g.archivedAt.toISOString() : null,
      };
    }),
  );

  goalsWithProgress.sort((a, b) => scopeSortOrder(a.scope) - scopeSortOrder(b.scope));

  // Ranking de consultores/vendedores dentro do escopo autorizado no periodo filtrado
  const rankingUsers = allOrgUsers.filter(
    (u) =>
      u.active &&
      (actor.visibleUserIds === null || actor.visibleUserIds.includes(u.id)),
  );
  const rankingIds = rankingUsers.map((u) => u.id);

  const [closedInPeriod, openDeals] = await Promise.all([
    prisma.deal.findMany({
      where: {
        organizationId: actor.organizationId,
        archivedAt: null,
        ownerId: { in: rankingIds },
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
        ownerId: { in: rankingIds },
        stage: { type: 'OPEN' },
      },
      select: { ownerId: true, amountCents: true },
    }),
  ]);

  const individualGoalByUser = new Map<string, number>();
  for (const g of goalsWithProgress) {
    if (g.scope === 'INDIVIDUAL' && g.userId && !g.archivedAt && !individualGoalByUser.has(g.userId)) {
      individualGoalByUser.set(g.userId, g.targetCents);
    }
  }

  const statsMap = new Map<
    string,
    { wonRevenueCents: number; wonCount: number; lostCount: number; openPipelineCents: number }
  >();
  for (const u of rankingUsers) {
    statsMap.set(u.id, { wonRevenueCents: 0, wonCount: 0, lostCount: 0, openPipelineCents: 0 });
  }

  for (const d of closedInPeriod) {
    const st = statsMap.get(d.ownerId);
    if (!st) continue;
    if (d.stage.type === 'WON') {
      st.wonRevenueCents += d.amountCents;
      st.wonCount += 1;
    } else {
      st.lostCount += 1;
    }
  }

  for (const d of openDeals) {
    const st = statsMap.get(d.ownerId);
    if (!st) continue;
    st.openPipelineCents += d.amountCents;
  }

  const rankingRaw = rankingUsers.map((u) => {
    const st = statsMap.get(u.id)!;
    const conversionRate = calculateConversionRate(st.wonCount, st.lostCount);
    const targetCents = individualGoalByUser.get(u.id) ?? null;
    const goalPercentage =
      targetCents && targetCents > 0
        ? Math.round((st.wonRevenueCents / targetCents) * 1000) / 10
        : null;

    return {
      rank: 0,
      userId: u.id,
      name: u.name,
      email: u.email,
      role: u.role as UserRole,
      managerName: u.manager?.name ?? null,
      wonRevenueCents: st.wonRevenueCents,
      wonCount: st.wonCount,
      lostCount: st.lostCount,
      conversionRate,
      openPipelineCents: st.openPipelineCents,
      targetCents,
      goalPercentage,
    };
  });

  // Criterio oficial de ranking (Secao 06): vendas ganhas -> conversao -> qtd ganhos -> nome A-Z
  rankingRaw.sort((a, b) => {
    if (b.wonRevenueCents !== a.wonRevenueCents) return b.wonRevenueCents - a.wonRevenueCents;
    if (b.conversionRate !== a.conversionRate) return b.conversionRate - a.conversionRate;
    if (b.wonCount !== a.wonCount) return b.wonCount - a.wonCount;
    return a.name.localeCompare(b.name, 'pt-BR');
  });

  const ranking: ConsultantRankingItemDto[] = rankingRaw.map((item, idx) => ({
    ...item,
    rank: idx + 1,
  }));

  return {
    period: {
      startDate: period.startDate,
      endDate: period.endDate,
      timezone: period.timezone,
    },
    goals: goalsWithProgress,
    ranking,
  };
}

export async function createGoal(
  prisma: PrismaClient,
  actor: ActorContext,
  input: CreateGoalInput,
  ipAddress: string | null,
): Promise<{ id: string }> {
  assertManagerCanManageGoal(actor, {
    scope: input.scope,
    userId: input.userId ?? null,
    managerId: input.managerId ?? null,
  });

  const org = await prisma.organization.findUniqueOrThrow({
    where: { id: actor.organizationId },
    select: { timezone: true },
  });

  if (input.scope === 'INDIVIDUAL' && input.userId) {
    const user = await prisma.user.findFirst({
      where: { id: input.userId, organizationId: actor.organizationId, active: true },
      select: { id: true },
    });
    if (!user) {
      throw Errors.unprocessable('Usuario alvo invalido ou inativo nesta organizacao.', [
        { field: 'userId', message: 'Selecione um usuario ativo.' },
      ]);
    }
  }

  if (input.scope === 'TEAM' && input.managerId) {
    const mgr = await prisma.user.findFirst({
      where: {
        id: input.managerId,
        organizationId: actor.organizationId,
        active: true,
        role: { in: ['MANAGER', 'ADMIN'] },
      },
      select: { id: true },
    });
    if (!mgr) {
      throw Errors.unprocessable('Gerente alvo invalido ou inativo nesta organizacao.', [
        { field: 'managerId', message: 'Selecione um gerente ativo.' },
      ]);
    }
  }

  const periodStartUtc = zonedStartOfDayUtc(input.periodStart, org.timezone);
  const periodEndUtc = zonedEndOfDayUtc(input.periodEnd, org.timezone);

  const duplicate = await prisma.goal.findFirst({
    where: {
      organizationId: actor.organizationId,
      archivedAt: null,
      scope: input.scope,
      userId: input.scope === 'INDIVIDUAL' ? (input.userId ?? null) : null,
      managerId: input.scope === 'TEAM' ? (input.managerId ?? null) : null,
      periodStart: periodStartUtc,
      periodEnd: periodEndUtc,
    },
    select: { id: true },
  });

  if (duplicate) {
    throw Errors.conflict('Ja existe uma meta ativa identica cadastrada para este escopo e periodo.');
  }

  const created = await prisma.$transaction(async (tx) => {
    const goal = await tx.goal.create({
      data: {
        organizationId: actor.organizationId,
        scope: input.scope,
        userId: input.scope === 'INDIVIDUAL' ? (input.userId ?? null) : null,
        managerId: input.scope === 'TEAM' ? (input.managerId ?? null) : null,
        periodStart: periodStartUtc,
        periodEnd: periodEndUtc,
        targetCents: input.targetCents,
      },
      select: { id: true },
    });

    await recordAuditLog(tx, {
      organizationId: actor.organizationId,
      actorId: actor.userId,
      entityType: 'GOAL',
      entityId: goal.id,
      action: 'GOAL_CREATED',
      metadata: {
        scope: input.scope,
        userId: input.userId ?? null,
        managerId: input.managerId ?? null,
        targetCents: input.targetCents,
        periodStart: input.periodStart,
        periodEnd: input.periodEnd,
      },
      ipAddress,
    });

    return goal;
  });

  return created;
}

export async function updateGoal(
  prisma: PrismaClient,
  actor: ActorContext,
  goalId: string,
  input: UpdateGoalInput,
  ipAddress: string | null,
): Promise<{ id: string }> {
  const existing = await prisma.goal.findFirst({
    where: { id: goalId, organizationId: actor.organizationId },
  });

  if (!existing) {
    throw Errors.notFound('Meta nao encontrada.');
  }

  assertManagerCanManageGoal(actor, existing);

  const org = await prisma.organization.findUniqueOrThrow({
    where: { id: actor.organizationId },
    select: { timezone: true },
  });

  const nextStart = input.periodStart
    ? zonedStartOfDayUtc(input.periodStart, org.timezone)
    : existing.periodStart;
  const nextEnd = input.periodEnd
    ? zonedEndOfDayUtc(input.periodEnd, org.timezone)
    : existing.periodEnd;

  if (nextEnd < nextStart) {
    throw Errors.unprocessable('A data final deve ser igual ou posterior a data inicial.', [
      { field: 'periodEnd', message: 'Periodo invalido.' },
    ]);
  }

  await prisma.$transaction(async (tx) => {
    await tx.goal.update({
      where: { id: existing.id },
      data: {
        periodStart: nextStart,
        periodEnd: nextEnd,
        ...(input.targetCents !== undefined ? { targetCents: input.targetCents } : {}),
      },
    });

    await recordAuditLog(tx, {
      organizationId: actor.organizationId,
      actorId: actor.userId,
      entityType: 'GOAL',
      entityId: existing.id,
      action: 'GOAL_UPDATED',
      metadata: {
        updatedFields: Object.keys(input),
        targetCents: input.targetCents ?? existing.targetCents,
      },
      ipAddress,
    });
  });

  return { id: existing.id };
}

export async function archiveGoal(
  prisma: PrismaClient,
  actor: ActorContext,
  goalId: string,
  ipAddress: string | null,
): Promise<{ id: string }> {
  const existing = await prisma.goal.findFirst({
    where: { id: goalId, organizationId: actor.organizationId },
  });

  if (!existing) {
    throw Errors.notFound('Meta nao encontrada.');
  }

  assertManagerCanManageGoal(actor, existing);

  await prisma.$transaction(async (tx) => {
    await tx.goal.update({
      where: { id: existing.id },
      data: { archivedAt: existing.archivedAt ?? new Date() },
    });

    await recordAuditLog(tx, {
      organizationId: actor.organizationId,
      actorId: actor.userId,
      entityType: 'GOAL',
      entityId: existing.id,
      action: 'GOAL_ARCHIVED',
      metadata: { scope: existing.scope },
      ipAddress,
    });
  });

  return { id: existing.id };
}
