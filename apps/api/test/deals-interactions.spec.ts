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

describe('Oportunidades, Kanban, Interacoes e Demonstracao Principal (T02.3 / T02.4)', () => {
  let ctx: TestDbContext;
  let app: FastifyInstance;
  let consA1: ActorSession;
  let consA2: ActorSession;
  let adminB: ActorSession;

  let stgNovoId: string;
  let stgPropostaId: string;
  let stgGanhoId: string;
  let stgPerdidoId: string;
  let stgOrgBId: string;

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
    ctx = await createTestDb('deals-suite');
    const pw = 'SenhaTeste2026!';
    const pwHash = await hashPassword(pw);

    const orgA = await ctx.prisma.organization.create({
      data: { name: 'Horizonte Teste', slug: 'horizonte-t' },
    });
    const orgB = await ctx.prisma.organization.create({
      data: { name: 'Vertice Teste', slug: 'vertice-t' },
    });

    const stgNovo = await ctx.prisma.pipelineStage.create({
      data: {
        organizationId: orgA.id,
        name: 'Novo lead',
        position: 0,
        color: '#8B5CF6',
        type: 'OPEN',
        isDefault: true,
      },
    });
    const stgProposta = await ctx.prisma.pipelineStage.create({
      data: {
        organizationId: orgA.id,
        name: 'Proposta',
        position: 1,
        color: '#F59E0B',
        type: 'OPEN',
      },
    });
    const stgGanho = await ctx.prisma.pipelineStage.create({
      data: {
        organizationId: orgA.id,
        name: 'Ganho',
        position: 2,
        color: '#22C55E',
        type: 'WON',
      },
    });
    const stgPerdido = await ctx.prisma.pipelineStage.create({
      data: {
        organizationId: orgA.id,
        name: 'Perdido',
        position: 3,
        color: '#EF4444',
        type: 'LOST',
      },
    });
    const stgB = await ctx.prisma.pipelineStage.create({
      data: {
        organizationId: orgB.id,
        name: 'Novo lead',
        position: 0,
        color: '#8B5CF6',
        type: 'OPEN',
      },
    });

    stgNovoId = stgNovo.id;
    stgPropostaId = stgProposta.id;
    stgGanhoId = stgGanho.id;
    stgPerdidoId = stgPerdido.id;
    stgOrgBId = stgB.id;

    await ctx.prisma.user.createMany({
      data: [
        {
          organizationId: orgA.id,
          name: 'Camila',
          email: 'camila@t.demo',
          passwordHash: pwHash,
          role: 'CONSULTANT',
        },
        {
          organizationId: orgA.id,
          name: 'Rafael',
          email: 'rafael@t.demo',
          passwordHash: pwHash,
          role: 'CONSULTANT',
        },
        {
          organizationId: orgB.id,
          name: 'Admin B',
          email: 'adminb@t.demo',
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

    consA1 = await loginAs('camila@t.demo', pw);
    consA2 = await loginAs('rafael@t.demo', pw);
    adminB = await loginAs('adminb@t.demo', pw);
  });

  afterAll(async () => {
    await app.close();
    await ctx.cleanup();
  });

  it('executa a Demonstracao Principal ponta a ponta com persistencia de historico e totais do Kanban', async () => {
    // 1. Criar cliente ficticio
    const custRes = await app.inject({
      method: 'POST',
      url: '/api/v1/customers',
      headers: { cookie: consA1.cookieHeader, 'x-csrf-token': consA1.csrfToken },
      payload: {
        name: 'Cliente Demo Principal',
        companyName: 'Comercio Ficticio Ltda',
        email: 'demo@ficticio.exemplo',
        classification: 'LEAD',
      },
    });
    expect(custRes.statusCode).toBe(201);
    const customerId = custRes.json().data.id;

    // 2. Criar oportunidade de R$ 1.200,00 (120000 centavos)
    const dealRes = await app.inject({
      method: 'POST',
      url: '/api/v1/deals',
      headers: { cookie: consA1.cookieHeader, 'x-csrf-token': consA1.csrfToken },
      payload: {
        customerId,
        stageId: stgNovoId,
        title: 'Implantacao Nexus Demo',
        amountCents: 120000,
        priority: 'HIGH',
      },
    });
    expect(dealRes.statusCode).toBe(201);
    const dealId = dealRes.json().data.id;
    expect(dealRes.json().data.amountCents).toBe(120000);
    expect(dealRes.json().data.closedAt).toBeNull();

    // 3. Mover para Proposta
    const moveProp = await app.inject({
      method: 'POST',
      url: `/api/v1/deals/${dealId}/move`,
      headers: { cookie: consA1.cookieHeader, 'x-csrf-token': consA1.csrfToken },
      payload: { toStageId: stgPropostaId, note: 'Proposta enviada por e-mail.' },
    });
    expect(moveProp.statusCode).toBe(200);
    expect(moveProp.json().data.stageId).toBe(stgPropostaId);
    expect(moveProp.json().data.closedAt).toBeNull();

    // 4. Registrar interacao de contato vinculada ao cliente e a oportunidade
    const intRes = await app.inject({
      method: 'POST',
      url: `/api/v1/customers/${customerId}/interactions`,
      headers: { cookie: consA1.cookieHeader, 'x-csrf-token': consA1.csrfToken },
      payload: {
        dealId,
        type: 'CALL',
        content: 'Cliente aprovou proposta de R$ 1.200,00 e pediu fechamento.',
      },
    });
    expect(intRes.statusCode).toBe(201);

    // 5. Fechar como Ganho
    const moveWon = await app.inject({
      method: 'POST',
      url: `/api/v1/deals/${dealId}/move`,
      headers: { cookie: consA1.cookieHeader, 'x-csrf-token': consA1.csrfToken },
      payload: { toStageId: stgGanhoId },
    });
    expect(moveWon.statusCode).toBe(200);
    expect(moveWon.json().data.stageType).toBe('WON');
    expect(moveWon.json().data.closedAt).toBeTruthy();

    // 6. Verificar detalhe, historico e somatorio no Kanban (simulando reload)
    const detailRes = await app.inject({
      method: 'GET',
      url: `/api/v1/deals/${dealId}`,
      headers: { cookie: consA1.cookieHeader },
    });
    expect(detailRes.statusCode).toBe(200);
    expect(detailRes.json().data.history.length).toBe(3); // CREATED + Proposta + Ganho
    expect(detailRes.json().data.interactions.length).toBe(1);

    const kanbanRes = await app.inject({
      method: 'GET',
      url: '/api/v1/deals?view=kanban',
      headers: { cookie: consA1.cookieHeader },
    });
    expect(kanbanRes.statusCode).toBe(200);
    const wonCol = kanbanRes
      .json()
      .data.columns.find((c: { stage: { id: string } }) => c.stage.id === stgGanhoId);
    expect(wonCol.count).toBe(1);
    expect(wonCol.totalAmountCents).toBe(120000);
  });

  it('exige motivo na perda, preserva historico ao reabrir (D5) e rejeita valor negativo ou etapa de outra org', async () => {
    const custRes = await app.inject({
      method: 'POST',
      url: '/api/v1/customers',
      headers: { cookie: consA1.cookieHeader, 'x-csrf-token': consA1.csrfToken },
      payload: { name: 'Cliente Reabertura' },
    });
    const customerId = custRes.json().data.id;

    // Valor negativo -> 422
    const negRes = await app.inject({
      method: 'POST',
      url: '/api/v1/deals',
      headers: { cookie: consA1.cookieHeader, 'x-csrf-token': consA1.csrfToken },
      payload: {
        customerId,
        stageId: stgNovoId,
        title: 'Negativo',
        amountCents: -50,
      },
    });
    expect(negRes.statusCode).toBe(422);

    // Etapa de outra organizacao -> 422
    const crossStageRes = await app.inject({
      method: 'POST',
      url: '/api/v1/deals',
      headers: { cookie: consA1.cookieHeader, 'x-csrf-token': consA1.csrfToken },
      payload: {
        customerId,
        stageId: stgOrgBId,
        title: 'Cross Stage',
        amountCents: 10000,
      },
    });
    expect(crossStageRes.statusCode).toBe(422);

    // Cria negocio valido
    const dealRes = await app.inject({
      method: 'POST',
      url: '/api/v1/deals',
      headers: { cookie: consA1.cookieHeader, 'x-csrf-token': consA1.csrfToken },
      payload: {
        customerId,
        stageId: stgNovoId,
        title: 'Negocio Teste Perda e Reabertura',
        amountCents: 80000,
      },
    });
    const dealId = dealRes.json().data.id;

    // Mover para Perdido SEM motivo -> 422 LOSS_REASON_REQUIRED
    const lostWithoutReason = await app.inject({
      method: 'POST',
      url: `/api/v1/deals/${dealId}/move`,
      headers: { cookie: consA1.cookieHeader, 'x-csrf-token': consA1.csrfToken },
      payload: { toStageId: stgPerdidoId },
    });
    expect(lostWithoutReason.statusCode).toBe(422);
    expect(lostWithoutReason.json().error.code).toBe('LOSS_REASON_REQUIRED');

    // Mover para Perdido COM motivo -> 200
    const lostOk = await app.inject({
      method: 'POST',
      url: `/api/v1/deals/${dealId}/move`,
      headers: { cookie: consA1.cookieHeader, 'x-csrf-token': consA1.csrfToken },
      payload: { toStageId: stgPerdidoId, lossReason: 'Escolheu concorrente por prazo.' },
    });
    expect(lostOk.statusCode).toBe(200);
    expect(lostOk.json().data.closedAt).toBeTruthy();
    expect(lostOk.json().data.lossReason).toBe('Escolheu concorrente por prazo.');

    // Reabrir movendo de volta para Proposta (OPEN) -> limpa closedAt e lossReason mantendo historico
    const reopenOk = await app.inject({
      method: 'POST',
      url: `/api/v1/deals/${dealId}/move`,
      headers: { cookie: consA1.cookieHeader, 'x-csrf-token': consA1.csrfToken },
      payload: { toStageId: stgPropostaId, note: 'Cliente retomou contato.' },
    });
    expect(reopenOk.statusCode).toBe(200);
    expect(reopenOk.json().data.closedAt).toBeNull();
    expect(reopenOk.json().data.lossReason).toBeNull();

    const hist = await app.inject({
      method: 'GET',
      url: `/api/v1/deals/${dealId}/history`,
      headers: { cookie: consA1.cookieHeader },
    });
    const types = hist.json().data.map((h: { eventType: string }) => h.eventType);
    expect(types).toEqual(['REOPENED', 'STAGE_CHANGED', 'CREATED']);

    // Outro consultor e outra organizacao NAO acessam nem movem o negocio -> 404
    const cons2Move = await app.inject({
      method: 'POST',
      url: `/api/v1/deals/${dealId}/move`,
      headers: { cookie: consA2.cookieHeader, 'x-csrf-token': consA2.csrfToken },
      payload: { toStageId: stgGanhoId },
    });
    expect(cons2Move.statusCode).toBe(404);

    const orgBRead = await app.inject({
      method: 'GET',
      url: `/api/v1/deals/${dealId}`,
      headers: { cookie: adminB.cookieHeader },
    });
    expect(orgBRead.statusCode).toBe(404);
  });
});
