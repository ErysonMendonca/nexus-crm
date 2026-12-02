import type { PrismaClient } from '@prisma/client';
import {
  DEAL_PRIORITY_LABELS,
  formatCentsToBRL,
  STAGE_TYPE_LABELS,
  type DashboardRevenuePointDto,
  type DealPriority,
  type SalesReportConsultantRowDto,
  type SalesReportDealRowDto,
  type SalesReportDto,
  type SalesReportQuery,
  type StageType,
} from '@nexus/shared';
import { buildSafeCsv } from '../../shared/csv.js';
import {
  buildTimeBuckets,
  getDateBucketKey,
  resolvePeriodRange,
} from '../../shared/dates.js';
import type { ActorContext } from '../../shared/scope.js';
import { recordAuditLog } from '../audit/audit.service.js';
import {
  calculateConversionRate,
  resolveMetricsScope,
} from './metrics.service.js';

export async function getSalesReport(
  prisma: PrismaClient,
  actor: ActorContext,
  query: SalesReportQuery,
  now = new Date(),
): Promise<SalesReportDto> {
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

  const scope = await resolveMetricsScope(prisma, actor, {
    ownerId: query.ownerId,
    managerId: query.managerId,
  });

  const ownerFilter = scope.userIds ? { ownerId: { in: scope.userIds } } : {};

  const [closedInPeriod, openDeals, activeCustomersCount, usersInScope] = await Promise.all([
    prisma.deal.findMany({
      where: {
        organizationId: actor.organizationId,
        archivedAt: null,
        ...ownerFilter,
        closedAt: { gte: period.startUtc, lte: period.endUtc },
        stage: { type: { in: ['WON', 'LOST'] } },
      },
      include: {
        customer: { select: { name: true } },
        owner: { select: { id: true, name: true, email: true } },
        stage: { select: { name: true, type: true } },
      },
      orderBy: [{ closedAt: 'desc' }, { updatedAt: 'desc' }],
    }),
    prisma.deal.findMany({
      where: {
        organizationId: actor.organizationId,
        archivedAt: null,
        ...ownerFilter,
        stage: { type: 'OPEN' },
      },
      include: {
        customer: { select: { name: true } },
        owner: { select: { id: true, name: true, email: true } },
        stage: { select: { name: true, type: true } },
      },
      orderBy: { updatedAt: 'desc' },
    }),
    prisma.customer.count({
      where: {
        organizationId: actor.organizationId,
        archivedAt: null,
        ...ownerFilter,
      },
    }),
    prisma.user.findMany({
      where: {
        organizationId: actor.organizationId,
        ...(scope.userIds ? { id: { in: scope.userIds } } : {}),
      },
      select: { id: true, name: true, email: true },
      orderBy: { name: 'asc' },
    }),
  ]);

  // Totais identicos ao Dashboard (mesma fonte de verdade)
  let wonRevenueCents = 0;
  let wonCount = 0;
  let lostCount = 0;

  const { granularity, buckets } = buildTimeBuckets(period.startDate, period.endDate);
  const periodMap = new Map<string, DashboardRevenuePointDto>();
  for (const b of buckets) {
    periodMap.set(b.bucketKey, {
      bucketKey: b.bucketKey,
      label: b.label,
      wonRevenueCents: 0,
      wonCount: 0,
      lostCount: 0,
    });
  }

  const consultantMap = new Map<string, SalesReportConsultantRowDto>();
  for (const u of usersInScope) {
    consultantMap.set(u.id, {
      userId: u.id,
      name: u.name,
      email: u.email,
      wonRevenueCents: 0,
      wonCount: 0,
      lostCount: 0,
      conversionRate: 0,
      openPipelineCents: 0,
      openDealsCount: 0,
    });
  }

  for (const d of closedInPeriod) {
    const isWon = d.stage.type === 'WON';
    if (isWon) {
      wonRevenueCents += d.amountCents;
      wonCount += 1;
    } else {
      lostCount += 1;
    }

    const row = consultantMap.get(d.ownerId);
    if (row) {
      if (isWon) {
        row.wonRevenueCents += d.amountCents;
        row.wonCount += 1;
      } else {
        row.lostCount += 1;
      }
    }

    if (d.closedAt) {
      const key = getDateBucketKey(d.closedAt, period.timezone, granularity);
      const bucket = periodMap.get(key);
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
  for (const d of openDeals) {
    openPipelineCents += d.amountCents;
    const row = consultantMap.get(d.ownerId);
    if (row) {
      row.openPipelineCents += d.amountCents;
      row.openDealsCount += 1;
    }
  }

  const byConsultant: SalesReportConsultantRowDto[] = Array.from(consultantMap.values())
    .map((r) => ({
      ...r,
      conversionRate: calculateConversionRate(r.wonCount, r.lostCount),
    }))
    .sort((a, b) => {
      if (b.wonRevenueCents !== a.wonRevenueCents) return b.wonRevenueCents - a.wonRevenueCents;
      if (b.conversionRate !== a.conversionRate) return b.conversionRate - a.conversionRate;
      return a.name.localeCompare(b.name, 'pt-BR');
    });

  const combinedDeals = [
    ...(query.stageType === 'OPEN'
      ? []
      : closedInPeriod.filter(
          (d) => query.stageType === 'ALL' || d.stage.type === query.stageType,
        )),
    ...(query.stageType === 'ALL' || query.stageType === 'OPEN' ? openDeals : []),
  ];

  const deals: SalesReportDealRowDto[] = combinedDeals.map((d) => ({
    id: d.id,
    title: d.title,
    customerName: d.customer.name,
    ownerName: d.owner.name,
    stageName: d.stage.name,
    stageType: d.stage.type as StageType,
    amountCents: d.amountCents,
    priority: d.priority as DealPriority,
    closedAt: d.closedAt ? d.closedAt.toISOString() : null,
    lossReason: d.lossReason,
    createdAt: d.createdAt.toISOString(),
  }));

  return {
    period: {
      preset: period.preset,
      startDate: period.startDate,
      endDate: period.endDate,
      timezone: period.timezone,
    },
    summary: {
      wonRevenueCents,
      wonCount,
      lostCount,
      conversionRate: calculateConversionRate(wonCount, lostCount),
      openPipelineCents,
      openDealsCount: openDeals.length,
      activeCustomersCount,
    },
    byPeriod: Array.from(periodMap.values()),
    byConsultant,
    deals,
  };
}

export async function exportSalesReportCsv(
  prisma: PrismaClient,
  actor: ActorContext,
  query: SalesReportQuery,
  ipAddress: string | null,
): Promise<{ filename: string; csvContent: string }> {
  const report = await getSalesReport(prisma, actor, query);

  const formatDateTime = (iso: string | null) => {
    if (!iso) return '';
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: report.period.timezone,
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  };

  const headers = [
    'Oportunidade',
    'Cliente',
    'Responsavel',
    'Etapa',
    'Situacao',
    'Prioridade',
    'Valor (BRL)',
    'Valor (Centavos)',
    'Fechamento',
    'Motivo da Perda',
  ];

  const rows = report.deals.map((d) => [
    d.title,
    d.customerName,
    d.ownerName,
    d.stageName,
    STAGE_TYPE_LABELS[d.stageType],
    DEAL_PRIORITY_LABELS[d.priority],
    formatCentsToBRL(d.amountCents).replace(/\u00a0/g, ' '),
    d.amountCents,
    formatDateTime(d.closedAt),
    d.lossReason ?? '',
  ]);

  const csvContent = buildSafeCsv(headers, rows);
  const filename = `nexus-relatorio-vendas-${report.period.startDate}_a_${report.period.endDate}.csv`;

  await recordAuditLog(prisma, {
    organizationId: actor.organizationId,
    actorId: actor.userId,
    entityType: 'REPORT',
    entityId: 'sales_csv',
    action: 'REPORT_EXPORTED',
    metadata: {
      periodStart: report.period.startDate,
      periodEnd: report.period.endDate,
      stageType: query.stageType,
      exportedRows: rows.length,
    },
    ipAddress,
  });

  return { filename, csvContent };
}
