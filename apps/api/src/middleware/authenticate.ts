import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { AuthUserDto, OrganizationDto } from '@nexus/shared';
import type { ActorContext } from '../shared/scope.js';
import { resolveActorContext } from '../shared/scope.js';
import { Errors } from '../shared/http-error.js';
import { COOKIE_NAMES } from '../modules/auth/cookies.js';

export interface AccessTokenPayload {
  sub: string;
  sid: string;
  tv: number;
}

declare module 'fastify' {
  interface FastifyRequest {
    actor?: ActorContext;
    sessionId?: string;
    authUser?: AuthUserDto;
    authOrganization?: OrganizationDto;
  }
}

export function createAuthenticateHook(app: FastifyInstance) {
  return async function authenticate(request: FastifyRequest, _reply: FastifyReply): Promise<void> {
    const token = request.cookies[COOKIE_NAMES.ACCESS];
    if (!token) {
      throw Errors.unauthorized('Autenticacao obrigatoria.');
    }

    let payload: AccessTokenPayload;
    try {
      payload = app.jwt.verify<AccessTokenPayload>(token);
    } catch {
      throw Errors.unauthorized('Sessao invalida ou expirada.', 'SESSION_EXPIRED');
    }

    if (!payload.sub || !payload.sid || typeof payload.tv !== 'number') {
      throw Errors.unauthorized('Token de sessao malformado.');
    }

    const session = await app.prisma.session.findUnique({
      where: { id: payload.sid },
      include: {
        user: {
          include: {
            organization: true,
          },
        },
      },
    });

    if (
      !session ||
      session.revokedAt !== null ||
      session.expiresAt <= new Date() ||
      session.userId !== payload.sub ||
      !session.user.active ||
      session.user.tokenVersion !== payload.tv
    ) {
      throw Errors.unauthorized('Sessao encerrada ou conta inativa.', 'SESSION_EXPIRED');
    }

    const actor = await resolveActorContext(app.prisma, session.user);

    request.actor = actor;
    request.sessionId = session.id;
    request.authUser = {
      id: session.user.id,
      organizationId: session.user.organizationId,
      managerId: session.user.managerId,
      name: session.user.name,
      email: session.user.email,
      role: session.user.role as AuthUserDto['role'],
      active: session.user.active,
      themePreference: session.user.themePreference as AuthUserDto['themePreference'],
      lastLoginAt: session.user.lastLoginAt ? session.user.lastLoginAt.toISOString() : null,
    };
    request.authOrganization = {
      id: session.user.organization.id,
      name: session.user.organization.name,
      slug: session.user.organization.slug,
      timezone: session.user.organization.timezone,
      currency: session.user.organization.currency,
    };
  };
}
