import type { FastifyReply, FastifyRequest } from 'fastify';
import type { AppEnv } from '../config/env.js';
import { Errors } from '../shared/http-error.js';
import { timingSafeEqualStrings } from '../shared/tokens.js';
import { COOKIE_NAMES } from '../modules/auth/cookies.js';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function extractOrigin(headerValue: string | undefined): string | null {
  if (!headerValue) return null;
  try {
    return new URL(headerValue).origin;
  } catch {
    return null;
  }
}

export function createOriginCheckHook(env: AppEnv) {
  return async function checkOrigin(request: FastifyRequest, _reply: FastifyReply): Promise<void> {
    if (!MUTATING_METHODS.has(request.method)) {
      return;
    }

    const originHeader = request.headers.origin;
    const refererOrigin = extractOrigin(request.headers.referer);
    const candidateOrigin = originHeader ?? refererOrigin;

    if (candidateOrigin) {
      let allowed = env.CORS_ORIGIN.includes(candidateOrigin);
      if (!allowed && env.TRUST_PROXY) {
        const rawHost = request.headers['x-forwarded-host'] ?? request.headers.host;
        const requestHost = Array.isArray(rawHost) ? rawHost[0] : rawHost;
        try {
          if (requestHost && new URL(candidateOrigin).host === requestHost) {
            allowed = true;
          }
        } catch {
          allowed = false;
        }
      }
      if (!allowed) {
        throw Errors.forbidden('Origem da requisicao nao autorizada.', 'CSRF_INVALID');
      }
    }
  };
}

export function createCsrfDoubleSubmitHook(env: AppEnv) {
  const originCheck = createOriginCheckHook(env);

  return async function verifyCsrf(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    if (!MUTATING_METHODS.has(request.method)) {
      return;
    }

    await originCheck(request, reply);

    const csrfCookie = request.cookies[COOKIE_NAMES.CSRF];
    const csrfHeaderRaw = request.headers['x-csrf-token'];
    const csrfHeader = Array.isArray(csrfHeaderRaw) ? csrfHeaderRaw[0] : csrfHeaderRaw;

    if (!csrfCookie || !csrfHeader || !timingSafeEqualStrings(csrfCookie, csrfHeader)) {
      throw Errors.forbidden('Token CSRF ausente ou invalido.', 'CSRF_INVALID');
    }
  };
}
