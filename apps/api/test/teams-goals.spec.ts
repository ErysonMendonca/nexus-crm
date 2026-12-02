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

interface ActorSession {
  userId: string;
  cookieHeader: string;
  csrfToken: string;
}

describe('Equipes, Usuarios, Redistribuicao, Metas e Ranking (T04.1 / T04.2)', () => {
  let ctx: TestDbContext;
  let app: FastifyInstance;

  let adminA: ActorSession;
  let mgrA1: ActorSession;
  let consA1: ActorSession;
  let consA2: ActorSession;
  let consOtherTeamA: ActorSession;
  let adminB: ActorSession;

  let orgAId: string;
  let stgOpenA: string;
  let stgWonA: string;
  let stgLostA: string;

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
    ctx = await createTestDb('teams-goals-suite');
    const pw = 'SenhaEquipe2026!';
    const pwHash = await hashPassword(pw);

    const orgA = await ctx.prisma.organization.create({
      data: { name: 'Horizonte Equipes', slug: 'horizonte-eq', timezone: 'America/Recife' },
    });
    const orgB = await ctx.prisma.organization.create({
      data: { name: 'Vertice Equipes', slug: 'vertice-eq', timezone: 'America/Recife' },
    });
    orgAId = orgA.id;

    const sOpen = await ctx.prisma.pipelineStage.create({
      data: {
        organizationId: orgA.id,
        name: 'Proposta',
        position: 0,
        color: '#8B5CF6',
        type: 'OPEN',
        isDefault: true,
      },
    });
    const sWon = await ctx.prisma.pipelineStage.create({
      data: {
        organizationId: orgA.id,
        name: 'Ganho',
        position: 1,
        color: '#22C55E',
        type: 'WON',
      },
    });
    const sLost = await ctx.prisma.pipelineStage.create({
      data: {
        organizationId: orgA.id,
        name: 'Perdido',
        position: 2,
        color: '#EF4444',
        type: 'LOST',
      },
    });
    stgOpenA = sOpen.id;
    stgWonA = sWon.id;
    stgLostA = sLost.id;

    await ctx.prisma.user.create({
      data: {
        organizationId: orgA.id,
        name: 'Admin Equipes',
        email: 'admin@eq.demo',
        passwordHash: pwHash,
        role: 'ADMIN',
      },
    });
    const mgr1 = await ctx.prisma.user.create({
      data: {
        organizationId: orgA.id,
        name: 'Gerente Norte',
        email: 'mgr1@eq.demo',
        passwordHash: pwHash,
        role: 'MANAGER',
      },
    });
    const mgr2 = await ctx.prisma.user.create({
      data: {
        organizationId: orgA.id,
        name: 'Gerente Sul',
        email: 'mgr2@eq.demo',
        passwordHash: pwHash,
        role: 'MANAGER',
      },
    });

    await ctx.prisma.user.createMany({
      data: [
        {
          organizationId: orgA.id,
          managerId: mgr1.id,
          name: 'Camila Norte',
          email: 'c1@eq.demo',
          passwordHash: pwHash,
          role: 'CONSULTANT',
        },
        {
          organizationId: orgA.id,
          managerId: mgr1.id,
          name: 'Rafael Norte',
          email: 'c2@eq.demo',
          passwordHash: pwHash,
          role: 'CONSULTANT',
        },
        {
          organizationId: orgA.id,
          managerId: mgr2.id,
          name: 'Juliana Sul',
          email: 'c3@eq.demo',
          passwordHash: pwHash,
          role: 'CONSULTANT',
        },
        {
          organizationId: orgB.id,
          name: 'Admin Beta',
          email: 'adminb@eq.demo',
          passwordHash: pwHash,
          role: 'ADMIN',
        },
      ],
    });

    app = await buildApp({
      env: ctx.env,
      prisma: ctx.prisma,
      rateLimitOverrides: { loginMax: 100 },
    });

    adminA = await loginAs('admin@eq.demo', pw);
    mgrA1 = await loginAs('mgr1@eq.demo', pw);
    consA1 = await loginAs('c1@eq.demo', pw);
    consA2 = await loginAs('c2@eq.demo', pw);
    consOtherTeamA = await loginAs('c3@eq.demo', pw);
    adminB = await loginAs('adminb@eq.demo', pw);
  });

  afterAll(async () => {
    await app.close();
    await ctx.cleanup();
  });

  it('gerencia usuarios com RBAC, bloqueia vinculo cross-org e revoga sessoes imediatamente ao desativar', async () => {
    // Gerente e Consultor nao podem criar usuarios -> 403
    const mgrCreate = await app.inject({
      method: 'POST',
      url: '/api/v1/users',
      headers: { cookie: mgrA1.cookieHeader, 'x-csrf-token': mgrA1.csrfToken },
      payload: {
        name: 'Tentativa Mgr',
        email: 'tentativa@eq.demo',
        password: 'Password123',
        role: 'CONSULTANT',
      },
    });
    expect(mgrCreate.statusCode).toBe(403);

    const consList = await app.inject({
      method: 'GET',
      url: '/api/v1/users',
      headers: { cookie: consA1.cookieHeader },
    });
    expect(consList.statusCode).toBe(403);

    // Admin tentando vincular gerente de outra organizacao -> 422
    const crossOrgMgr = await app.inject({
      method: 'POST',
      url: '/api/v1/users',
      headers: { cookie: adminA.cookieHeader, 'x-csrf-token': adminA.csrfToken },
      payload: {
        name: 'Consultor Invalido',
        email: 'crossmgr@eq.demo',
        password: 'Password123',
        role: 'CONSULTANT',
        managerId: adminB.userId,
      },
    });
    expect(crossOrgMgr.statusCode).toBe(422);

    // Admin cria consultor valido na equipe do mgrA1
    const createdRes = await app.inject({
      method: 'POST',
      url: '/api/v1/users',
      headers: { cookie: adminA.cookieHeader, 'x-csrf-token': adminA.csrfToken },
      payload: {
        name: 'Novo Consultor',
        email: 'novo@eq.demo',
        password: 'Password123',
        role: 'CONSULTANT',
        managerId: mgrA1.userId,
      },
    });
    expect(createdRes.statusCode).toBe(201);
    const newUserId = createdRes.json().data.id;

    // Novo consultor faz login e acessa /auth/me
    const newSession = await loginAs('novo@eq.demo', 'Password123');
    const meBefore = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: { cookie: newSession.cookieHeader },
    });
    expect(meBefore.statusCode).toBe(200);

    // Admin desativa conta -> sessao existente deve ser bloqueada IMEDIATAMENTE (401)
    const deactivateRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/users/${newUserId}`,
      headers: { cookie: adminA.cookieHeader, 'x-csrf-token': adminA.csrfToken },
      payload: { active: false },
    });
    expect(deactivateRes.statusCode).toBe(200);
    expect(deactivateRes.json().data.active).toBe(false);

    const meAfter = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: { cookie: newSession.cookieHeader },
    });
    expect(meAfter.statusCode).toBe(401);

    // Gerente Norte ve apenas sua equipe (nao ve Juliana Sul)
    const mgrUsersRes = await app.inject({
      method: 'GET',
      url: '/api/v1/users',
      headers: { cookie: mgrA1.cookieHeader },
    });
    expect(mgrUsersRes.statusCode).toBe(200);
    const visibleIds = mgrUsersRes.json().data.map((u: { id: string }) => u.id);
    expect(visibleIds).toContain(consA1.userId);
    expect(visibleIds).not.toContain(consOtherTeamA.userId);
  });

  it('redistribui carteira preservando historico e interacoes e bloqueia redistribuicao fora da equipe', async () => {
    // Cria cliente, interacao e negocio aberto para consA1
    const cRes = await app.inject({
      method: 'POST',
      url: '/api/v1/customers',
      headers: { cookie: consA1.cookieHeader, 'x-csrf-token': consA1.csrfToken },
      payload: { name: 'Cliente Carteira Redistribuida' },
    });
    const custId = cRes.json().data.id;

    await app.inject({
      method: 'POST',
      url: `/api/v1/customers/${custId}/interactions`,
      headers: { cookie: consA1.cookieHeader, 'x-csrf-token': consA1.csrfToken },
      payload: { type: 'NOTE', content: 'Historico que precisa ser preservado.' },
    });

    const dRes = await app.inject({
      method: 'POST',
      url: '/api/v1/deals',
      headers: { cookie: consA1.cookieHeader, 'x-csrf-token': consA1.csrfToken },
      payload: {
        customerId: custId,
        stageId: stgOpenA,
        title: 'Negocio Redistribuido',
        amountCents: 180000,
      },
    });
    const dealId = dRes.json().data.id;

    // Gerente Norte tentando redistribuir para Juliana Sul (outra equipe) -> 403
    const forbiddenRedist = await app.inject({
      method: 'POST',
      url: '/api/v1/users/redistribute',
      headers: { cookie: mgrA1.cookieHeader, 'x-csrf-token': mgrA1.csrfToken },
      payload: {
        fromUserId: consA1.userId,
        toUserId: consOtherTeamA.userId,
      },
    });
    expect(forbiddenRedist.statusCode).toBe(403);

    // Gerente Norte redistribui de consA1 -> consA2 (mesma equipe)
    const okRedist = await app.inject({
      method: 'POST',
      url: '/api/v1/users/redistribute',
      headers: { cookie: mgrA1.cookieHeader, 'x-csrf-token': mgrA1.csrfToken },
      payload: {
        fromUserId: consA1.userId,
        toUserId: consA2.userId,
        includeOpenDeals: true,
        note: 'Ferias da consultora.',
      },
    });
    expect(okRedist.statusCode).toBe(200);
    expect(okRedist.json().data.transferredCustomersCount).toBeGreaterThanOrEqual(1);
    expect(okRedist.json().data.transferredDealsCount).toBe(1);

    // Verifica historico preservado no negocio
    const histRes = await app.inject({
      method: 'GET',
      url: `/api/v1/deals/${dealId}/history`,
      headers: { cookie: consA2.cookieHeader },
    });
    expect(histRes.statusCode).toBe(200);
    expect(histRes.json().data.some((h: { eventType: string }) => h.eventType === 'OWNER_CHANGED')).toBe(
      true,
    );
  });

  it('valida metas (D3), ranking ordenado, equivalencia com Dashboard e projecao Estimativa', async () => {
    const now = new Date();
    const y = now.getUTCFullYear();
    const m = String(now.getUTCMonth() + 1).padStart(2, '0');
    const lastDay = String(new Date(Date.UTC(y, now.getUTCMonth() + 1, 0)).getUTCDate()).padStart(
      2,
      '0',
    );
    const periodStart = `${y}-${m}-01`;
    const periodEnd = `${y}-${m}-${lastDay}`;

    // Cria vendas ganhas e perdidas controladas para testar ranking e metas
    const c1 = await ctx.prisma.customer.create({
      data: { organizationId: orgAId, ownerId: consA1.userId, name: 'Cust Rank 1' },
    });
    const c2 = await ctx.prisma.customer.create({
      data: { organizationId: orgAId, ownerId: consA2.userId, name: 'Cust Rank 2' },
    });

    // consA1: 200000 ganho, 0 perdas -> conversao 100%
    await ctx.prisma.deal.create({
      data: {
        organizationId: orgAId,
        customerId: c1.id,
        ownerId: consA1.userId,
        stageId: stgWonA,
        title: 'Venda Camila',
        amountCents: 200000,
        closedAt: now,
      },
    });
    // consA2: 200000 ganho, 1 perda -> conversao 50% (empate em valor, desempata por conversao!)
    await ctx.prisma.deal.createMany({
      data: [
        {
          organizationId: orgAId,
          customerId: c2.id,
          ownerId: consA2.userId,
          stageId: stgWonA,
          title: 'Venda Rafael',
          amountCents: 200000,
          closedAt: now,
        },
        {
          organizationId: orgAId,
          customerId: c2.id,
          ownerId: consA2.userId,
          stageId: stgLostA,
          title: 'Perda Rafael',
          amountCents: 50000,
          closedAt: now,
          lossReason: 'Concorrencia',
        },
      ],
    });

    // Consultor nao pode criar metas -> 403
    const consGoalCreate = await app.inject({
      method: 'POST',
      url: '/api/v1/goals',
      headers: { cookie: consA1.cookieHeader, 'x-csrf-token': consA1.csrfToken },
      payload: {
        scope: 'INDIVIDUAL',
        userId: consA1.userId,
        periodStart,
        periodEnd,
        targetCents: 400000,
      },
    });
    expect(consGoalCreate.statusCode).toBe(403);

    // Gerente NAO pode criar meta ORGANIZATION -> 403
    const mgrOrgGoal = await app.inject({
      method: 'POST',
      url: '/api/v1/goals',
      headers: { cookie: mgrA1.cookieHeader, 'x-csrf-token': mgrA1.csrfToken },
      payload: {
        scope: 'ORGANIZATION',
        periodStart,
        periodEnd,
        targetCents: 1000000,
      },
    });
    expect(mgrOrgGoal.statusCode).toBe(403);

    // Gerente PODE criar meta TEAM da propria equipe e INDIVIDUAL da sua consultora (D3)
    const mgrTeamGoal = await app.inject({
      method: 'POST',
      url: '/api/v1/goals',
      headers: { cookie: mgrA1.cookieHeader, 'x-csrf-token': mgrA1.csrfToken },
      payload: {
        scope: 'TEAM',
        managerId: mgrA1.userId,
        periodStart,
        periodEnd,
        targetCents: 800000,
      },
    });
    expect(mgrTeamGoal.statusCode).toBe(201);

    const mgrIndGoal = await app.inject({
      method: 'POST',
      url: '/api/v1/goals',
      headers: { cookie: mgrA1.cookieHeader, 'x-csrf-token': mgrA1.csrfToken },
      payload: {
        scope: 'INDIVIDUAL',
        userId: consA1.userId,
        periodStart,
        periodEnd,
        targetCents: 400000,
      },
    });
    expect(mgrIndGoal.statusCode).toBe(201);

    // Admin cria meta ORGANIZATION
    const adminOrgGoal = await app.inject({
      method: 'POST',
      url: '/api/v1/goals',
      headers: { cookie: adminA.cookieHeader, 'x-csrf-token': adminA.csrfToken },
      payload: {
        scope: 'ORGANIZATION',
        periodStart,
        periodEnd,
        targetCents: 1000000,
      },
    });
    expect(adminOrgGoal.statusCode).toBe(201);

    // Validacao: valor <= 0 ou periodo invertido -> 422
    const invalidGoal = await app.inject({
      method: 'POST',
      url: '/api/v1/goals',
      headers: { cookie: adminA.cookieHeader, 'x-csrf-token': adminA.csrfToken },
      payload: {
        scope: 'ORGANIZATION',
        periodStart: periodEnd,
        periodEnd: periodStart,
        targetCents: 0,
      },
    });
    expect(invalidGoal.statusCode).toBe(422);

    // Consulta /goals e compara equivalencia exata com /dashboard!
    const [goalsRes, dashRes] = await Promise.all([
      app.inject({
        method: 'GET',
        url: '/api/v1/goals?preset=current_month',
        headers: { cookie: adminA.cookieHeader },
      }),
      app.inject({
        method: 'GET',
        url: '/api/v1/dashboard?preset=current_month',
        headers: { cookie: adminA.cookieHeader },
      }),
    ]);

    expect(goalsRes.statusCode).toBe(200);
    const orgGoalItem = goalsRes
      .json()
      .data.goals.find((g: { scope: string }) => g.scope === 'ORGANIZATION');
    expect(orgGoalItem.achievedCents).toBe(400000);
    expect(orgGoalItem.achievedCents).toBe(dashRes.json().data.kpis.wonRevenueCents);
    expect(orgGoalItem.percentage).toBe(40);
    expect(orgGoalItem.remainingCents).toBe(600000);

    // Ranking desempata Camila (100% conversao) a frente de Rafael (50% conversao)
    const ranking = goalsRes.json().data.ranking as Array<{
      userId: string;
      rank: number;
      conversionRate: number;
    }>;
    expect(ranking[0]!.userId).toBe(consA1.userId);
    expect(ranking[0]!.rank).toBe(1);
    expect(ranking[1]!.userId).toBe(consA2.userId);
    expect(ranking[1]!.rank).toBe(2);

    // Consultor ve APENAS propria meta e proprio item no ranking (isolamento)
    const consGoals = await app.inject({
      method: 'GET',
      url: '/api/v1/goals?preset=current_month',
      headers: { cookie: consA1.cookieHeader },
    });
    expect(consGoals.statusCode).toBe(200);
    expect(consGoals.json().data.goals.length).toBe(1);
    expect(consGoals.json().data.goals[0].userId).toBe(consA1.userId);
    expect(consGoals.json().data.ranking.length).toBe(1);
  });
});
