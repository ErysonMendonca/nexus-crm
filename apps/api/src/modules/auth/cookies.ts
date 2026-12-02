import type { FastifyReply } from 'fastify';
import type { AppEnv } from '../../config/env.js';

export const COOKIE_NAMES = {
  ACCESS: 'nexus_access',
  REFRESH: 'nexus_refresh',
  CSRF: 'nexus_csrf',
} as const;

export function setAuthCookies(
  reply: FastifyReply,
  env: AppEnv,
  tokens: {
    accessToken: string;
    refreshToken: string;
    csrfToken: string;
  },
): void {
  const refreshMaxAgeSeconds = env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60;

  reply.setCookie(COOKIE_NAMES.ACCESS, tokens.accessToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.COOKIE_SECURE,
    path: '/api',
    maxAge: env.ACCESS_TOKEN_TTL_SECONDS,
  });

  reply.setCookie(COOKIE_NAMES.REFRESH, tokens.refreshToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.COOKIE_SECURE,
    path: '/api/v1/auth',
    maxAge: refreshMaxAgeSeconds,
  });

  reply.setCookie(COOKIE_NAMES.CSRF, tokens.csrfToken, {
    httpOnly: false,
    sameSite: 'lax',
    secure: env.COOKIE_SECURE,
    path: '/',
    maxAge: refreshMaxAgeSeconds,
  });
}

export function clearAuthCookies(reply: FastifyReply, env: AppEnv): void {
  reply.clearCookie(COOKIE_NAMES.ACCESS, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.COOKIE_SECURE,
    path: '/api',
  });

  reply.clearCookie(COOKIE_NAMES.REFRESH, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.COOKIE_SECURE,
    path: '/api/v1/auth',
  });

  reply.clearCookie(COOKIE_NAMES.CSRF, {
    httpOnly: false,
    sameSite: 'lax',
    secure: env.COOKIE_SECURE,
    path: '/',
  });
}
