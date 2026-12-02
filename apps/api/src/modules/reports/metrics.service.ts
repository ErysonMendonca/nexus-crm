import type { PrismaClient } from '@prisma/client';
import type {
  DashboardFunnelItemDto,
  DashboardGoalProgressDto,
  DashboardKpisDto,
  DashboardQuery,
  DashboardResponseDto,
  DashboardRevenuePointDto,
  DashboardTaskSummaryDto,
  GoalScope,
  StageType,
  TaskPriority,
  TaskStatus,
} from '@nexus/shared';
import {
  buildTimeBuckets,
  getDateBucketKey,
  resolvePeriodRange,
} from '../../shared/dates.js';
import { Errors } from '../../shared/http-error.js';
import type { ActorContext } from '../../shared/scope.js';

export interface ResolvedMetricsScope {
  /** null = toda organizacao (ADMIN sem filtro); string[] = subconjunto de usuarios */
  userIds: string[] | null;
  goalScope: GoalScope;
  goalUserId: string | null;
  goalManagerId: string | null;
}

export function calculateConversionRate(wonCount: number, lostCount: number): number {
  const totalClosed = wonCount + lostCount;
  if (totalClosed <= 0) return 0;
  return Math.round((wonCount / totalClosed) * 1000) / 10;
}

export function calculateGoalProgress(params: {
  goalId: string | null;
  scope: GoalScope;
  targetCents: number | null;
  achievedCents: number;
  elapsedDays: number;
  totalDays: number;
}): DashboardGoalProgressDto {
  const { goalId, scope, targetCents, achievedCents, elapsedDays, totalDays } = params;

  const hasValidTarget = targetCents !== null && targetCents > 0;
  const percentage = hasValidTarget
    ? Math.round((achievedCents / targetCents) * 1000) / 10
    : null;
  const remainingCents = hasValidTarget ? Math.max(targetCents - achievedCents, 0) : null;
  const surplusCents = hasValidTarget && achievedCents > targetCents ? achievedCents - targetCents : 0;

  let projectedCents: number | null = null;
  let isEstimate = false;

  if (elapsedDays >= 1 && elapsedDays < totalDays) {
    projectedCents = Math.round((achievedCents / elapsedDays) * totalDays);
    isEstimate = true;
  } else if (elapsedDays >= totalDays && totalDays > 0) {
    projectedCents = achievedCents;
    isEstimate = false;
  }

  return {
    goalId,
    scope,
    targetCents: hasValidTarget ? targetCents : null,
    achievedCents,
    percentage,
    remainingCents,
    surplusCents,
    projectedCents,
    isEstimate,
    elapsedDays,
    totalDays,
  };
}

