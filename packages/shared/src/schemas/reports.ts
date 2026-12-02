import { z } from 'zod';
import { STAGE_TYPES, type DealPriority, type StageType } from '../enums.js';
import { DASHBOARD_PERIOD_PRESETS, type DashboardKpisDto, type DashboardRevenuePointDto } from './dashboard.js';

const dateField = z
  .string()
  .trim()
  .refine((v) => !Number.isNaN(Date.parse(v)), { message: 'Data invalida.' });

export const salesReportQuerySchema = z.object({
  preset: z.enum(DASHBOARD_PERIOD_PRESETS).default('current_month'),
  periodStart: dateField.optional(),
  periodEnd: dateField.optional(),
  ownerId: z.string().min(1).optional(),
  managerId: z.string().min(1).optional(),
  stageType: z.enum(['ALL', ...STAGE_TYPES] as const).default('ALL'),
});

export type SalesReportQuery = z.infer<typeof salesReportQuerySchema>;

export interface SalesReportConsultantRowDto {
  userId: string;
  name: string;
  email: string;
  wonRevenueCents: number;
  wonCount: number;
  lostCount: number;
  conversionRate: number;
  openPipelineCents: number;
  openDealsCount: number;
}

export interface SalesReportDealRowDto {
  id: string;
  title: string;
  customerName: string;
  ownerName: string;
  stageName: string;
  stageType: StageType;
  amountCents: number;
  priority: DealPriority;
  closedAt: string | null;
  lossReason: string | null;
  createdAt: string;
}

export interface SalesReportDto {
  period: {
    preset: string;
    startDate: string;
    endDate: string;
    timezone: string;
  };
  summary: DashboardKpisDto;
  byPeriod: DashboardRevenuePointDto[];
  byConsultant: SalesReportConsultantRowDto[];
  deals: SalesReportDealRowDto[];
}
