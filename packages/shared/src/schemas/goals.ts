import { z } from 'zod';
import { GOAL_SCOPES, type GoalScope, type UserRole } from '../enums.js';
import { positiveCentsSchema } from '../money.js';
import { DASHBOARD_PERIOD_PRESETS } from './dashboard.js';

const dateFieldSchema = z
  .string()
  .trim()
  .refine((v) => !Number.isNaN(Date.parse(v)), { message: 'Informe uma data valida.' });

const optionalIdField = z
  .string()
  .trim()
  .transform((v) => (v === '' ? null : v))
  .nullable()
  .optional();

export const createGoalSchema = z
  .object({
    scope: z.enum(GOAL_SCOPES),
    userId: optionalIdField,
    managerId: optionalIdField,
    periodStart: dateFieldSchema,
    periodEnd: dateFieldSchema,
    targetCents: positiveCentsSchema,
  })
  .superRefine((data, ctx) => {
    if (data.periodEnd.slice(0, 10) < data.periodStart.slice(0, 10)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['periodEnd'],
        message: 'A data final deve ser igual ou posterior a data inicial.',
      });
    }
    if (data.scope === 'INDIVIDUAL') {
      if (!data.userId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['userId'],
          message: 'Selecione o usuario para meta individual.',
        });
      }
      if (data.managerId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['managerId'],
          message: 'Meta individual nao deve informar managerId.',
        });
      }
    }
    if (data.scope === 'TEAM') {
      if (!data.managerId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['managerId'],
          message: 'Selecione o gerente da equipe para meta coletiva.',
        });
      }
      if (data.userId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['userId'],
          message: 'Meta de equipe nao deve informar userId.',
        });
      }
    }
    if (data.scope === 'ORGANIZATION' && (data.userId || data.managerId)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['scope'],
        message: 'Meta organizacional nao deve vincular usuario ou gerente especifico.',
      });
    }
  });

export type CreateGoalInput = z.infer<typeof createGoalSchema>;

export const updateGoalSchema = z
  .object({
    periodStart: dateFieldSchema.optional(),
    periodEnd: dateFieldSchema.optional(),
    targetCents: positiveCentsSchema.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Informe ao menos um campo para atualizar.',
  })
  .refine(
    (data) =>
      !data.periodStart ||
      !data.periodEnd ||
      data.periodEnd.slice(0, 10) >= data.periodStart.slice(0, 10),
    {
      message: 'A data final deve ser igual ou posterior a data inicial.',
      path: ['periodEnd'],
    },
  );

export type UpdateGoalInput = z.infer<typeof updateGoalSchema>;

export const listGoalsQuerySchema = z.object({
  scope: z.enum(GOAL_SCOPES).optional(),
  preset: z.enum(DASHBOARD_PERIOD_PRESETS).default('current_month'),
  periodStart: z.string().trim().optional(),
  periodEnd: z.string().trim().optional(),
  includeArchived: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
});

export type ListGoalsQuery = z.infer<typeof listGoalsQuerySchema>;

export interface GoalWithProgressDto {
  id: string;
  organizationId: string;
  scope: GoalScope;
  userId: string | null;
  userName: string | null;
  managerId: string | null;
  managerName: string | null;
  periodStart: string;
  periodEnd: string;
  startDate: string;
  endDate: string;
  targetCents: number;
  achievedCents: number;
  percentage: number | null;
  remainingCents: number;
  surplusCents: number;
  projectedCents: number | null;
  isEstimate: boolean;
  elapsedDays: number;
  totalDays: number;
  archivedAt: string | null;
}

export interface ConsultantRankingItemDto {
  rank: number;
  userId: string;
  name: string;
  email: string;
  role: UserRole;
  managerName: string | null;
  wonRevenueCents: number;
  wonCount: number;
  lostCount: number;
  conversionRate: number;
  openPipelineCents: number;
  targetCents: number | null;
  goalPercentage: number | null;
}

export interface GoalsOverviewResponseDto {
  period: {
    startDate: string;
    endDate: string;
    timezone: string;
  };
  goals: GoalWithProgressDto[];
  ranking: ConsultantRankingItemDto[];
}
