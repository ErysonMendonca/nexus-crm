import { z } from 'zod';
import {
  CUSTOMER_CLASSIFICATIONS,
  type CustomerClassification,
} from '../enums.js';

const optionalTrimmedString = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Maximo de ${max} caracteres.`)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();

const optionalEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .transform((v) => (v === '' ? null : v))
  .nullable()
  .optional()
  .refine((v) => v === null || v === undefined || z.string().email().safeParse(v).success, {
    message: 'Informe um e-mail valido.',
  });

export const createCustomerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'O nome do cliente deve ter no minimo 2 caracteres.')
    .max(140, 'O nome deve ter no maximo 140 caracteres.'),
  companyName: optionalTrimmedString(140),
  email: optionalEmailSchema,
  phone: optionalTrimmedString(40),
  classification: z.enum(CUSTOMER_CLASSIFICATIONS).default('LEAD'),
  notes: optionalTrimmedString(2000),
  ownerId: z.string().min(1).optional(),
});

export type CreateCustomerInput = z.infer<typeof createCustomerSchema>;

export const updateCustomerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'O nome do cliente deve ter no minimo 2 caracteres.')
      .max(140, 'O nome deve ter no maximo 140 caracteres.')
      .optional(),
    companyName: optionalTrimmedString(140),
    email: optionalEmailSchema,
    phone: optionalTrimmedString(40),
    classification: z.enum(CUSTOMER_CLASSIFICATIONS).optional(),
    notes: optionalTrimmedString(2000),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Informe ao menos um campo para atualizar.',
  });

export type UpdateCustomerInput = z.infer<typeof updateCustomerSchema>;

export const transferCustomerSchema = z.object({
  newOwnerId: z.string().min(1, 'Selecione o novo responsavel.'),
  transferOpenDeals: z.boolean().default(true),
  note: optionalTrimmedString(500),
});

export type TransferCustomerInput = z.infer<typeof transferCustomerSchema>;

export const listCustomersQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  classification: z.enum(CUSTOMER_CLASSIFICATIONS).optional(),
  ownerId: z.string().min(1).optional(),
  archived: z.enum(['active', 'archived', 'all']).default('active'),
  sortBy: z.enum(['createdAt', 'updatedAt', 'name']).default('createdAt'),
  sortDir: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type ListCustomersQuery = z.infer<typeof listCustomersQuerySchema>;

export interface AssignableUserDto {
  id: string;
  name: string;
  email: string;
  role: 'ADMIN' | 'MANAGER' | 'CONSULTANT';
}

export interface CustomerOwnerSummaryDto {
  id: string;
  name: string;
  email: string;
}

export interface CustomerDto {
  id: string;
  organizationId: string;
  ownerId: string;
  owner: CustomerOwnerSummaryDto;
  name: string;
  companyName: string | null;
  email: string | null;
  phone: string | null;
  classification: CustomerClassification;
  notes: string | null;
  archivedAt: string | null;
  dealsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerMutationResponseDto {
  data: CustomerDto;
  warnings?: string[];
}
