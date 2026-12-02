import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { hashPassword } from '../src/shared/password.js';
import { COOKIE_NAMES } from '../src/modules/auth/cookies.js';
import {
  buildCookieHeader,
  createTestDb,
  extractCookiesMap,
  type TestDbContext,
} from './helpers/test-db.js';

describe('Autenticacao, sessoes, CSRF, revogacao e rate limit (T01.4)', () => {
  let ctx: TestDbContext;
  let app: FastifyInstance;
  let activeUserId: string;
  let consultantUserId: string;

  beforeAll(async () => {
    ctx = await createTestDb('auth-suite');
    const pwHash = await hashPassword('SenhaSegura2026!');

    const org = await ctx.prisma.organization.create({
      data: {
        name: 'Empresa Auth Teste',
        slug: 'empresa-auth-teste',
      },
    });

    const admin = await ctx.prisma.user.create({
      data: {
        organizationId: org.id,
        name: 'Admin Teste',
        email: 'admin@auth.demo',
        passwordHash: pwHash,
        role: 'ADMIN',
        active: true,
      },
    });
    activeUserId = admin.id;

    const consultant = await ctx.prisma.user.create({
      data: {
        organizationId: org.id,
        name: 'Consultor Teste',
        email: 'consultor@auth.demo',
        passwordHash: pwHash,
        role: 'CONSULTANT',
        active: true,
      },
    });
    consultantUserId = consultant.id;

    await ctx.prisma.user.create({
      data: {
        organizationId: org.id,
        name: 'Inativo Teste',
        email: 'inativo@auth.demo',
        passwordHash: pwHash,
        role: 'CONSULTANT',
        active: false,
      },
    });

    app = await buildApp({
      env: ctx.env,
      prisma: ctx.prisma,
      rateLimitOverrides: {
        loginMax: 5,
        loginWindowMs: 60_000,
      },
    });
  });

  afterAll(async () => {
    await app.close();
    await ctx.cleanup();
  });

  it('responde 200 no healthcheck com status do banco', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/health' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.status).toBe('ok');
    expect(body.db).toBe('up');
  });

  it('rejeita acesso a /auth/me sem sessao (401)', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/auth/me' });
    expect(res.statusCode).toBe(401);
    expect(res.json().error.code).toBe('UNAUTHORIZED');
  });

  it('retorna erro generico 401 para email inexistente, senha incorreta e usuario inativo', async () => {
    const cases = [
      { email: 'naoexiste@auth.demo', password: 'SenhaSegura2026!' },
      { email: 'admin@auth.demo', password: 'SenhaErrada999' },
      { email: 'inativo@auth.demo', password: 'SenhaSegura2026!' },
    ];

    const messages = new Set<string>();
    for (const payload of cases) {
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload,
      });
      expect(res.statusCode).toBe(401);
      expect(res.json().error.code).toBe('INVALID_CREDENTIALS');
      messages.add(res.json().error.message);
    }

    // Todas as mensagens devem ser identicas para nao revelar existencia/status da conta
    expect(messages.size).toBe(1);
  });

  it('executa login valido, protege CSRF e revoga sessao no logout', async () => {
    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers: { origin: 'http://localhost:5173' },
      payload: { email: 'ADMIN@AUTH.DEMO', password: 'SenhaSegura2026!' },
    });

    expect(loginRes.statusCode).toBe(200);
    const body = loginRes.json();
    expect(body.data.user.email).toBe('admin@auth.demo');
    expect(body.data.user.passwordHash).toBeUndefined();
    expect(body.data.permissions.canManageUsers).toBe(true);

    const cookies = extractCookiesMap(loginRes.headers['set-cookie']);
    expect(cookies[COOKIE_NAMES.ACCESS]).toBeTruthy();
    expect(cookies[COOKIE_NAMES.REFRESH]).toBeTruthy();
    expect(cookies[COOKIE_NAMES.CSRF]).toBeTruthy();

    // GET /auth/me autorizado
    const meRes = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: { cookie: buildCookieHeader(cookies) },
    });
    expect(meRes.statusCode).toBe(200);
    expect(meRes.json().data.user.id).toBe(activeUserId);

    // Mutacao sem X-CSRF-Token deve falhar com 403 CSRF_INVALID
    const badCsrfRes = await app.inject({
      method: 'PATCH',
      url: '/api/v1/auth/preferences',
      headers: {
        cookie: buildCookieHeader(cookies),
        origin: 'http://localhost:5173',
      },
      payload: { themePreference: 'light' },
    });
    expect(badCsrfRes.statusCode).toBe(403);
    expect(badCsrfRes.json().error.code).toBe('CSRF_INVALID');

    // Origem nao autorizada deve falhar com 403 CSRF_INVALID
    const badOriginRes = await app.inject({
      method: 'PATCH',
      url: '/api/v1/auth/preferences',
      headers: {
        cookie: buildCookieHeader(cookies),
        origin: 'https://atacante.exemplo',
        'x-csrf-token': cookies[COOKIE_NAMES.CSRF]!,
      },
      payload: { themePreference: 'light' },
    });
    expect(badOriginRes.statusCode).toBe(403);
    expect(badOriginRes.json().error.code).toBe('CSRF_INVALID');

    // Mutacao valida com CSRF funciona e persiste preferencia
    const prefRes = await app.inject({
      method: 'PATCH',
      url: '/api/v1/auth/preferences',
      headers: {
        cookie: buildCookieHeader(cookies),
        origin: 'http://localhost:5173',
        'x-csrf-token': cookies[COOKIE_NAMES.CSRF]!,
      },
      payload: { themePreference: 'light', name: 'Admin Atualizado' },
    });
    expect(prefRes.statusCode).toBe(200);
    expect(prefRes.json().data.themePreference).toBe('light');
    expect(prefRes.json().data.name).toBe('Admin Atualizado');

    // Logout com CSRF revoga a sessao imediatamente
    const logoutRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/logout',
      headers: {
        cookie: buildCookieHeader(cookies),
        origin: 'http://localhost:5173',
        'x-csrf-token': cookies[COOKIE_NAMES.CSRF]!,
      },
    });
    expect(logoutRes.statusCode).toBe(204);

    // Reutilizar o JWT antigo apos logout deve falhar imediatamente (401)
    const afterLogoutRes = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: { cookie: buildCookieHeader(cookies) },
    });
    expect(afterLogoutRes.statusCode).toBe(401);
  });

  it('rotaciona refresh token e revoga todas as sessoes se detectar reuso de token revogado', async () => {
    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'consultor@auth.demo', password: 'SenhaSegura2026!' },
    });
    expect(loginRes.statusCode).toBe(200);
    const cookies1 = extractCookiesMap(loginRes.headers['set-cookie']);

    // Refresh valido rotaciona token
    const refreshRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/refresh',
      headers: { cookie: buildCookieHeader(cookies1) },
    });
    expect(refreshRes.statusCode).toBe(200);
    const cookies2 = extractCookiesMap(refreshRes.headers['set-cookie']);
    expect(cookies2[COOKIE_NAMES.REFRESH]).not.toBe(cookies1[COOKIE_NAMES.REFRESH]);

    // Sessao nova funciona
    const meOk = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: { cookie: buildCookieHeader(cookies2) },
    });
    expect(meOk.statusCode).toBe(200);

    // Reuso do refresh token antigo dispara revogacao total
    const replayRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/refresh',
      headers: { cookie: buildCookieHeader(cookies1) },
    });
    expect(replayRes.statusCode).toBe(401);

    // Ate a sessao 2 agora deve estar revogada por seguranca
    const meRevoked = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: { cookie: buildCookieHeader(cookies2) },
    });
    expect(meRevoked.statusCode).toBe(401);
  });

  it('altera senha, invalida outras sessoes e bloqueia usuario imediatamente se desativado', async () => {
    // Dois logins simultaneos (dispositivo A e dispositivo B)
    const loginA = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'consultor@auth.demo', password: 'SenhaSegura2026!' },
    });
    const loginB = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'consultor@auth.demo', password: 'SenhaSegura2026!' },
    });
    const cookiesA = extractCookiesMap(loginA.headers['set-cookie']);
    const cookiesB = extractCookiesMap(loginB.headers['set-cookie']);

    // Senha atual errada retorna 422
    const wrongPw = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/change-password',
      headers: {
        cookie: buildCookieHeader(cookiesA),
        'x-csrf-token': cookiesA[COOKIE_NAMES.CSRF]!,
      },
      payload: { currentPassword: 'Errada123', newPassword: 'NovaSenha2026!' },
    });
    expect(wrongPw.statusCode).toBe(422);

    // Alteracao valida mantem A (com cookie atualizado) e derruba B
    const changeOk = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/change-password',
      headers: {
        cookie: buildCookieHeader(cookiesA),
        'x-csrf-token': cookiesA[COOKIE_NAMES.CSRF]!,
      },
      payload: { currentPassword: 'SenhaSegura2026!', newPassword: 'NovaSenha2026!' },
    });
    expect(changeOk.statusCode).toBe(200);
    const updatedCookiesA = extractCookiesMap(changeOk.headers['set-cookie']);

    const meA = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: { cookie: buildCookieHeader(updatedCookiesA) },
    });
    expect(meA.statusCode).toBe(200);

    const meB = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: { cookie: buildCookieHeader(cookiesB) },
    });
    expect(meB.statusCode).toBe(401);

    // Desativar conta derruba ate a sessao ativa imediatamente
    await ctx.prisma.user.update({
      where: { id: consultantUserId },
      data: { active: false },
    });

    const meAfterDeactivate = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: { cookie: buildCookieHeader(updatedCookiesA) },
    });
    expect(meAfterDeactivate.statusCode).toBe(401);

    // Verifica que nenhum audit log contem senhas ou tokens
    const logs = await ctx.prisma.auditLog.findMany();
    for (const log of logs) {
      expect(log.metadataJson).not.toContain('SenhaSegura2026');
      expect(log.metadataJson).not.toContain('NovaSenha2026');
      expect(log.metadataJson).not.toContain('passwordHash');
    }
  });

  it('aplica rate limiting no endpoint de login (429 apos exceder limite)', async () => {
    const email = 'ratelimit@auth.demo';
    for (let i = 0; i < 5; i++) {
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: { email, password: 'WrongPassword123' },
      });
      expect(res.statusCode).toBe(401);
    }

    const blocked = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email, password: 'WrongPassword123' },
    });
    expect(blocked.statusCode).toBe(429);
    expect(blocked.json().error.code).toBe('RATE_LIMITED');
  });
});
