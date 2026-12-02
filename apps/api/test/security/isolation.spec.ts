import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';
import { hashPassword } from '../../src/shared/password.js';
import { COOKIE_NAMES } from '../../src/modules/auth/cookies.js';
import {
  buildCookieHeader,
  createTestDb,
  extractCookiesMap,
  type TestDbContext,
} from '../helpers/test-db.js';

interface ActorSession {
  userId: string;
  cookieHeader: string;
  csrfToken: string;
}

describe('Auditoria Transversal de Seguranca, RBAC e Isolamento Multi-Tenant (T06.1)', () => {
  let ctx: TestDbContext;
  let app: FastifyInstance;

  let adminA: ActorSession;
  let mgrA: ActorSession;
  let consA1: ActorSession;
  let consA2: ActorSession;
  let adminB: ActorSession;

  let orgAId: string;
  let orgBId: string;
  let stgOpenAId: string;
  let stgWonAId: string;
  let customerA1Id: string;
  let dealA1Id: string;
  let taskA1Id: string;
  let goalA1Id: string;

  async function loginAs(email: string, password: string): Promise<ActorSession> {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email, password },
    });
    expect(res.statusCode).toBe(200);
    const cookies = extractCookiesMap(res.headers['set-cookie']);
    return {
      userId: res.json().data.user.id,
      cookieHeader: buildCookieHeader(cookies),
      csrfToken: cookies[COOKIE_NAMES.CSRF]!,
    };
  }

  beforeAll(async () => {
    ctx = await createTestDb('security-isolation');
    const pw = 'SenhaSecAudit2026!';
    const pwHash = await hashPassword(pw);

    const orgA = await ctx.prisma.organization.create({
      data: { name: 'Tenant Alfa Sec', slug: 'tenant-alfa-sec' },
    });
    const orgB = await ctx.prisma.organization.create({
      data: { name: 'Tenant Beta Sec', slug: 'tenant-beta-sec' },
    });
    orgAId = orgA.id;
    orgBId = orgB.id;

    const stgOpenA = await ctx.prisma.pipelineStage.create({
      data: {
        organizationId: orgAId,
        name: 'Novo lead',
        position: 0,
        color: '#8B5CF6',
        type: 'OPEN',
        isDefault: true,
      },
    });
    const stgWonA = await ctx.prisma.pipelineStage.create({
      data: {
        organizationId: orgAId,
        name: 'Ganho',
        position: 1,
        color: '#22C55E',
        type: 'WON',
      },
    });
    await ctx.prisma.pipelineStage.create({
      data: {
        organizationId: orgAId,
        name: 'Perdido',
        position: 2,
        color: '#EF4444',
        type: 'LOST',
      },
    });
    stgOpenAId = stgOpenA.id;
    stgWonAId = stgWonA.id;

    await ctx.prisma.pipelineStage.createMany({
      data: [
        { organizationId: orgBId, name: 'Lead B', position: 0, color: '#8B5CF6', type: 'OPEN', isDefault: true },
        { organizationId: orgBId, name: 'Ganho B', position: 1, color: '#22C55E', type: 'WON' },
        { organizationId: orgBId, name: 'Perdido B', position: 2, color: '#EF4444', type: 'LOST' },
      ],
    });

    await ctx.prisma.user.create({
      data: {
        organizationId: orgAId,
        name: 'Admin A',
        email: 'admin.a@sec.demo',
        passwordHash: pwHash,
        role: 'ADMIN',
      },
    });
    const mgr = await ctx.prisma.user.create({
      data: {
        organizationId: orgAId,
        name: 'Manager A',
        email: 'mgr.a@sec.demo',
        passwordHash: pwHash,
        role: 'MANAGER',
      },
    });
    const c1 = await ctx.prisma.user.create({
      data: {
        organizationId: orgAId,
        managerId: mgr.id,
        name: 'Consultor A1',
        email: 'c1.a@sec.demo',
        passwordHash: pwHash,
        role: 'CONSULTANT',
      },
    });
    await ctx.prisma.user.create({
      data: {
        organizationId: orgAId,
        managerId: null,
        name: 'Consultor A2 (Outra Equipe)',
        email: 'c2.a@sec.demo',
        passwordHash: pwHash,
        role: 'CONSULTANT',
      },
    });
    await ctx.prisma.user.create({
      data: {
        organizationId: orgBId,
        name: 'Admin B',
        email: 'admin.b@sec.demo',
        passwordHash: pwHash,
        role: 'ADMIN',
      },
    });

    const customerA1 = await ctx.prisma.customer.create({
      data: {
        organizationId: orgAId,
        ownerId: c1.id,
        name: 'Cliente Confidencial A1',
        email: 'privado@alfa.demo',
      },
    });
    customerA1Id = customerA1.id;

    const dealA1 = await ctx.prisma.deal.create({
      data: {
        organizationId: orgAId,
        customerId: customerA1Id,
        ownerId: c1.id,
        stageId: stgOpenAId,
        title: 'Negocio Confidencial A1',
        amountCents: 450000,
      },
    });
    dealA1Id = dealA1.id;

    const taskA1 = await ctx.prisma.task.create({
      data: {
        organizationId: orgAId,
        assigneeId: c1.id,
        createdById: c1.id,
        customerId: customerA1Id,
        dealId: dealA1Id,
        title: 'Tarefa Privada A1',
        dueAt: new Date(Date.now() + 86_400_000),
      },
    });
    taskA1Id = taskA1.id;

    const goalA1 = await ctx.prisma.goal.create({
      data: {
        organizationId: orgAId,
        scope: 'INDIVIDUAL',
        userId: c1.id,
        periodStart: new Date('2026-12-01T03:00:00.000Z'),
        periodEnd: new Date('2027-01-01T02:59:59.999Z'),
        targetCents: 500000,
      },
    });
    goalA1Id = goalA1.id;

    app = await buildApp({
      env: ctx.env,
      prisma: ctx.prisma,
      rateLimitOverrides: { loginMax: 100 },
    });

    adminA = await loginAs('admin.a@sec.demo', pw);
    mgrA = await loginAs('mgr.a@sec.demo', pw);
    consA1 = await loginAs('c1.a@sec.demo', pw);
    consA2 = await loginAs('c2.a@sec.demo', pw);
    adminB = await loginAs('admin.b@sec.demo', pw);
  });

  afterAll(async () => {
    await app.close();
    await ctx.cleanup();
  });

  it('bloqueia acesso nao autenticado (401) em todas as rotas protegidas e envia headers de seguranca', async () => {
    const protectedGetUrls = [
      '/api/v1/auth/me',
      '/api/v1/organization',
      '/api/v1/users',
      '/api/v1/users/assignable',
      '/api/v1/teams',
      '/api/v1/customers',
      '/api/v1/pipeline/stages',
      '/api/v1/deals',
      '/api/v1/tasks',
      '/api/v1/goals',
      '/api/v1/dashboard',
      '/api/v1/reports/sales',
      '/api/v1/reports/sales/export',
      '/api/v1/audit-logs',
    ];

    for (const url of protectedGetUrls) {
      const res = await app.inject({ method: 'GET', url });
      expect(res.statusCode, `Esperado 401 sem sessao em ${url}`).toBe(401);
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['x-frame-options']).toBe('DENY');
    }
  });

  it('bloqueia 100% de leitura e escrita entre organizacoes (Admin Org B -> recursos Org A)', async () => {
    const headers = { cookie: adminB.cookieHeader, 'x-csrf-token': adminB.csrfToken };

    const attempts: Array<{ method: 'GET' | 'POST' | 'PATCH' | 'DELETE'; url: string; payload?: unknown }> = [
      { method: 'GET', url: `/api/v1/customers/${customerA1Id}` },
      { method: 'PATCH', url: `/api/v1/customers/${customerA1Id}`, payload: { name: 'Hack' } },
      { method: 'POST', url: `/api/v1/customers/${customerA1Id}/archive` },
      { method: 'POST', url: `/api/v1/customers/${customerA1Id}/transfer`, payload: { newOwnerId: adminB.userId } },
      { method: 'GET', url: `/api/v1/customers/${customerA1Id}/interactions` },
      { method: 'POST', url: `/api/v1/customers/${customerA1Id}/interactions`, payload: { type: 'NOTE', content: 'Invasao' } },
      { method: 'GET', url: `/api/v1/deals/${dealA1Id}` },
      { method: 'PATCH', url: `/api/v1/deals/${dealA1Id}`, payload: { title: 'Hack' } },
      { method: 'POST', url: `/api/v1/deals/${dealA1Id}/move`, payload: { toStageId: stgWonAId } },
      { method: 'POST', url: `/api/v1/deals/${dealA1Id}/archive` },
      { method: 'GET', url: `/api/v1/deals/${dealA1Id}/history` },
      { method: 'PATCH', url: `/api/v1/tasks/${taskA1Id}`, payload: { title: 'Hack' } },
      { method: 'POST', url: `/api/v1/tasks/${taskA1Id}/complete` },
      { method: 'PATCH', url: `/api/v1/goals/${goalA1Id}`, payload: { targetCents: 999 } },
      { method: 'POST', url: `/api/v1/goals/${goalA1Id}/archive` },
      { method: 'PATCH', url: `/api/v1/users/${consA1.userId}`, payload: { active: false } },
      { method: 'PATCH', url: `/api/v1/pipeline/stages/${stgOpenAId}`, payload: { name: 'Hack' } },
      { method: 'DELETE', url: `/api/v1/pipeline/stages/${stgOpenAId}` },
      { method: 'GET', url: `/api/v1/dashboard?ownerId=${consA1.userId}` },
      { method: 'GET', url: `/api/v1/reports/sales?ownerId=${consA1.userId}` },
      { method: 'GET', url: `/api/v1/reports/sales/export?ownerId=${consA1.userId}` },
    ];

    for (const req of attempts) {
      const res = await app.inject({
        method: req.method,
        url: req.url,
        headers,
        ...(req.payload ? { payload: req.payload } : {}),
      });
      expect(
        res.statusCode,
        `Cross-org deveria retornar 404/422 em ${req.method} ${req.url}, recebeu ${res.statusCode}`,
      ).toBeOneOf([404, 422]);
    }

    // Listagens de Org B jamais incluem qualquer registro da Org A
    const listCustomersB = await app.inject({
      method: 'GET',
      url: '/api/v1/customers?archived=all',
      headers,
    });
    expect(listCustomersB.json().data).toEqual([]);

    const listDealsB = await app.inject({
      method: 'GET',
      url: '/api/v1/deals?archived=all',
      headers,
    });
    expect(listDealsB.json().data).toEqual([]);
  });

  it('bloqueia acesso entre consultores e escalada de privilegios por URL, API ou adulteracao de payload', async () => {
    const cons2Headers = { cookie: consA2.cookieHeader, 'x-csrf-token': consA2.csrfToken };

    // Consultor A2 nao consegue ler/alterar recursos de Consultor A1 -> 404
    const crossConsultor = [
      { method: 'GET' as const, url: `/api/v1/customers/${customerA1Id}` },
      { method: 'PATCH' as const, url: `/api/v1/customers/${customerA1Id}`, payload: { name: 'Tentativa Invasao' } },
      { method: 'GET' as const, url: `/api/v1/deals/${dealA1Id}` },
      { method: 'POST' as const, url: `/api/v1/deals/${dealA1Id}/move`, payload: { toStageId: stgWonAId } },
      { method: 'POST' as const, url: `/api/v1/tasks/${taskA1Id}/complete` },
    ];
    for (const req of crossConsultor) {
      const res = await app.inject({
        method: req.method,
        url: req.url,
        headers: cons2Headers,
        ...(req.payload ? { payload: req.payload } : {}),
      });
      expect(res.statusCode).toBe(404);
    }

    // Consultor A2 tentando acoes administrativas ou de gerente -> 403
    const forbiddenForConsultant = [
      { method: 'GET' as const, url: '/api/v1/users' },
      { method: 'POST' as const, url: '/api/v1/users', payload: { name: 'X', email: 'x@sec.demo', password: 'Password123', role: 'ADMIN' } },
      { method: 'GET' as const, url: '/api/v1/teams' },
      { method: 'PATCH' as const, url: '/api/v1/organization', payload: { name: 'Hack' } },
      { method: 'POST' as const, url: '/api/v1/pipeline/stages', payload: { name: 'Hack', color: '#000000', type: 'OPEN' } },
      { method: 'POST' as const, url: '/api/v1/pipeline/stages/reorder', payload: { stageIds: [stgOpenAId] } },
      { method: 'POST' as const, url: '/api/v1/goals', payload: { scope: 'INDIVIDUAL', userId: consA2.userId, periodStart: '2026-12-01', periodEnd: '2026-12-31', targetCents: 10000 } },
      { method: 'POST' as const, url: `/api/v1/customers/${customerA1Id}/transfer`, payload: { newOwnerId: consA2.userId } },
      { method: 'POST' as const, url: `/api/v1/deals/${dealA1Id}/transfer`, payload: { newOwnerId: consA2.userId } },
      { method: 'POST' as const, url: '/api/v1/users/redistribute', payload: { fromUserId: consA1.userId, toUserId: consA2.userId } },
      { method: 'GET' as const, url: `/api/v1/dashboard?ownerId=${consA1.userId}` },
      { method: 'GET' as const, url: `/api/v1/reports/sales?ownerId=${consA1.userId}` },
    ];
    for (const req of forbiddenForConsultant) {
      const res = await app.inject({
        method: req.method,
        url: req.url,
        headers: cons2Headers,
        ...(req.payload ? { payload: req.payload } : {}),
      });
      expect(
        res.statusCode,
        `Consultor deveria receber 403 em ${req.method} ${req.url}, recebeu ${res.statusCode}`,
      ).toBe(403);
    }

    // Adulteracao de payload: tentar injetar organizationId=orgBId e role='ADMIN' e ignorado pelo servidor
    const tamperCustomer = await app.inject({
      method: 'POST',
      url: '/api/v1/customers',
      headers: cons2Headers,
      payload: {
        name: 'Cliente Tamper Test',
        organizationId: orgBId,
      },
    });
    expect(tamperCustomer.statusCode).toBe(201);
    expect(tamperCustomer.json().data.organizationId).toBe(orgAId);
    expect(tamperCustomer.json().data.ownerId).toBe(consA2.userId);

    const tamperPrefs = await app.inject({
      method: 'PATCH',
      url: '/api/v1/auth/preferences',
      headers: cons2Headers,
      payload: {
        name: 'Consultor A2 Normal',
        role: 'ADMIN',
        organizationId: orgBId,
      },
    });
    expect(tamperPrefs.statusCode).toBe(200);
    expect(tamperPrefs.json().data.role).toBe('CONSULTANT');
    expect(tamperPrefs.json().data.organizationId).toBe(orgAId);

    // Gerente A nao consegue editar etapas ou organizacao -> 403
    const mgrHeaders = { cookie: mgrA.cookieHeader, 'x-csrf-token': mgrA.csrfToken };
    const mgrOrg = await app.inject({
      method: 'PATCH',
      url: '/api/v1/organization',
      headers: mgrHeaders,
      payload: { name: 'Hack Mgr' },
    });
    expect(mgrOrg.statusCode).toBe(403);

    // Admin A confirma integridade preservada do cliente original A1
    const verifyA1 = await app.inject({
      method: 'GET',
      url: `/api/v1/customers/${customerA1Id}`,
      headers: { cookie: adminA.cookieHeader },
    });
    expect(verifyA1.statusCode).toBe(200);
    expect(verifyA1.json().data.customer.name).toBe('Cliente Confidencial A1');
  });
});
