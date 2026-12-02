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

describe('Clientes — CRUD, duplicidade D2, arquivamento, transferencia e isolamento (T02.1)', () => {
  let ctx: TestDbContext;
  let app: FastifyInstance;
  let adminA: ActorSession;
  let managerA: ActorSession;
  let consA1: ActorSession;
  let consA2: ActorSession;
  let consOtherTeamA: ActorSession;
  let adminB: ActorSession;
  let stageOpenAId: string;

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
    ctx = await createTestDb('customers-suite');
    const pw = 'SenhaTeste2026!';
    const pwHash = await hashPassword(pw);

    const orgA = await ctx.prisma.organization.create({
      data: { name: 'Org Alfa', slug: 'org-alfa' },
    });
    const orgB = await ctx.prisma.organization.create({
      data: { name: 'Org Beta', slug: 'org-beta' },
    });

    const stageA = await ctx.prisma.pipelineStage.create({
      data: {
        organizationId: orgA.id,
        name: 'Novo lead',
        position: 0,
        color: '#8B5CF6',
        type: 'OPEN',
        isDefault: true,
      },
    });
    stageOpenAId = stageA.id;

    await ctx.prisma.user.create({
      data: {
        organizationId: orgA.id,
        name: 'Admin Alfa',
        email: 'admin@alfa.demo',
        passwordHash: pwHash,
        role: 'ADMIN',
      },
    });
    const mgrA = await ctx.prisma.user.create({
      data: {
        organizationId: orgA.id,
        name: 'Gerente Equipe 1',
        email: 'gerente1@alfa.demo',
        passwordHash: pwHash,
        role: 'MANAGER',
      },
    });
    const mgrOtherA = await ctx.prisma.user.create({
      data: {
        organizationId: orgA.id,
        name: 'Gerente Equipe 2',
        email: 'gerente2@alfa.demo',
        passwordHash: pwHash,
        role: 'MANAGER',
      },
    });
    await ctx.prisma.user.createMany({
      data: [
        {
          organizationId: orgA.id,
          managerId: mgrA.id,
          name: 'Consultor 1',
          email: 'cons1@alfa.demo',
          passwordHash: pwHash,
          role: 'CONSULTANT',
        },
        {
          organizationId: orgA.id,
          managerId: mgrA.id,
          name: 'Consultor 2',
          email: 'cons2@alfa.demo',
          passwordHash: pwHash,
          role: 'CONSULTANT',
        },
        {
          organizationId: orgA.id,
          managerId: mgrOtherA.id,
          name: 'Consultor Outra Equipe',
          email: 'cons3@alfa.demo',
          passwordHash: pwHash,
          role: 'CONSULTANT',
        },
        {
          organizationId: orgB.id,
          name: 'Admin Beta',
          email: 'admin@beta.demo',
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

    adminA = await loginAs('admin@alfa.demo', pw);
    managerA = await loginAs('gerente1@alfa.demo', pw);
    consA1 = await loginAs('cons1@alfa.demo', pw);
    consA2 = await loginAs('cons2@alfa.demo', pw);
    consOtherTeamA = await loginAs('cons3@alfa.demo', pw);
    adminB = await loginAs('admin@beta.demo', pw);
  });

  afterAll(async () => {
    await app.close();
    await ctx.cleanup();
  });

  it('cria, busca, filtra e bloqueia duplicidade de email ativo (D2), alertando telefone duplicado', async () => {
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/v1/customers',
      headers: { cookie: consA1.cookieHeader, 'x-csrf-token': consA1.csrfToken },
      payload: {
        name: 'Joana Oliveira',
        companyName: 'Loja Centro',
        email: 'Joana@Centro.Demo',
        phone: '(81) 99999-1234',
        classification: 'PROSPECT',
      },
    });
    expect(createRes.statusCode).toBe(201);
    const customerId = createRes.json().data.id;
    expect(createRes.json().data.email).toBe('joana@centro.demo');

    // Mesmo email em cliente ativo da mesma org -> 409 CONFLICT
    const dupEmailRes = await app.inject({
      method: 'POST',
      url: '/api/v1/customers',
      headers: { cookie: adminA.cookieHeader, 'x-csrf-token': adminA.csrfToken },
      payload: {
        name: 'Outro Nome',
        email: 'joana@centro.demo',
        ownerId: consA1.userId,
      },
    });
    expect(dupEmailRes.statusCode).toBe(409);

    // Mesmo telefone com email distinto -> 201 com aviso nao bloqueante
    const dupPhoneRes = await app.inject({
      method: 'POST',
      url: '/api/v1/customers',
      headers: { cookie: consA1.cookieHeader, 'x-csrf-token': consA1.csrfToken },
      payload: {
        name: 'Joana Filial',
        email: 'filial@centro.demo',
        phone: '81999991234',
      },
    });
    expect(dupPhoneRes.statusCode).toBe(201);
    expect(dupPhoneRes.json().warnings?.length).toBe(1);

    // Busca e filtro por classificacao
    const listRes = await app.inject({
      method: 'GET',
      url: '/api/v1/customers?search=Joana&classification=PROSPECT',
      headers: { cookie: consA1.cookieHeader },
    });
    expect(listRes.statusCode).toBe(200);
    expect(listRes.json().data.map((c: { id: string }) => c.id)).toEqual([customerId]);
  });

  it('isola rigorosamente clientes entre organizacoes, entre consultores e entre equipes', async () => {
    const cOtherTeamRes = await app.inject({
      method: 'POST',
      url: '/api/v1/customers',
      headers: { cookie: consOtherTeamA.cookieHeader, 'x-csrf-token': consOtherTeamA.csrfToken },
      payload: { name: 'Cliente Equipe 2', email: 'eq2@alfa.demo' },
    });
    expect(cOtherTeamRes.statusCode).toBe(201);
    const otherTeamCustomerId = cOtherTeamRes.json().data.id;

    // Consultor 1 nao ve cliente da Equipe 2 -> 404
    const consRead = await app.inject({
      method: 'GET',
      url: `/api/v1/customers/${otherTeamCustomerId}`,
      headers: { cookie: consA1.cookieHeader },
    });
    expect(consRead.statusCode).toBe(404);

    // Gerente Equipe 1 nao ve cliente de consultor da Equipe 2 -> 404
    const mgrRead = await app.inject({
      method: 'GET',
      url: `/api/v1/customers/${otherTeamCustomerId}`,
      headers: { cookie: managerA.cookieHeader },
    });
    expect(mgrRead.statusCode).toBe(404);

    // Admin Org B (outra organizacao) nao le nem edita cliente da Org A -> 404
    const crossOrgRead = await app.inject({
      method: 'GET',
      url: `/api/v1/customers/${otherTeamCustomerId}`,
      headers: { cookie: adminB.cookieHeader },
    });
    expect(crossOrgRead.statusCode).toBe(404);

    const crossOrgPatch = await app.inject({
      method: 'PATCH',
      url: `/api/v1/customers/${otherTeamCustomerId}`,
      headers: { cookie: adminB.cookieHeader, 'x-csrf-token': adminB.csrfToken },
      payload: { name: 'Tentativa Invasao' },
    });
    expect(crossOrgPatch.statusCode).toBe(404);

    // Consultor tentando atribuir cliente a outro consultor -> 403
    const consAssignOther = await app.inject({
      method: 'POST',
      url: '/api/v1/customers',
      headers: { cookie: consA1.cookieHeader, 'x-csrf-token': consA1.csrfToken },
      payload: { name: 'Tentativa Atribuicao', ownerId: consA2.userId },
    });
    expect(consAssignOther.statusCode).toBe(403);
  });

  it('transfere cliente e negocios abertos preservando historico e bloqueia transferencia por consultor', async () => {
    const createCust = await app.inject({
      method: 'POST',
      url: '/api/v1/customers',
      headers: { cookie: consA1.cookieHeader, 'x-csrf-token': consA1.csrfToken },
      payload: { name: 'Cliente Transferencia', email: 'transfer@alfa.demo' },
    });
    const custId = createCust.json().data.id;

    // Cria interacao e negocio aberto vinculados ao cliente
    const createInt = await app.inject({
      method: 'POST',
      url: `/api/v1/customers/${custId}/interactions`,
      headers: { cookie: consA1.cookieHeader, 'x-csrf-token': consA1.csrfToken },
      payload: { type: 'CALL', content: 'Primeiro contato realizado.' },
    });
    expect(createInt.statusCode).toBe(201);

    const createDeal = await app.inject({
      method: 'POST',
      url: '/api/v1/deals',
      headers: { cookie: consA1.cookieHeader, 'x-csrf-token': consA1.csrfToken },
      payload: {
        customerId: custId,
        stageId: stageOpenAId,
        title: 'Negocio Transferido',
        amountCents: 250000,
      },
    });
    expect(createDeal.statusCode).toBe(201);
    const dealId = createDeal.json().data.id;

    // Consultor nao pode transferir -> 403
    const consTransfer = await app.inject({
      method: 'POST',
      url: `/api/v1/customers/${custId}/transfer`,
      headers: { cookie: consA1.cookieHeader, 'x-csrf-token': consA1.csrfToken },
      payload: { newOwnerId: consA2.userId },
    });
    expect(consTransfer.statusCode).toBe(403);

    // Gerente da equipe transfere de consA1 -> consA2
    const mgrTransfer = await app.inject({
      method: 'POST',
      url: `/api/v1/customers/${custId}/transfer`,
      headers: { cookie: managerA.cookieHeader, 'x-csrf-token': managerA.csrfToken },
      payload: {
        newOwnerId: consA2.userId,
        transferOpenDeals: true,
        note: 'Redistribuicao de carteira na equipe.',
      },
    });
    expect(mgrTransfer.statusCode).toBe(200);
    expect(mgrTransfer.json().data.ownerId).toBe(consA2.userId);
    expect(mgrTransfer.json().meta.transferredDealsCount).toBe(1);

    // ConsA2 agora enxerga o cliente, a interacao anterior intacta e o historico do negocio!
    const detailA2 = await app.inject({
      method: 'GET',
      url: `/api/v1/customers/${custId}`,
      headers: { cookie: consA2.cookieHeader },
    });
    expect(detailA2.statusCode).toBe(200);
    expect(detailA2.json().data.recentInteractions.length).toBe(1);
    expect(detailA2.json().data.recentInteractions[0].content).toBe('Primeiro contato realizado.');

    const dealHist = await app.inject({
      method: 'GET',
      url: `/api/v1/deals/${dealId}/history`,
      headers: { cookie: consA2.cookieHeader },
    });
    expect(dealHist.statusCode).toBe(200);
    const events = dealHist.json().data.map((h: { eventType: string }) => h.eventType);
    expect(events).toContain('CREATED');
    expect(events).toContain('OWNER_CHANGED');

    // ConsA1 perdeu acesso apos transferencia -> 404
    const detailA1 = await app.inject({
      method: 'GET',
      url: `/api/v1/customers/${custId}`,
      headers: { cookie: consA1.cookieHeader },
    });
    expect(detailA1.statusCode).toBe(404);
  });

  it('arquiva logicamente cliente preservando historico e valida conflito ao restaurar', async () => {
    const res1 = await app.inject({
      method: 'POST',
      url: '/api/v1/customers',
      headers: { cookie: adminA.cookieHeader, 'x-csrf-token': adminA.csrfToken },
      payload: { name: 'Cliente Arquivavel', email: 'arq@alfa.demo' },
    });
    const id1 = res1.json().data.id;

    const archRes = await app.inject({
      method: 'POST',
      url: `/api/v1/customers/${id1}/archive`,
      headers: { cookie: adminA.cookieHeader, 'x-csrf-token': adminA.csrfToken },
    });
    expect(archRes.statusCode).toBe(200);
    expect(archRes.json().data.archivedAt).toBeTruthy();

    // Outro cliente ativo ocupa o mesmo email
    const res2 = await app.inject({
      method: 'POST',
      url: '/api/v1/customers',
      headers: { cookie: adminA.cookieHeader, 'x-csrf-token': adminA.csrfToken },
      payload: { name: 'Novo Ocupante', email: 'arq@alfa.demo' },
    });
    expect(res2.statusCode).toBe(201);

    // Restaurar o primeiro agora gera 409 CONFLICT
    const restoreConflict = await app.inject({
      method: 'POST',
      url: `/api/v1/customers/${id1}/restore`,
      headers: { cookie: adminA.cookieHeader, 'x-csrf-token': adminA.csrfToken },
    });
    expect(restoreConflict.statusCode).toBe(409);
  });
});
