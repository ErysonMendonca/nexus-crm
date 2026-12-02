import type { FastifyReply, FastifyRequest } from 'fastify';
import type { UserRole } from '@nexus/shared';
import { Errors } from '../shared/http-error.js';

export function requireRoles(...allowedRoles: UserRole[]) {
  return async function authorizeRole(request: FastifyRequest, _reply: FastifyReply): Promise<void> {
    if (!request.actor) {
      throw Errors.unauthorized();
    }
    if (!allowedRoles.includes(request.actor.role)) {
      throw Errors.forbidden('Seu perfil nao possui permissao para executar esta operacao.');
    }
  };
}
