import { z } from 'zod';
import type { GoalScope, StageType, TaskPriority, TaskStatus } from '../enums.js';

export const DASHBOARD_PERIOD_PRESETS = [
  'current_month',
  'previous_month',
  '7d',
  '30d',
  'custom',
] as const;
export type DashboardPeriodPreset = (typeof DASHBOARD_PERIOD_PRESETS)[number];

export const DASHBOARD_PERIOD_PRESET_LABELS: Record<DashboardPeriodPreset, string> = {
  current_month: 'Mes atual',
  previous_month: 'Mes anterior',
  '7d': 'Ultimos 7 dias',
  '30d': 'Ultimos 30 dias',
  custom: 'Personalizado',
};

const dateOnlyOrIsoSchema = z
  .string()
  .trim()
  .refine((v) => !Number.isNaN(Date.parse(v)), { message: 'Data invalida.' });

export const dashboardQuerySchema = z.object({
  preset: z.enum(DASHBOARD_PERIOD_PRESETS).default('current_month'),
  periodStart: dateOnlyOrIsoSchema.optional(),
  periodEnd: dateOnlyOrIsoSchema.optional(),
  ownerId: z.string().min(1).optional(),
  managerId: z.string().min(1).optional(),
});

export type DashboardQuery = z.infer<typeof dashboardQuerySchema>;

export interface DashboardKpisDto {
  wonRevenueCents: number;
  wonCount: number;
  lostCount: number;
  conversionRate: number;
  openPipelineCents: number;
  openDealsCount: number;
  activeCustomersCount: number;
}

export interface DashboardGoalProgressDto {
  goalId: string | null;
  scope: GoalScope;
  targetCents: number | null;
  achievedCents: number;
  percentage: number | null;
  remainingCents: number | null;
  surplusCents: number;
  projectedCents: number | null;
  isEstimate: boolean;
  elapsedDays: number;
  totalDays: number;
}

export interface DashboardRevenuePointDto {
  bucketKey: string;
  label: string;
  wonRevenueCents: number;
  wonCount: number;
  lostCount: number;
}

export interface DashboardFunnelItemDto {
  stageId: string;
  stageName: string;
  stageColor: string;
  stageType: StageType;
  dealsCount: number;
  totalAmountCents: number;
}

export interface DashboardTaskSummaryDto {
  id: string;
  title: string;
  dueAt: string;
  priority: TaskPriority;
  status: TaskStatus;
  isOverdue: boolean;
  assigneeName: string;
  customerName: string | null;
  dealId: string | null;
  dealTitle: string | null;
}

export interface DashboardResponseDto {
  period: {
    preset: DashboardPeriodPreset;
    startDate: string;
    endDate: string;
    startUtc: string;
    endUtc: string;
    timezone: string;
  };
  kpis: DashboardKpisDto;
  goalProgress: DashboardGoalProgressDto;
  revenueSeries: DashboardRevenuePointDto[];
  funnelBreakdown: DashboardFunnelItemDto[];
  upcomingTasks: DashboardTaskSummaryDto[];
}
