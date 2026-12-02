import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDb, type TestDbContext } from './helpers/test-db.js';
import { hashPassword } from '../src/shared/password.js';

describe('Integridade do banco SQLite e isolamento multi-tenant (T01.3)', () => {
  let ctx: TestDbContext;
  let orgAId: string;
  let orgBId: string;
  let userAId: string;
  let userBId: string;
  let stageAId: string;
  let customerAId: string;
  let customerBId: string;

  beforeAll(async () => {
    ctx = await createTestDb('db-integrity');
    const pwHash = await hashPassword('SenhaTeste123');

    const orgA = await ctx.prisma.organization.create({
      data: { name: 'Org A Ficticia', slug: 'org-a-test' },
    });
    const orgB = await ctx.prisma.organization.create({
      data: { name: 'Org B Ficticia', slug: 'org-b-test' },
    });
    orgAId = orgA.id;
    orgBId = orgB.id;

    const userA = await ctx.prisma.user.create({
      data: {
        organizationId: orgAId,
        name: 'Admin A',
        email: 'admin.a@test.demo',
        passwordHash: pwHash,
        role: 'ADMIN',
      },
    });
    const userB = await ctx.prisma.user.create({
      data: {
        organizationId: orgBId,
        name: 'Admin B',
        email: 'admin.b@test.demo',
        passwordHash: pwHash,
        role: 'ADMIN',
      },
    });
    userAId = userA.id;
    userBId = userB.id;

    const stageA = await ctx.prisma.pipelineStage.create({
      data: {
        organizationId: orgAId,
        name: 'Novo lead',
        position: 0,
        color: '#8B5CF6',
        type: 'OPEN',
        isDefault: true,
      },
    });
    stageAId = stageA.id;

    const customerA = await ctx.prisma.customer.create({
      data: {
        organizationId: orgAId,
        ownerId: userAId,
        name: 'Cliente A',
        email: 'contato@empresa.demo',
      },
    });
    const customerB = await ctx.prisma.customer.create({
      data: {
        organizationId: orgBId,
        ownerId: userBId,
        name: 'Cliente B',
        email: 'contato@empresa.demo',
      },
    });
    customerAId = customerA.id;
    customerBId = customerB.id;
  });

  afterAll(async () => {
    await ctx.cleanup();
  });

  it('bloqueia criacao de oportunidade na Org A vinculada a cliente da Org B via FK composta', async () => {
    await expect(
      ctx.prisma.deal.create({
        data: {
          organizationId: orgAId,
          customerId: customerBId,
          ownerId: userAId,
          stageId: stageAId,
          title: 'Negocio cross-tenant invalido',
          amountCents: 10000,
        },
      }),
    ).rejects.toThrow();
  });

  it('bloqueia vinculo de gerente de outra organizacao via trigger SQLite', async () => {
    const pwHash = await hashPassword('SenhaTeste123');
    await expect(
      ctx.prisma.user.create({
        data: {
          organizationId: orgAId,
          managerId: userBId,
          name: 'Consultor Cross Org',
          email: 'cross@test.demo',
          passwordHash: pwHash,
          role: 'CONSULTANT',
        },
      }),
    ).rejects.toThrow();

    const leaked = await ctx.prisma.user.findUnique({ where: { email: 'cross@test.demo' } });
    expect(leaked).toBeNull();
  });

  it('rejeita valor negativo em deals e meta <= 0 ou periodo invertido em goals', async () => {
    await expect(
      ctx.prisma.deal.create({
        data: {
          organizationId: orgAId,
          customerId: customerAId,
          ownerId: userAId,
          stageId: stageAId,
          title: 'Valor negativo',
          amountCents: -100,
        },
      }),
    ).rejects.toThrow();

    await expect(
      ctx.prisma.goal.create({
        data: {
          organizationId: orgAId,
          scope: 'ORGANIZATION',
          periodStart: new Date('2026-12-01T00:00:00.000Z'),
          periodEnd: new Date('2026-12-31T23:59:59.000Z'),
          targetCents: 0,
        },
      }),
    ).rejects.toThrow();

    await expect(
      ctx.prisma.goal.create({
        data: {
          organizationId: orgAId,
          scope: 'ORGANIZATION',
          periodStart: new Date('2026-12-31T00:00:00.000Z'),
          periodEnd: new Date('2026-12-01T00:00:00.000Z'),
          targetCents: 10000,
        },
      }),
    ).rejects.toThrow();

    expect(await ctx.prisma.deal.count()).toBe(0);
    expect(await ctx.prisma.goal.count()).toBe(0);
  });

  it('bloqueia email duplicado (case-insensitive) entre clientes ativos da mesma org, mas permite apos arquivar', async () => {
    await expect(
      ctx.prisma.customer.create({
        data: {
          organizationId: orgAId,
          ownerId: userAId,
          name: 'Duplicado Ativo',
          email: 'CONTATO@EMPRESA.DEMO',
        },
      }),
    ).rejects.toThrow();

    await ctx.prisma.customer.update({
      where: { id: customerAId },
      data: { archivedAt: new Date() },
    });

    const recreated = await ctx.prisma.customer.create({
      data: {
        organizationId: orgAId,
        ownerId: userAId,
        name: 'Novo Cliente Mesmo Email Apos Arquivamento',
        email: 'contato@empresa.demo',
      },
    });
    expect(recreated.id).toBeTruthy();
  });
});
