import { describe, expect, it } from 'vitest';
import { changePasswordSchema, loginSchema, updatePreferencesSchema } from './auth.js';
import { getPermissionsForRole } from '../permissions.js';

describe('auth schemas & permissions', () => {
  it('normaliza email no login e valida campos obrigatorios', () => {
    const parsed = loginSchema.parse({
      email: '  Admin@Horizonte.Demo ',
      password: 'Password123',
    });
    expect(parsed.email).toBe('admin@horizonte.demo');
    expect(loginSchema.safeParse({ email: 'invalido', password: '123' }).success).toBe(false);
  });

  it('exige senha forte e diferente da atual na alteracao de senha', () => {
    expect(
      changePasswordSchema.safeParse({
        currentPassword: 'Password1',
        newPassword: 'Password1',
      }).success,
    ).toBe(false);

    expect(
      changePasswordSchema.safeParse({
        currentPassword: 'Password1',
        newPassword: 'short1',
      }).success,
    ).toBe(false);

    expect(
      changePasswordSchema.safeParse({
        currentPassword: 'Password1',
        newPassword: 'apenasletras',
      }).success,
    ).toBe(false);

    expect(
      changePasswordSchema.safeParse({
        currentPassword: 'Password1',
        newPassword: 'NovaSenha2026',
      }).success,
    ).toBe(true);
  });

  it('exige ao menos um campo em updatePreferencesSchema', () => {
    expect(updatePreferencesSchema.safeParse({}).success).toBe(false);
    expect(updatePreferencesSchema.safeParse({ themePreference: 'light' }).success).toBe(true);
  });

  it('calcula permissoes coerentes por perfil (D3 aprovado)', () => {
    expect(getPermissionsForRole('ADMIN').canManageUsers).toBe(true);
    expect(getPermissionsForRole('MANAGER').canManageUsers).toBe(false);
    expect(getPermissionsForRole('MANAGER').canManageTeamGoals).toBe(true);
    expect(getPermissionsForRole('MANAGER').canTransferRecords).toBe(true);
    expect(getPermissionsForRole('CONSULTANT').canTransferRecords).toBe(false);
    expect(getPermissionsForRole('CONSULTANT').canManageTeamGoals).toBe(false);
  });
});
