import { z } from 'zod';
import { INTERACTION_TYPES, type InteractionType } from '../enums.js';

const optionalOccurredAtSchema = z
  .string()
  .trim()
  .transform((v) => (v === '' ? undefined : v))
  .optional()
  .refine((v) => v === undefined || !Number.isNaN(Date.parse(v)), {
    message: 'Informe uma data/hora valida.',
  });

export const createInteractionSchema = z.object({
  dealId: z
    .string()
    .trim()
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional(),
  type: z.enum(INTERACTION_TYPES),
  content: z
    .string()
    .trim()
    .min(2, 'Descreva a interacao (minimo de 2 caracteres).')
    .max(3000, 'Maximo de 3000 caracteres.'),
  occurredAt: optionalOccurredAtSchema,
});

export type CreateInteractionInput = z.infer<typeof createInteractionSchema>;

export const listInteractionsQuerySchema = z.object({
  dealId: z.string().min(1).optional(),
  type: z.enum(INTERACTION_TYPES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(30),
});

export type ListInteractionsQuery = z.infer<typeof listInteractionsQuerySchema>;

export interface InteractionDto {
  id: string;
  organizationId: string;
  customerId: string;
  dealId: string | null;
  dealTitle: string | null;
  authorId: string;
  authorName: string;
  type: InteractionType;
  content: string;
  occurredAt: string;
  createdAt: string;
}
