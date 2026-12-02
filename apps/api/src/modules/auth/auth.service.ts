import type { FastifyInstance } from 'fastify';
import {
  getPermissionsForRole,
  type AuthMeDto,
  type AuthUserDto,
  type ChangePasswordInput,
  type LoginInput,
  type OrganizationDto,
  type UpdatePreferencesInput,
} from '@nexus/shared';
import { Errors } from '../../shared/http-error.js';
import { hashPassword, verifyDummyPassword, verifyPassword } from '../../shared/password.js';
import { generateOpaqueToken, sha256Hex } from '../../shared/tokens.js';
import { recordAuditLog } from '../audit/audit.service.js';
import type { AccessTokenPayload } from '../../middleware/authenticate.js';

function mapUserToDto(user: {
  id: string;
  organizationId: string;
  managerId: string | null;
  name: string;
  email: string;
  role: string;
  active: boolean;
  themePreference: string;
  lastLoginAt: Date | null;
}): AuthUserDto {
  return {
    id: user.id,
    organizationId: user.organizationId,
    managerId: user.managerId,
    name: user.name,
    email: user.email,
    role: user.role as AuthUserDto['role'],
    active: user.active,
    themePreference: user.themePreference as AuthUserDto['themePreference'],
    lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
  };
}

function mapOrganizationToDto(org: {
  id: string;
  name: string;
  slug: string;
  timezone: string;
  currency: string;
}): OrganizationDto {
  return {
    id: org.id,
    name: org.name,
    slug: org.slug,
    timezone: org.timezone,
    currency: org.currency,
  };
}

function signAccessToken(app: FastifyInstance, payload: AccessTokenPayload): string {
  return app.jwt.sign(payload, { expiresIn: app.env.ACCESS_TOKEN_TTL_SECONDS });
}

export async function loginWithEmailPassword(
  app: FastifyInstance,
  input: LoginInput,
  meta: { ipAddress: string | null; userAgent: string | null },
): Promise<{
  me: AuthMeDto;
  tokens: { accessToken: string; refreshToken: string; csrfToken: string };
}> {
  const user = await app.prisma.user.findUnique({
    where: { email: input.email },
    include: { organization: true },
  });

  if (!user) {
    await verifyDummyPassword(input.password);
    throw Errors.unauthorized('E-mail ou senha invalidos.', 'INVALID_CREDENTIALS');
  }

  const passwordValid = await verifyPassword(user.passwordHash, input.password);
  if (!passwordValid || !user.active) {
    throw Errors.unauthorized('E-mail ou senha invalidos.', 'INVALID_CREDENTIALS');
  }

  const refreshToken = generateOpaqueToken(32);
  const refreshTokenHash = sha256Hex(refreshToken);
  const csrfToken = generateOpaqueToken(24);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + app.env.REFRESH_TOKEN_TTL_DAYS * 86400 * 1000);

  const { session, updatedUser } = await app.prisma.$transaction(async (tx) => {
    const createdSession = await tx.session.create({
      data: {
        organizationId: user.organizationId,
        userId: user.id,
        refreshTokenHash,
        userAgent: meta.userAgent?.slice(0, 255) ?? null,
        ipAddress: meta.ipAddress,
        expiresAt,
      },
    });

    const savedUser = await tx.user.update({
      where: { id: user.id },
      data: { lastLoginAt: now },
    });

    await recordAuditLog(tx, {
      organizationId: user.organizationId,
      actorId: user.id,
      entityType: 'AUTH',
      entityId: createdSession.id,
      action: 'AUTH_LOGIN',
      metadata: { role: user.role },
      ipAddress: meta.ipAddress,
    });

    return { session: createdSession, updatedUser: savedUser };
  });

  const accessToken = signAccessToken(app, {
    sub: user.id,
    sid: session.id,
    tv: updatedUser.tokenVersion,
  });

  const userDto = mapUserToDto(updatedUser);

  return {
    me: {
      user: userDto,
      organization: mapOrganizationToDto(user.organization),
      permissions: getPermissionsForRole(userDto.role),
    },
    tokens: {
      accessToken,
      refreshToken,
      csrfToken,
    },
  };
}

export async function rotateRefreshSession(
  app: FastifyInstance,
  rawRefreshToken: string,
  meta: { ipAddress: string | null; userAgent: string | null },
): Promise<{
  tokens: { accessToken: string; refreshToken: string; csrfToken: string };
}> {
  const tokenHash = sha256Hex(rawRefreshToken);

  const existingSession = await app.prisma.session.findUnique({
    where: { refreshTokenHash: tokenHash },
    include: { user: true },
  });

  if (!existingSession) {
    throw Errors.unauthorized('Sessao expirada ou invalida.', 'SESSION_EXPIRED');
  }

  const now = new Date();

  // Deteccao de reutilizacao de refresh token ja revogado: revoga todas as sessoes do usuario
  if (existingSession.revokedAt !== null) {
    await app.prisma.$transaction(async (tx) => {
      await tx.session.updateMany({
        where: { userId: existingSession.userId, revokedAt: null },
        data: { revokedAt: now },
      });

      await recordAuditLog(tx, {
        organizationId: existingSession.organizationId,
        actorId: existingSession.userId,
        entityType: 'AUTH',
        entityId: existingSession.id,
        action: 'AUTH_REFRESH_REUSE_DETECTED',
        metadata: { actionTaken: 'ALL_SESSIONS_REVOKED' },
        ipAddress: meta.ipAddress,
      });
    });

    throw Errors.unauthorized('Sessao invalidada por seguranca. Faca login novamente.', 'SESSION_EXPIRED');
  }

  if (existingSession.expiresAt <= now || !existingSession.user.active) {
    await app.prisma.session.update({
      where: { id: existingSession.id },
      data: { revokedAt: now },
    });
    throw Errors.unauthorized('Sessao expirada ou conta inativa.', 'SESSION_EXPIRED');
  }

  const newRefreshToken = generateOpaqueToken(32);
  const newRefreshHash = sha256Hex(newRefreshToken);
  const newCsrfToken = generateOpaqueToken(24);
  const newExpiresAt = new Date(now.getTime() + app.env.REFRESH_TOKEN_TTL_DAYS * 86400 * 1000);

  const newSession = await app.prisma.$transaction(async (tx) => {
    await tx.session.update({
      where: { id: existingSession.id },
      data: { revokedAt: now },
    });

    return tx.session.create({
      data: {
        organizationId: existingSession.organizationId,
        userId: existingSession.userId,
        refreshTokenHash: newRefreshHash,
        userAgent: meta.userAgent?.slice(0, 255) ?? existingSession.userAgent,
        ipAddress: meta.ipAddress ?? existingSession.ipAddress,
        expiresAt: newExpiresAt,
      },
    });
  });

  const accessToken = signAccessToken(app, {
    sub: existingSession.userId,
    sid: newSession.id,
    tv: existingSession.user.tokenVersion,
  });

  return {
    tokens: {
      accessToken,
      refreshToken: newRefreshToken,
      csrfToken: newCsrfToken,
    },
  };
}