export async function resolveMetricsScope(
  prisma: PrismaClient,
  actor: ActorContext,
  filters: { ownerId?: string; managerId?: string },
): Promise<ResolvedMetricsScope> {
  if (actor.role === 'CONSULTANT') {
    if (
      (filters.ownerId && filters.ownerId !== actor.userId) ||
      filters.managerId
    ) {
      throw Errors.forbidden('Consultores so podem visualizar os proprios indicadores.');
    }
    return {
      userIds: [actor.userId],
      goalScope: 'INDIVIDUAL',
      goalUserId: actor.userId,
      goalManagerId: null,
    };
  }

  if (actor.role === 'MANAGER') {
    if (filters.managerId && filters.managerId !== actor.userId) {
      throw Errors.forbidden('Gerentes so podem visualizar indicadores da propria equipe.');
    }
    if (filters.ownerId) {
      if (!actor.visibleUserIds?.includes(filters.ownerId)) {
        throw Errors.forbidden('O consultor selecionado nao pertence a sua equipe.');
      }
      return {
        userIds: [filters.ownerId],
        goalScope: 'INDIVIDUAL',
        goalUserId: filters.ownerId,
        goalManagerId: null,
      };
    }
    return {
      userIds: actor.visibleUserIds ?? [actor.userId],
      goalScope: 'TEAM',
      goalUserId: null,
      goalManagerId: actor.userId,
    };
  }

  // ADMIN
  if (filters.ownerId) {
    const user = await prisma.user.findFirst({
      where: { id: filters.ownerId, organizationId: actor.organizationId },
      select: { id: true },
    });
    if (!user) {
      throw Errors.notFound('Usuario nao encontrado nesta organizacao.');
    }
    return {
      userIds: [user.id],
      goalScope: 'INDIVIDUAL',
      goalUserId: user.id,
      goalManagerId: null,
    };
  }

  if (filters.managerId) {
    const manager = await prisma.user.findFirst({
      where: { id: filters.managerId, organizationId: actor.organizationId },
      select: { id: true },
    });
    if (!manager) {
      throw Errors.notFound('Gerente nao encontrado nesta organizacao.');
    }
    const subordinates = await prisma.user.findMany({
      where: { organizationId: actor.organizationId, managerId: manager.id },
      select: { id: true },
    });
    return {
      userIds: [manager.id, ...subordinates.map((s) => s.id)],
      goalScope: 'TEAM',
      goalUserId: null,
      goalManagerId: manager.id,
    };
  }

  return {
    userIds: null,
    goalScope: 'ORGANIZATION',
    goalUserId: null,
    goalManagerId: null,
  };
}

