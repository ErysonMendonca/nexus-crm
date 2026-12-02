import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { sanitizeCsvCell } from '../src/shared/csv.js';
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

describe('Fase 05 — Tarefas, Relatorios/CSV Seguro, Configuracoes/Etapas e Auditoria', () => {
  let ctx: TestDbContext;
  let app: FastifyInstance;

  let adminA: ActorSession;
  let consA1: ActorSession;
  let consA2: ActorSession;
  let adminB: ActorSession;

  let stgOpen1: string;
  let stgOpen2: string;
  let stgWon: string;
  let stgLost: string;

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
    ctx = await createTestDb('phase5-suite');
    const pw = 'SenhaProd2026!';
    const pwHash = await hashPassword(pw);

    const orgA = await ctx.prisma.organization.create({
      data: { name: 'Horizonte Prod', slug: 'horizonte-prod', timezone: 'America/Recife' },
    });
    const orgB = await ctx.prisma.organization.create({
      data: { name: 'Vertice Prod', slug: 'vertice-prod', timezone: 'America/Recife' },
    });

    const s1 = await ctx.prisma.pipelineStage.create({
      data: {
        organizationId: orgA.id,
        name: 'Novo lead',
        position: 0,
        color: '#8B5CF6',
        type: 'OPEN',
        isDefault: true,
      },
    });
    const s2 = await ctx.prisma.pipelineStage.create({
      data: {
        organizationId: orgA.id,
        name: 'Proposta',
        position: 1,
        color: '#F59E0B',
        type: 'OPEN',
      },
    });
    const s3 = await ctx.prisma.pipelineStage.create({
      data: {
        organizationId: orgA.id,
        name: 'Ganho',
        position: 2,
        color: '#22C55E',
        type: 'WON',
      },
    });
    const s4 = await ctx.prisma.pipelineStage.create({
      data: {
        organizationId: orgA.id,
        name: 'Perdido',
        position: 3,
        color: '#EF4444',
        type: 'LOST',
      },
    });
    stgOpen1 = s1.id;
    stgOpen2 = s2.id;
    stgWon = s3.id;
    stgLost = s4.id;

    await ctx.prisma.user.createMany({
      data: [
        {
          organizationId: orgA.id,
          name: 'Admin Prod',
          email: 'admin@prod.demo',
          passwordHash: pwHash,
          role: 'ADMIN',
        },
        {
          organizationId: orgA.id,
          name: 'Camila Prod',
          email: 'c1@prod.demo',
          passwordHash: pwHash,
          role: 'CONSULTANT',
        },
        {
          organizationId: orgA.id,
          name: 'Rafael Prod',
          email: 'c2@prod.demo',
          passwordHash: pwHash,
          role: 'CONSULTANT',
        },
        {
          organizationId: orgB.id,
          name: 'Admin Beta',
          email: 'adminb@prod.demo',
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

    adminA = await loginAs('admin@prod.demo', pw);
    consA1 = await loginAs('c1@prod.demo', pw);
    consA2 = await loginAs('c2@prod.demo', pw);
    adminB = await loginAs('adminb@prod.demo', pw);
  });

  afterAll(async () => {
    await app.close();
    await ctx.cleanup();
  });

  it('T05.1 Agenda e Tarefas: vencimento dinamico, conclusao mantendo historico e isolamento', async () => {
    const yesterday = new Date(Date.now() - 86_400_000).toISOString();
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString();

    const overdueRes = await app.inject({
      method: 'POST',
      url: '/api/v1/tasks',
      headers: { cookie: consA1.cookieHeader, 'x-csrf-token': consA1.csrfToken },
      payload: {
        title: 'Ligar para retorno atrasado',
        type: 'FOLLOW_UP',
        dueAt: yesterday,
        priority: 'URGENT',
      },
    });
    expect(overdueRes.statusCode).toBe(201);
    const overdueTaskId = overdueRes.json().data.id;
    expect(overdueRes.json().data.isOverdue).toBe(true);

    await app.inject({
      method: 'POST',
      url: '/api/v1/tasks',
      headers: { cookie: consA1.cookieHeader, 'x-csrf-token': consA1.csrfToken },
      payload: {
        title: 'Reuniao futura',
        type: 'MEETING',
        dueAt: tomorrow,
        priority: 'MEDIUM',
      },
    });

    // Filtro overdueOnly retorna apenas a vencida
    const listOverdue = await app.inject({
      method: 'GET',
      url: '/api/v1/tasks?overdueOnly=true',
      headers: { cookie: consA1.cookieHeader },
    });
    expect(listOverdue.statusCode).toBe(200);
    expect(listOverdue.json().data.length).toBe(1);
    expect(listOverdue.json().summary.overdueCount).toBe(1);

    // Outro consultor e outra org NAO acessam nem concluem a tarefa -> 404
    const cons2Complete = await app.inject({
      method: 'POST',
      url: `/api/v1/tasks/${overdueTaskId}/complete`,
      headers: { cookie: consA2.cookieHeader, 'x-csrf-token': consA2.csrfToken },
    });
    expect(cons2Complete.statusCode).toBe(404);

    // Concluir grava completedAt e mantem no historico (status=COMPLETED)
    const completeOk = await app.inject({
      method: 'POST',
      url: `/api/v1/tasks/${overdueTaskId}/complete`,
      headers: { cookie: consA1.cookieHeader, 'x-csrf-token': consA1.csrfToken },
    });
    expect(completeOk.statusCode).toBe(200);
    expect(completeOk.json().data.status).toBe('COMPLETED');
    expect(completeOk.json().data.completedAt).toBeTruthy();
    expect(completeOk.json().data.isOverdue).toBe(false);

    const listCompleted = await app.inject({
      method: 'GET',
      url: '/api/v1/tasks?status=COMPLETED',
      headers: { cookie: consA1.cookieHeader },
    });
    expect(listCompleted.json().data.length).toBe(1);
  });

  it('T05.2 Relatorios e CSV Seguro: totais identicos ao Dashboard, escopo e anti-CSV Injection', async () => {
    expect(sanitizeCsvCell('=CMD|\' /C calc\'!A0')).toBe('"\'=CMD|\' /C calc\'!A0"');
    expect(sanitizeCsvCell('  +1+1')).toBe('"\'  +1+1"');
    expect(sanitizeCsvCell('-SUM(A1:A2)')).toBe('"\'-SUM(A1:A2)"');
    expect(sanitizeCsvCell('@EVIL')).toBe('"\'@EVIL"');

    // Cliente e negocio com payload malicioso de formula CSV para consA1
    const cMal = await app.inject({
      method: 'POST',
      url: '/api/v1/customers',
      headers: { cookie: consA1.cookieHeader, 'x-csrf-token': consA1.csrfToken },
      payload: { name: '=HYPERLINK("http://evil.demo")' },
    });
    const dMal = await app.inject({
      method: 'POST',
      url: '/api/v1/deals',
      headers: { cookie: consA1.cookieHeader, 'x-csrf-token': consA1.csrfToken },
      payload: {
        customerId: cMal.json().data.id,
        stageId: stgWon,
        title: '+SUM(1,2) Contrato',
        amountCents: 150000,
      },
    });
    expect(dMal.statusCode).toBe(201);

    // Negocio de outro consultor (consA2)
    const c2 = await app.inject({
      method: 'POST',
      url: '/api/v1/customers',
      headers: { cookie: consA2.cookieHeader, 'x-csrf-token': consA2.csrfToken },
      payload: { name: 'Cliente Rafael Privado' },
    });
    await app.inject({
      method: 'POST',
      url: '/api/v1/deals',
      headers: { cookie: consA2.cookieHeader, 'x-csrf-token': consA2.csrfToken },
      payload: {
        customerId: c2.json().data.id,
        stageId: stgWon,
        title: 'Venda Secreta Rafael',
        amountCents: 350000,
      },
    });

    // Compara equivalencia exata entre /reports/sales e /dashboard para ADMIN
    const [reportRes, dashRes] = await Promise.all([
      app.inject({
        method: 'GET',
        url: '/api/v1/reports/sales?preset=current_month',
        headers: { cookie: adminA.cookieHeader },
      }),
      app.inject({
        method: 'GET',
        url: '/api/v1/dashboard?preset=current_month',
        headers: { cookie: adminA.cookieHeader },
      }),
    ]);

    expect(reportRes.statusCode).toBe(200);
    expect(reportRes.json().data.summary).toEqual(dashRes.json().data.kpis);
    expect(reportRes.json().data.summary.wonRevenueCents).toBe(500000);

    // Exportacao CSV para consA1: contem apenas seu negocio e neutraliza formulas!
    const csvRes = await app.inject({
      method: 'GET',
      url: '/api/v1/reports/sales/export?preset=current_month',
      headers: { cookie: consA1.cookieHeader },
    });
    expect(csvRes.statusCode).toBe(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');
    const csvText = csvRes.body;
    expect(csvText).toContain('"\'+SUM(1,2) Contrato"');
    expect(csvText).toContain('"\'=HYPERLINK(""http://evil.demo"")"');
    expect(csvText).not.toContain('Venda Secreta Rafael');
  });

  it('T05.3 Configuracoes e Etapas: reordenacao sem perda, bloqueio 409 e exclusao com transferencia', async () => {
    // Consultor nao pode alterar organizacao nem etapas -> 403
    const consOrgPatch = await app.inject({
      method: 'PATCH',
      url: '/api/v1/organization',
      headers: { cookie: consA1.cookieHeader, 'x-csrf-token': consA1.csrfToken },
      payload: { name: 'Invasao' },
    });
    expect(consOrgPatch.statusCode).toBe(403);

    // Admin atualiza organizacao
    const orgPatch = await app.inject({
      method: 'PATCH',
      url: '/api/v1/organization',
      headers: { cookie: adminA.cookieHeader, 'x-csrf-token': adminA.csrfToken },
      payload: { name: 'Horizonte Atualizada', timezone: 'America/Recife' },
    });
    expect(orgPatch.statusCode).toBe(200);
    expect(orgPatch.json().data.name).toBe('Horizonte Atualizada');

    // Cria negocio vinculado a stgOpen2
    const cStage = await app.inject({
      method: 'POST',
      url: '/api/v1/customers',
      headers: { cookie: adminA.cookieHeader, 'x-csrf-token': adminA.csrfToken },
      payload: { name: 'Cliente Etapa' },
    });
    const dStage = await app.inject({
      method: 'POST',
      url: '/api/v1/deals',
      headers: { cookie: adminA.cookieHeader, 'x-csrf-token': adminA.csrfToken },
      payload: {
        customerId: cStage.json().data.id,
        stageId: stgOpen2,
        title: 'Negocio na Etapa Proposta',
        amountCents: 95000,
      },
    });
    const dealId = dStage.json().data.id;

    // Reordena etapas sem perder negocio vinculado
    const reorderRes = await app.inject({
      method: 'POST',
      url: '/api/v1/pipeline/stages/reorder',
      headers: { cookie: adminA.cookieHeader, 'x-csrf-token': adminA.csrfToken },
      payload: { stageIds: [stgOpen2, stgOpen1, stgWon, stgLost] },
    });
    expect(reorderRes.statusCode).toBe(200);
    expect(reorderRes.json().data[0].id).toBe(stgOpen2);

    // Excluir unica etapa WON -> 422
    const delLastWon = await app.inject({
      method: 'DELETE',
      url: `/api/v1/pipeline/stages/${stgWon}`,
      headers: { cookie: adminA.cookieHeader, 'x-csrf-token': adminA.csrfToken },
    });
    expect(delLastWon.statusCode).toBe(422);

    // Excluir stgOpen2 COM negocio vinculado SEM transferencia -> 409 CONFLICT
    const delConflict = await app.inject({
      method: 'DELETE',
      url: `/api/v1/pipeline/stages/${stgOpen2}`,
      headers: { cookie: adminA.cookieHeader, 'x-csrf-token': adminA.csrfToken },
    });
    expect(delConflict.statusCode).toBe(409);

    // Excluir stgOpen2 COM transferencia para stgOpen1 -> 204 e negocio preservado
    const delTransfer = await app.inject({
      method: 'DELETE',
      url: `/api/v1/pipeline/stages/${stgOpen2}?transferToStageId=${stgOpen1}`,
      headers: { cookie: adminA.cookieHeader, 'x-csrf-token': adminA.csrfToken },
    });
    expect(delTransfer.statusCode).toBe(204);

    const dealAfter = await app.inject({
      method: 'GET',
      url: `/api/v1/deals/${dealId}`,
      headers: { cookie: adminA.cookieHeader },
    });
    expect(dealAfter.statusCode).toBe(200);
    expect(dealAfter.json().data.deal.stageId).toBe(stgOpen1);
    expect(dealAfter.json().data.history.length).toBeGreaterThanOrEqual(2);
  });

  it('T05.4 Auditoria: registra acoes relevantes, aplica escopo por perfil e isola organizacoes', async () => {
    const adminLogs = await app.inject({
      method: 'GET',
      url: '/api/v1/audit-logs?pageSize=100',
      headers: { cookie: adminA.cookieHeader },
    });
    expect(adminLogs.statusCode).toBe(200);
    const actions = adminLogs.json().data.map((l: { action: string }) => l.action);
    expect(actions).toContain('TASK_CREATED');
    expect(actions).toContain('REPORT_EXPORTED');
    expect(actions).toContain('ORGANIZATION_UPDATED');
    expect(actions).toContain('PIPELINE_STAGE_DELETED');

    // Consultor 1 ve apenas proprios eventos (nao ve ORGANIZATION_UPDATED do admin)
    const consLogs = await app.inject({
      method: 'GET',
      url: '/api/v1/audit-logs?pageSize=100',
      headers: { cookie: consA1.cookieHeader },
    });
    expect(consLogs.statusCode).toBe(200);
    expect(
      consLogs.json().data.every((l: { actorId: string }) => l.actorId === consA1.userId),
    ).toBe(true);

    // Admin Org B nao ve nenhum log da Org A
    const orgBLogs = await app.inject({
      method: 'GET',
      url: '/api/v1/audit-logs?pageSize=100',
      headers: { cookie: adminB.cookieHeader },
    });
    expect(orgBLogs.statusCode).toBe(200);
    expect(
      orgBLogs.json().data.every((l: { actorId: string }) => l.actorId === adminB.userId),
    ).toBe(true);
  });
});
