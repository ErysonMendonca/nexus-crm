import { z } from 'zod';
import {
  DEAL_PRIORITIES,
  TASK_STATUSES,
  TASK_TYPES,
  type TaskPriority,
  type TaskStatus,
  type TaskType,
} from '../enums.js';

const optionalId = z
  .string()
  .trim()
  .transform((v) => (v === '' ? null : v))
  .nullable()
  .optional();

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Maximo de ${max} caracteres.`)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();

const isoDateTimeSchema = z
  .string()
  .trim()
  .refine((v) => !Number.isNaN(Date.parse(v)), { message: 'Informe uma data/hora valida.' });

export const createTaskSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, 'O titulo da tarefa deve ter no minimo 2 caracteres.')
    .max(160, 'Maximo de 160 caracteres.'),
  description: optionalText(2000),
  type: z.enum(TASK_TYPES).default('TASK'),
  dueAt: isoDateTimeSchema,
  priority: z.enum(DEAL_PRIORITIES).default('MEDIUM'),
  assigneeId: z.string().min(1).optional(),
  customerId: optionalId,
  dealId: optionalId,
});

export type CreateTaskInput = z.infer<typeof createTaskSchema>;

export const updateTaskSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, 'O titulo da tarefa deve ter no minimo 2 caracteres.')
      .max(160)
      .optional(),
    description: optionalText(2000),
    type: z.enum(TASK_TYPES).optional(),
    dueAt: isoDateTimeSchema.optional(),
    priority: z.enum(DEAL_PRIORITIES).optional(),
    status: z.enum(TASK_STATUSES).optional(),
    assigneeId: z.string().min(1).optional(),
    customerId: optionalId,
    dealId: optionalId,
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Informe ao menos um campo para atualizar.',
  });

export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;

export const listTasksQuerySchema = z.object({
  status: z.enum([...TASK_STATUSES, 'OPEN', 'ALL'] as const).default('ALL'),
  priority: z.enum(DEAL_PRIORITIES).optional(),
  type: z.enum(TASK_TYPES).optional(),
  assigneeId: z.string().min(1).optional(),
  customerId: z.string().min(1).optional(),
  dealId: z.string().min(1).optional(),
  overdueOnly: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  from: isoDateTimeSchema.optional(),
  to: isoDateTimeSchema.optional(),
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(50),
});

export type ListTasksQuery = z.infer<typeof listTasksQuerySchema>;

export interface TaskDto {
  id: string;
  organizationId: string;
  assigneeId: string;
  assigneeName: string;
  createdById: string;
  createdByName: string;
  customerId: string | null;
  customerName: string | null;
  dealId: string | null;
  dealTitle: string | null;
  title: string;
  description: string | null;
  type: TaskType;
  dueAt: string;
  priority: TaskPriority;
  status: TaskStatus;
  isOverdue: boolean;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TasksSummaryDto {
  pendingCount: number;
  overdueCount: number;
  completedCount: number;
}
