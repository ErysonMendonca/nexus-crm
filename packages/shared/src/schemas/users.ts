import { z } from 'zod';
import { USER_ROLES, type UserRole } from '../enums.js';
import { passwordSchema } from './auth.js';
import { DASHBOARD_PERIOD_PRESETS } from './dashboard.js';

const optionalManagerIdSchema = z
  .string()
  .trim()
  .transform((v) => (v === '' ? null : v))
  .nullable()
  .optional();

export const createUserSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'O nome deve ter no minimo 2 caracteres.')
      .max(120, 'O nome deve ter no maximo 120 caracteres.'),
    email: z.string().trim().toLowerCase().email('Informe um e-mail valido.'),
    password: passwordSchema,
    role: z.enum(USER_ROLES),
    managerId: optionalManagerIdSchema,
  })
  .refine((data) => !(data.role !== 'CONSULTANT' && data.managerId), {
    message: 'Apenas consultores podem ser vinculados a um gerente.',
    path: ['managerId'],
  });

export type CreateUserInput = z.infer<typeof createUserSchema>;

export const updateUserSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'O nome deve ter no minimo 2 caracteres.')
      .max(120, 'O nome deve ter no maximo 120 caracteres.')
      .optional(),
    role: z.enum(USER_ROLES).optional(),
    managerId: optionalManagerIdSchema,
    active: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Informe ao menos um campo para atualizar.',
  });

export type UpdateUserInput = z.infer<typeof updateUserSchema>;

export const listUsersQuerySchema = z.object({
  role: z.enum(USER_ROLES).optional(),
  active: z.enum(['true', 'false', 'all']).default('all'),
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
});

export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;

export const redistributePortfolioSchema = z
  .object({
    fromUserId: z.string().min(1, 'Selecione o usuario de origem.'),
    toUserId: z.string().min(1, 'Selecione o usuario de destino.'),
    includeOpenDeals: z.boolean().default(true),
    note: z
      .string()
      .trim()
      .max(500)
      .transform((v) => (v === '' ? null : v))
      .nullable()
      .optional(),
  })
  .refine((d) => d.fromUserId !== d.toUserId, {
    message: 'Selecione um responsavel de destino diferente da origem.',
    path: ['toUserId'],
  });

export type RedistributePortfolioInput = z.infer<typeof redistributePortfolioSchema>;

export const teamsQuerySchema = z.object({
  preset: z.enum(DASHBOARD_PERIOD_PRESETS).default('current_month'),
  periodStart: z.string().trim().optional(),
  periodEnd: z.string().trim().optional(),
});

export type TeamsQuery = z.infer<typeof teamsQuerySchema>;

export interface UserListItemDto {
  id: string;
  organizationId: string;
  name: string;
  email: string;
  role: UserRole;
  active: boolean;
  managerId: string | null;
  managerName: string | null;
  activeCustomersCount: number;
  openDealsCount: number;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface MemberMetricsDto {
  userId: string;
  name: string;
  email: string;
  role: UserRole;
  active: boolean;
  wonRevenueCents: number;
  wonCount: number;
  lostCount: number;
  conversionRate: number;
  openPipelineCents: number;
  openDealsCount: number;
  activeCustomersCount: number;
}

export interface TeamGroupDto {
  id: string;
  name: string;
  managerId: string | null;
  managerName: string | null;
  totals: {
    wonRevenueCents: number;
    wonCount: number;
    lostCount: number;
    conversionRate: number;
    openPipelineCents: number;
    openDealsCount: number;
    activeCustomersCount: number;
  };
  members: MemberMetricsDto[];
}

export interface TeamsOverviewDto {
  period: {
    startDate: string;
    endDate: string;
    timezone: string;
  };
  teams: TeamGroupDto[];
}