export async function getDashboardMetrics(
  prisma: PrismaClient,
  actor: ActorContext,
  query: DashboardQuery,
  now = new Date(),
): Promise<DashboardResponseDto> {
  const organization = await prisma.organization.findUniqueOrThrow({
    where: { id: actor.organizationId },
    select: { timezone: true },
  });

  const period = resolvePeriodRange(
    {
      preset: query.preset,
      periodStart: query.periodStart,
      periodEnd: query.periodEnd,
    },
    organization.timezone,
    now,
  );

  const scope = await resolveMetricsScope(prisma, actor, {
    ownerId: query.ownerId,
    managerId: query.managerId,
  });

  const ownerFilter = scope.userIds ? { ownerId: { in: scope.userIds } } : {};
  const assigneeFilter = scope.userIds ? { assigneeId: { in: scope.userIds } } : {};

  const [stages, closedDealsInPeriod, openDeals, activeCustomersCount, matchingGoal, rawTasks] =
    await Promise.all([
      prisma.pipelineStage.findMany({
        where: { organizationId: actor.organizationId },
        orderBy: { position: 'asc' },
      }),
      prisma.deal.findMany({
        where: {
          organizationId: actor.organizationId,
          archivedAt: null,
          ...ownerFilter,
          closedAt: {
            gte: period.startUtc,
            lte: period.endUtc,
          },
          stage: {
            type: { in: ['WON', 'LOST'] },
          },
        },
        select: {
          id: true,
          stageId: true,
          amountCents: true,
          closedAt: true,
          stage: { select: { type: true } },
        },
      }),
      prisma.deal.findMany({
        where: {
          organizationId: actor.organizationId,
          archivedAt: null,
          ...ownerFilter,
          stage: { type: 'OPEN' },
        },
        select: {
          id: true,
          stageId: true,
          amountCents: true,
        },
      }),
      prisma.customer.count({
        where: {
          organizationId: actor.organizationId,
          archivedAt: null,
          ...ownerFilter,
        },
      }),
      prisma.goal.findFirst({
        where: {
          organizationId: actor.organizationId,
          archivedAt: null,
          scope: scope.goalScope,
          ...(scope.goalScope === 'INDIVIDUAL' ? { userId: scope.goalUserId } : {}),
          ...(scope.goalScope === 'TEAM' ? { managerId: scope.goalManagerId } : {}),
          periodStart: { lte: period.endUtc },
          periodEnd: { gte: period.startUtc },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.task.findMany({
        where: {
          organizationId: actor.organizationId,
          ...assigneeFilter,
          status: { in: ['PENDING', 'IN_PROGRESS'] },
        },
        include: {
          assignee: { select: { name: true } },
          customer: { select: { name: true } },
          deal: { select: { id: true, title: true } },
        },
        orderBy: { dueAt: 'asc' },
        take: 6,
      }),
    ]);

  let wonRevenueCents = 0;
  let wonCount = 0;
  let lostCount = 0;

  const { granularity, buckets } = buildTimeBuckets(period.startDate, period.endDate);
  const seriesMap = new Map<string, DashboardRevenuePointDto>();
  for (const b of buckets) {
    seriesMap.set(b.bucketKey, {
      bucketKey: b.bucketKey,
      label: b.label,
      wonRevenueCents: 0,
      wonCount: 0,
      lostCount: 0,
    });
  }

  const closedByStage = new Map<string, { count: number; amount: number }>();

  for (const d of closedDealsInPeriod) {
    const isWon = d.stage.type === 'WON';
    if (isWon) {
      wonRevenueCents += d.amountCents;
      wonCount += 1;
    } else {
      lostCount += 1;
    }

    const prevStageAgg = closedByStage.get(d.stageId) ?? { count: 0, amount: 0 };
    prevStageAgg.count += 1;
    prevStageAgg.amount += d.amountCents;
    closedByStage.set(d.stageId, prevStageAgg);

    if (d.closedAt) {
      const key = getDateBucketKey(d.closedAt, period.timezone, granularity);
      const bucket = seriesMap.get(key);
      if (bucket) {
        if (isWon) {
          bucket.wonRevenueCents += d.amountCents;
          bucket.wonCount += 1;
        } else {
          bucket.lostCount += 1;
        }
      }
    }
  }

  let openPipelineCents = 0;
  const openByStage = new Map<string, { count: number; amount: number }>();
  for (const d of openDeals) {
    openPipelineCents += d.amountCents;
    const prev = openByStage.get(d.stageId) ?? { count: 0, amount: 0 };
    prev.count += 1;
    prev.amount += d.amountCents;
    openByStage.set(d.stageId, prev);
  }

  const kpis: DashboardKpisDto = {
    wonRevenueCents,
    wonCount,
    lostCount,
    conversionRate: calculateConversionRate(wonCount, lostCount),
    openPipelineCents,
    openDealsCount: openDeals.length,
    activeCustomersCount,
  };

  const goalProgress = calculateGoalProgress({
    goalId: matchingGoal?.id ?? null,
    scope: scope.goalScope,
    targetCents: matchingGoal?.targetCents ?? null,
    achievedCents: wonRevenueCents,
    elapsedDays: period.elapsedDays,
    totalDays: period.totalDays,
  });

  const funnelBreakdown: DashboardFunnelItemDto[] = stages.map((s) => {
    const agg = s.type === 'OPEN' ? openByStage.get(s.id) : closedByStage.get(s.id);
    return {
      stageId: s.id,
      stageName: s.name,
      stageColor: s.color,
      stageType: s.type as StageType,
      dealsCount: agg?.count ?? 0,
      totalAmountCents: agg?.amount ?? 0,
    };
  });

  const upcomingTasks: DashboardTaskSummaryDto[] = rawTasks.map((t) => ({
    id: t.id,
    title: t.title,
    dueAt: t.dueAt.toISOString(),
    priority: t.priority as TaskPriority,
    status: t.status as TaskStatus,
    isOverdue: t.dueAt.getTime() < now.getTime(),
    assigneeName: t.assignee.name,
    customerName: t.customer?.name ?? null,
    dealId: t.deal?.id ?? null,
    dealTitle: t.deal?.title ?? null,
  }));

  return {
    period: {
      preset: period.preset,
      startDate: period.startDate,
      endDate: period.endDate,
      startUtc: period.startUtc.toISOString(),
      endUtc: period.endUtc.toISOString(),
      timezone: period.timezone,
    },
    kpis,
    goalProgress,
    revenueSeries: Array.from(seriesMap.values()),
    funnelBreakdown,
    upcomingTasks,
  };
}
