import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { hashPassword } from '../src/shared/password.js';
import { COOKIE_NAMES } from '../src/modules/auth/cookies.js';
import {
  calculateConversionRate,
  calculateGoalProgress,
} from '../src/modules/reports/metrics.service.js';
import { zonedEndOfDayUtc, zonedStartOfDayUtc } from '../src/shared/dates.js';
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

describe('Dashboard e formulas oficiais de indicadores (T03.1)', () => {
  let ctx: TestDbContext;
  let app: FastifyInstance;

  let adminA: ActorSession;
  let mgrA: ActorSession;
  let consA1: ActorSession;
  let consA2: ActorSession;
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
    ctx = await createTestDb('dashboard-suite');
    const pw = 'SenhaDash2026!';
    const pwHash = await hashPassword(pw);

    const orgA = await ctx.prisma.organization.create({
      data: { name: 'Horizonte Dash', slug: 'horizonte-dash', timezone: 'America/Recife' },
    });
    const orgB = await ctx.prisma.organization.create({
      data: { name: 'Vertice Dash', slug: 'vertice-dash', timezone: 'America/Recife' },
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

    await ctx.prisma.pipelineStage.create({
      data: {
        organizationId: orgB.id,
        name: 'Ganho B',
        position: 0,
        color: '#22C55E',
        type: 'WON',
      },
    });

    await ctx.prisma.user.create({
      data: {
        organizationId: orgA.id,
        name: 'Admin Dash',
        email: 'admin@dash.demo',
        passwordHash: pwHash,
        role: 'ADMIN',
      },
    });
    const mgr = await ctx.prisma.user.create({
      data: {
        organizationId: orgA.id,
        name: 'Gerente Dash',
        email: 'gerente@dash.demo',
        passwordHash: pwHash,
        role: 'MANAGER',
      },
    });
    await ctx.prisma.user.createMany({
      data: [
        {
          organizationId: orgA.id,
          managerId: mgr.id,
          name: 'Consultor 1',
          email: 'c1@dash.demo',
          passwordHash: pwHash,
          role: 'CONSULTANT',
        },
        {
          organizationId: orgA.id,
          managerId: null,
          name: 'Consultor Fora da Equipe',
          email: 'c2@dash.demo',
          passwordHash: pwHash,
          role: 'CONSULTANT',
        },
        {
          organizationId: orgB.id,
          name: 'Admin B',
          email: 'adminb@dash.demo',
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

    adminA = await loginAs('admin@dash.demo', pw);
    mgrA = await loginAs('gerente@dash.demo', pw);
    consA1 = await loginAs('c1@dash.demo', pw);
    consA2 = await loginAs('c2@dash.demo', pw);
    adminB = await loginAs('adminb@dash.demo', pw);
  });

  afterAll(async () => {
    await app.close();
    await ctx.cleanup();
  });

  it('calcula formulas puras sem divisao por zero e sinaliza projecao como estimativa', () => {
    expect(calculateConversionRate(0, 0)).toBe(0);
    expect(calculateConversionRate(1, 3)).toBe(25);
    expect(calculateConversionRate(2, 1)).toBe(66.7);

    // Sem meta definida -> percentage = null
    const noGoal = calculateGoalProgress({
      goalId: null,
      scope: 'ORGANIZATION',
      targetCents: null,
      achievedCents: 120000,
      elapsedDays: 10,
      totalDays: 30,
    });
    expect(noGoal.percentage).toBeNull();
    expect(noGoal.projectedCents).toBe(360000);
    expect(noGoal.isEstimate).toBe(true);

    // Meta definida em andamento
    const withGoal = calculateGoalProgress({
      goalId: 'g1',
      scope: 'INDIVIDUAL',
      targetCents: 200000,
      achievedCents: 100000,
      elapsedDays: 15,
      totalDays: 30,
    });
    expect(withGoal.percentage).toBe(50);
    expect(withGoal.remainingCents).toBe(100000);
    expect(withGoal.projectedCents).toBe(200000);
    expect(withGoal.isEstimate).toBe(true);
  });

  it('respeita limites de fuso America/Recife (UTC-3) na fronteira entre meses', async () => {
    // 2026-12-01 00:00:00 em Recife = 2026-12-01T03:00:00.000Z
    expect(zonedStartOfDayUtc('2026-12-01', 'America/Recife').toISOString()).toBe(
      '2026-12-01T03:00:00.000Z',
    );
    expect(zonedEndOfDayUtc('2026-11-30', 'America/Recife').toISOString()).toBe(
      '2026-12-01T02:59:59.999Z',
    );

    const cust = await ctx.prisma.customer.create({
      data: {
        organizationId: orgAId,
        ownerId: consA1.userId,
        name: 'Cliente Fronteira TZ',
      },
    });

    // Negocio fechado em 2026-12-01T01:30:00Z = 30/11/2026 22:30 em Recife (pertence a NOVEMBRO!)
    await ctx.prisma.deal.create({
      data: {
        organizationId: orgAId,
        customerId: cust.id,
        ownerId: consA1.userId,
        stageId: stgWonA,
        title: 'Venda 30 Nov Recife',
        amountCents: 90000,
        closedAt: new Date('2026-12-01T01:30:00.000Z'),
      },
    });

    const novRes = await app.inject({
      method: 'GET',
      url: '/api/v1/dashboard?preset=custom&periodStart=2026-11-01&periodEnd=2026-11-30',
      headers: { cookie: consA1.cookieHeader },
    });
    expect(novRes.statusCode).toBe(200);
    expect(novRes.json().data.kpis.wonRevenueCents).toBe(90000);
    expect(novRes.json().data.kpis.wonCount).toBe(1);

    const decRes = await app.inject({
      method: 'GET',
      url: '/api/v1/dashboard?preset=custom&periodStart=2026-12-01&periodEnd=2026-12-31',
      headers: { cookie: consA1.cookieHeader },
    });
    expect(decRes.statusCode).toBe(200);
    expect(decRes.json().data.kpis.wonRevenueCents).toBe(0);
  });

  it('reflete fechamento e reabertura (D5) nos indicadores reais e isola por perfil e organizacao', async () => {
    // Cria meta organizacional para o mes atual
    const now = new Date();
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 3, 0, 0));
    const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 2, 59, 59, 999));

    await ctx.prisma.goal.create({
      data: {
        organizationId: orgAId,
        scope: 'ORGANIZATION',
        periodStart: start,
        periodEnd: end,
        targetCents: 240000,
      },
    });

    // Cliente e negocio de R$ 1.200,00 para consA1 (Equipe do mgrA)
    const cust1 = await app.inject({
      method: 'POST',
      url: '/api/v1/customers',
      headers: { cookie: consA1.cookieHeader, 'x-csrf-token': consA1.csrfToken },
      payload: { name: 'Cliente Dash R$ 1.200' },
    });
    const cust1Id = cust1.json().data.id;

    const deal1 = await app.inject({
      method: 'POST',
      url: '/api/v1/deals',
      headers: { cookie: consA1.cookieHeader, 'x-csrf-token': consA1.csrfToken },
      payload: {
        customerId: cust1Id,
        stageId: stgOpenA,
        title: 'Venda R$ 1.200',
        amountCents: 120000,
      },
    });
    const deal1Id = deal1.json().data.id;

    // Negocio perdido para consA1 (para testar conversao 1 / (1 + 1) = 50%)
    await app.inject({
      method: 'POST',
      url: '/api/v1/deals',
      headers: { cookie: consA1.cookieHeader, 'x-csrf-token': consA1.csrfToken },
      payload: {
        customerId: cust1Id,
        stageId: stgLostA,
        title: 'Perdido Dash',
        amountCents: 50000,
        lossReason: 'Sem verba no periodo',
      },
    });

    // Negocio aberto para consA2 (fora da equipe de mgrA)
    const cust2 = await app.inject({
      method: 'POST',
      url: '/api/v1/customers',
      headers: { cookie: consA2.cookieHeader, 'x-csrf-token': consA2.csrfToken },
      payload: { name: 'Cliente Cons 2' },
    });
    await app.inject({
      method: 'POST',
      url: '/api/v1/deals',
      headers: { cookie: consA2.cookieHeader, 'x-csrf-token': consA2.csrfToken },
      payload: {
        customerId: cust2.json().data.id,
        stageId: stgOpenA,
        title: 'Pipeline Cons 2',
        amountCents: 300000,
      },
    });

    // Antes de fechar: pipeline aberto de consA1 = 120000, faturamento = 0
    const beforeWon = await app.inject({
      method: 'GET',
      url: '/api/v1/dashboard?preset=current_month',
      headers: { cookie: consA1.cookieHeader },
    });
    expect(beforeWon.statusCode).toBe(200);
    expect(beforeWon.json().data.kpis.wonRevenueCents).toBe(0);
    expect(beforeWon.json().data.kpis.openPipelineCents).toBe(120000);

    // Fecha como Ganho
    const moveWon = await app.inject({
      method: 'POST',
      url: `/api/v1/deals/${deal1Id}/move`,
      headers: { cookie: consA1.cookieHeader, 'x-csrf-token': consA1.csrfToken },
      payload: { toStageId: stgWonA },
    });
    expect(moveWon.statusCode).toBe(200);

    // Admin ve faturamento = 120000, conversao = 50%, meta = 50% (120000 / 240000), pipeline aberto = 300000 (consA2)
    const adminDash = await app.inject({
      method: 'GET',
      url: '/api/v1/dashboard?preset=current_month',
      headers: { cookie: adminA.cookieHeader },
    });
    expect(adminDash.statusCode).toBe(200);
    expect(adminDash.json().data.kpis.wonRevenueCents).toBe(120000);
    expect(adminDash.json().data.kpis.conversionRate).toBe(50);
    expect(adminDash.json().data.kpis.openPipelineCents).toBe(300000);
    expect(adminDash.json().data.goalProgress.percentage).toBe(50);

    // Gerente ve equipe (consA1), NAO ve pipeline de consA2 (300000)
    const mgrDash = await app.inject({
      method: 'GET',
      url: '/api/v1/dashboard?preset=current_month',
      headers: { cookie: mgrA.cookieHeader },
    });
    expect(mgrDash.statusCode).toBe(200);
    expect(mgrDash.json().data.kpis.wonRevenueCents).toBe(120000);
    expect(mgrDash.json().data.kpis.openPipelineCents).toBe(0);

    // Gerente tentando filtrar por consultor fora da equipe -> 403
    const mgrForbidden = await app.inject({
      method: 'GET',
      url: `/api/v1/dashboard?preset=current_month&ownerId=${consA2.userId}`,
      headers: { cookie: mgrA.cookieHeader },
    });
    expect(mgrForbidden.statusCode).toBe(403);

    // Consultor tentando filtrar por outro consultor -> 403
    const consForbidden = await app.inject({
      method: 'GET',
      url: `/api/v1/dashboard?preset=current_month&ownerId=${consA2.userId}`,
      headers: { cookie: consA1.cookieHeader },
    });
    expect(consForbidden.statusCode).toBe(403);

    // Admin Org B ve tudo zerado (isolamento multi-tenant)
    const orgBDash = await app.inject({
      method: 'GET',
      url: '/api/v1/dashboard?preset=current_month',
      headers: { cookie: adminB.cookieHeader },
    });
    expect(orgBDash.statusCode).toBe(200);
    expect(orgBDash.json().data.kpis.wonRevenueCents).toBe(0);
    expect(orgBDash.json().data.kpis.activeCustomersCount).toBe(0);

    // Reabertura (D5): mover de Ganho -> Proposta remove dos ganhos e devolve ao pipeline aberto!
    const reopen = await app.inject({
      method: 'POST',
      url: `/api/v1/deals/${deal1Id}/move`,
      headers: { cookie: consA1.cookieHeader, 'x-csrf-token': consA1.csrfToken },
      payload: { toStageId: stgOpenA, note: 'Revisao de escopo solicitada' },
    });
    expect(reopen.statusCode).toBe(200);

    const afterReopen = await app.inject({
      method: 'GET',
      url: '/api/v1/dashboard?preset=current_month',
      headers: { cookie: consA1.cookieHeader },
    });
    expect(afterReopen.statusCode).toBe(200);
    expect(afterReopen.json().data.kpis.wonRevenueCents).toBe(0);
    expect(afterReopen.json().data.kpis.openPipelineCents).toBe(120000);
  });
});
