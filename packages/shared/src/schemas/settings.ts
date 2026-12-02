import { z } from 'zod';
import { STAGE_TYPES, type StageType } from '../enums.js';

function isValidTimeZone(tz: string): boolean {
  try {
    Intl.DateTimeFormat('pt-BR', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export const updateOrganizationSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'O nome da organizacao deve ter no minimo 2 caracteres.')
      .max(140, 'Maximo de 140 caracteres.')
      .optional(),
    timezone: z
      .string()
      .trim()
      .refine(isValidTimeZone, { message: 'Fuso horario IANA invalido (ex.: America/Recife).' })
      .optional(),
  })
  .refine((d) => d.name !== undefined || d.timezone !== undefined, {
    message: 'Informe ao menos um campo para atualizar.',
  });

export type UpdateOrganizationInput = z.infer<typeof updateOrganizationSchema>;

const hexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9A-Fa-f]{6}$/, 'Informe uma cor hexadecimal valida (ex.: #8B5CF6).');

export const createPipelineStageSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'O nome da etapa deve ter no minimo 2 caracteres.')
    .max(60, 'Maximo de 60 caracteres.'),
  color: hexColorSchema.default('#8B5CF6'),
  type: z.enum(STAGE_TYPES).default('OPEN'),
  isDefault: z.boolean().default(false),
});

export type CreatePipelineStageInput = z.infer<typeof createPipelineStageSchema>;

export const updatePipelineStageSchema = z
  .object({
    name: z.string().trim().min(2, 'Minimo de 2 caracteres.').max(60).optional(),
    color: hexColorSchema.optional(),
    type: z.enum(STAGE_TYPES).optional(),
    isDefault: z.boolean().optional(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    message: 'Informe ao menos um campo para atualizar.',
  });

export type UpdatePipelineStageInput = z.infer<typeof updatePipelineStageSchema>;

export const reorderPipelineStagesSchema = z.object({
  stageIds: z
    .array(z.string().min(1))
    .min(1, 'Informe a lista ordenada de etapas.'),
});

export type ReorderPipelineStagesInput = z.infer<typeof reorderPipelineStagesSchema>;

export const deletePipelineStageQuerySchema = z.object({
  transferToStageId: z.string().min(1).optional(),
});

export interface PipelineStageWithCountDto {
  id: string;
  organizationId: string;
  name: string;
  position: number;
  color: string;
  type: StageType;
  isDefault: boolean;
  dealsCount: number;
}