export async function logoutSession(
  app: FastifyInstance,
  params: {
    sessionId: string;
    userId: string;
    organizationId: string;
    ipAddress: string | null;
  },
): Promise<void> {
  const now = new Date();
  await app.prisma.$transaction(async (tx) => {
    await tx.session.updateMany({
      where: {
        id: params.sessionId,
        userId: params.userId,
        revokedAt: null,
      },
      data: { revokedAt: now },
    });

    await recordAuditLog(tx, {
      organizationId: params.organizationId,
      actorId: params.userId,
      entityType: 'AUTH',
      entityId: params.sessionId,
      action: 'AUTH_LOGOUT',
      metadata: {},
      ipAddress: params.ipAddress,
    });
  });
}

export async function changeUserPassword(
  app: FastifyInstance,
  params: {
    userId: string;
    organizationId: string;
    currentSessionId: string;
    input: ChangePasswordInput;
    ipAddress: string | null;
  },
): Promise<{
  tokens: { accessToken: string; refreshToken: string; csrfToken: string };
}> {
  const user = await app.prisma.user.findFirst({
    where: {
      id: params.userId,
      organizationId: params.organizationId,
      active: true,
    },
  });

  if (!user) {
    throw Errors.unauthorized();
  }

  const currentValid = await verifyPassword(user.passwordHash, params.input.currentPassword);
  if (!currentValid) {
    throw Errors.unprocessable('A senha atual informada esta incorreta.', [
      { field: 'currentPassword', message: 'Senha atual incorreta.' },
    ]);
  }

  const newPasswordHash = await hashPassword(params.input.newPassword);
  const newRefreshToken = generateOpaqueToken(32);
  const newRefreshHash = sha256Hex(newRefreshToken);
  const newCsrfToken = generateOpaqueToken(24);
  const now = new Date();
  const newExpiresAt = new Date(now.getTime() + app.env.REFRESH_TOKEN_TTL_DAYS * 86400 * 1000);

  const updatedUser = await app.prisma.$transaction(async (tx) => {
    const saved = await tx.user.update({
      where: { id: user.id },
      data: {
        passwordHash: newPasswordHash,
        tokenVersion: { increment: 1 },
      },
    });

    // Revoga todas as demais sessoes do usuario e rotaciona o refresh token da sessao atual
    await tx.session.updateMany({
      where: {
        userId: user.id,
        id: { not: params.currentSessionId },
        revokedAt: null,
      },
      data: { revokedAt: now },
    });

    await tx.session.update({
      where: { id: params.currentSessionId },
      data: {
        refreshTokenHash: newRefreshHash,
        expiresAt: newExpiresAt,
      },
    });

    await recordAuditLog(tx, {
      organizationId: params.organizationId,
      actorId: params.userId,
      entityType: 'AUTH',
      entityId: params.userId,
      action: 'AUTH_PASSWORD_CHANGED',
      metadata: { revokedOtherSessions: true },
      ipAddress: params.ipAddress,
    });

    return saved;
  });

  const accessToken = signAccessToken(app, {
    sub: updatedUser.id,
    sid: params.currentSessionId,
    tv: updatedUser.tokenVersion,
  });

  return {
    tokens: {
      accessToken,
      refreshToken: newRefreshToken,
      csrfToken: newCsrfToken,
    },
  };
}

export async function updateUserPreferences(
  app: FastifyInstance,
  params: {
    userId: string;
    organizationId: string;
    input: UpdatePreferencesInput;
    ipAddress: string | null;
  },
): Promise<AuthUserDto> {
  const updated = await app.prisma.$transaction(async (tx) => {
    const saved = await tx.user.update({
      where: {
        organizationId_id: {
          organizationId: params.organizationId,
          id: params.userId,
        },
      },
      data: {
        ...(params.input.name !== undefined ? { name: params.input.name } : {}),
        ...(params.input.themePreference !== undefined
          ? { themePreference: params.input.themePreference }
          : {}),
      },
    });

    await recordAuditLog(tx, {
      organizationId: params.organizationId,
      actorId: params.userId,
      entityType: 'USER',
      entityId: params.userId,
      action: 'USER_PREFERENCES_UPDATED',
      metadata: {
        updatedFields: Object.keys(params.input),
        ...(params.input.themePreference ? { themePreference: params.input.themePreference } : {}),
      },
      ipAddress: params.ipAddress,
    });

    return saved;
  });

  return mapUserToDto(updated);
}
