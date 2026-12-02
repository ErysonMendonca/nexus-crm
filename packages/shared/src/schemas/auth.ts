import { z } from 'zod';
import { THEME_PREFERENCES, type ThemePreference, type UserRole } from '../enums.js';
import type { AuthPermissionsDto } from '../permissions.js';

export const passwordSchema = z
  .string()
  .min(8, 'A senha deve ter no minimo 8 caracteres.')
  .max(128, 'A senha deve ter no maximo 128 caracteres.')
  .refine((val) => /[A-Za-z]/.test(val) && /\d/.test(val), {
    message: 'A senha deve conter pelo menos uma letra e um numero.',
  });

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Informe um e-mail valido.'),
  password: z.string().min(1, 'Informe sua senha.').max(128, 'Senha invalida.'),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Informe a senha atual.').max(128),
    newPassword: passwordSchema,
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: 'A nova senha deve ser diferente da senha atual.',
    path: ['newPassword'],
  });

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export const updatePreferencesSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'O nome deve ter no minimo 2 caracteres.')
      .max(120, 'O nome deve ter no maximo 120 caracteres.')
      .optional(),
    themePreference: z.enum(THEME_PREFERENCES).optional(),
  })
  .refine((data) => data.name !== undefined || data.themePreference !== undefined, {
    message: 'Informe ao menos um campo para atualizar.',
  });

export type UpdatePreferencesInput = z.infer<typeof updatePreferencesSchema>;

export interface AuthUserDto {
  id: string;
  organizationId: string;
  managerId: string | null;
  name: string;
  email: string;
  role: UserRole;
  active: boolean;
  themePreference: ThemePreference;
  lastLoginAt: string | null;
}

export interface OrganizationDto {
  id: string;
  name: string;
  slug: string;
  timezone: string;
  currency: string;
}

export interface AuthMeDto {
  user: AuthUserDto;
  organization: OrganizationDto;
  permissions: AuthPermissionsDto;
}
