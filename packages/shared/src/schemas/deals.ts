import { z } from 'zod';
import {
  DEAL_PRIORITIES,
  type DealHistoryEventType,
  type DealPriority,
  type StageType,
} from '../enums.js';
import { nonNegativeCentsSchema } from '../money.js';

const optionalIsoDateSchema = z
  .string()
  .trim()
  .transform((v) => (v === '' ? null : v))
  .nullable()
  .optional()
  .refine(
    (v) => v === null || v === undefined || !Number.isNaN(Date.parse(v)),
    { message: 'Informe uma data valida.' },
  );

const optionalNoteSchema = z
  .string()
  .trim()
  .max(500, 'Maximo de 500 caracteres.')
  .transform((v) => (v === '' ? null : v))
  .nullable()
  .optional();

export const createDealSchema = z.object({
  customerId: z.string().min(1, 'Selecione o cliente.'),
  stageId: z.string().min(1, 'Selecione a etapa do funil.'),
  ownerId: z.string().min(1).optional(),
  title: z
    .string()
    .trim()
    .min(2, 'O titulo da oportunidade deve ter no minimo 2 caracteres.')
    .max(160, 'O titulo deve ter no maximo 160 caracteres.'),
  amountCents: nonNegativeCentsSchema,
  priority: z.enum(DEAL_PRIORITIES).default('MEDIUM'),
  expectedCloseAt: optionalIsoDateSchema,
  lossReason: optionalNoteSchema,
});

export type CreateDealInput = z.infer<typeof createDealSchema>;

export const updateDealSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, 'O titulo da oportunidade deve ter no minimo 2 caracteres.')
      .max(160, 'O titulo deve ter no maximo 160 caracteres.')
      .optional(),
    amountCents: nonNegativeCentsSchema.optional(),
    priority: z.enum(DEAL_PRIORITIES).optional(),
    expectedCloseAt: optionalIsoDateSchema,
    lossReason: optionalNoteSchema,
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Informe ao menos um campo para atualizar.',
  });

export type UpdateDealInput = z.infer<typeof updateDealSchema>;

export const moveDealSchema = z.object({
  toStageId: z.string().min(1, 'Selecione a etapa de destino.'),
  lossReason: optionalNoteSchema,
  note: optionalNoteSchema,
});

export type MoveDealInput = z.infer<typeof moveDealSchema>;

export const transferDealSchema = z.object({
  newOwnerId: z.string().min(1, 'Selecione o novo responsavel.'),
  note: optionalNoteSchema,
});

export type TransferDealInput = z.infer<typeof transferDealSchema>;

export const listDealsQuerySchema = z.object({
  stageId: z.string().min(1).optional(),
  ownerId: z.string().min(1).optional(),
  customerId: z.string().min(1).optional(),
  priority: z.enum(DEAL_PRIORITIES).optional(),
  search: z.string().trim().max(120).optional(),
  archived: z.enum(['active', 'archived', 'all']).default('active'),
  view: z.enum(['list', 'kanban']).default('list'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type ListDealsQuery = z.infer<typeof listDealsQuerySchema>;

export interface PipelineStageDto {
  id: string;
  organizationId: string;
  name: string;
  position: number;
  color: string;
  type: StageType;
  isDefault: boolean;
}

export interface DealDto {
  id: string;
  organizationId: string;
  customerId: string;
  customerName: string;
  customerCompanyName: string | null;
  ownerId: string;
  ownerName: string;
  stageId: string;
  stageName: string;
  stageColor: string;
  stageType: StageType;
  title: string;
  amountCents: number;
  priority: DealPriority;
  expectedCloseAt: string | null;
  closedAt: string | null;
  lossReason: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DealHistoryItemDto {
  id: string;
  dealId: string;
  eventType: DealHistoryEventType;
  actorId: string;
  actorName: string;
  fromStageId: string | null;
  fromStageName: string | null;
  toStageId: string | null;
  toStageName: string | null;
  fromOwnerId: string | null;
  fromOwnerName: string | null;
  toOwnerId: string | null;
  toOwnerName: string | null;
  note: string | null;
  createdAt: string;
}

export interface KanbanColumnDto {
  stage: PipelineStageDto;
  count: number;
  totalAmountCents: number;
  deals: DealDto[];
}

export interface KanbanBoardDto {
  columns: KanbanColumnDto[];
  totalDeals: number;
  totalOpenAmountCents: number;
}
