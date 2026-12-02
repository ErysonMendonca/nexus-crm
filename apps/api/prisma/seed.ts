import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { createConfiguredPrismaClient } from '../src/plugins/prisma.js';
import { hashPassword } from '../src/shared/password.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const DEFAULT_STAGES = [
  { key: 'novo_lead', name: 'Novo lead', position: 0, color: '#8B5CF6', type: 'OPEN', isDefault: true },
  { key: 'contato', name: 'Contato', position: 1, color: '#06B6D4', type: 'OPEN', isDefault: false },
  { key: 'qualificado', name: 'Qualificado', position: 2, color: '#3B82F6', type: 'OPEN', isDefault: false },
  { key: 'proposta', name: 'Proposta', position: 3, color: '#F59E0B', type: 'OPEN', isDefault: false },
  { key: 'negociacao', name: 'Negociacao', position: 4, color: '#EC4899', type: 'OPEN', isDefault: false },
  { key: 'ganho', name: 'Ganho', position: 5, color: '#22C55E', type: 'WON', isDefault: false },
  { key: 'perdido', name: 'Perdido', position: 6, color: '#EF4444', type: 'LOST', isDefault: false },
] as const;

async function main(): Promise<void> {
  const prisma = await createConfiguredPrismaClient(process.env.DATABASE_URL);
  const demoPasswordHash = await hashPassword('NexusDemo2026!');

  try {
    // 1. Organizacao Principal Ficticia: Horizonte Solucoes Comerciais Ltda
    const orgHorizonte = await prisma.organization.upsert({
      where: { slug: 'horizonte-demo' },
      update: { name: 'Horizonte Solucoes Comerciais Ltda', timezone: 'America/Recife' },
      create: {
        id: 'org_horizonte_demo',
        name: 'Horizonte Solucoes Comerciais Ltda',
        slug: 'horizonte-demo',
        timezone: 'America/Recife',
        currency: 'BRL',
      },
    });

    // 2. Organizacao Secundaria Ficticia (isolamento multi-tenant): Vertice Servicos Digitais Ltda
    const orgVertice = await prisma.organization.upsert({
      where: { slug: 'vertice-demo' },
      update: { name: 'Vertice Servicos Digitais Ltda', timezone: 'America/Recife' },
      create: {
        id: 'org_vertice_demo',
        name: 'Vertice Servicos Digitais Ltda',
        slug: 'vertice-demo',
        timezone: 'America/Recife',
        currency: 'BRL',
      },
    });

    // Etapas do funil para ambas organizacoes
    const stageMap: Record<string, string> = {};
    for (const org of [orgHorizonte, orgVertice]) {
      const prefix = org.slug === 'horizonte-demo' ? 'hor' : 'ver';
      for (const stage of DEFAULT_STAGES) {
        const id = `stg_${prefix}_${stage.key}`;
        await prisma.pipelineStage.upsert({
          where: { id },
          update: {
            name: stage.name,
            position: stage.position,
            color: stage.color,
            type: stage.type,
            isDefault: stage.isDefault,
          },
          create: {
            id,
            organizationId: org.id,
            name: stage.name,
            position: stage.position,
            color: stage.color,
            type: stage.type,
            isDefault: stage.isDefault,
          },
        });
        stageMap[`${prefix}_${stage.key}`] = id;
      }
    }

    // Usuarios Horizonte (Admin, 2 Gerentes, 4 Consultores ativos + 1 inativo)
    const usersHorizonte = [
      {
        id: 'usr_hor_admin',
        name: 'Marina Vasconcelos',
        email: 'admin@horizonte.demo',
        role: 'ADMIN',
        managerId: null,
        active: true,
      },
      {
        id: 'usr_hor_mgr_norte',
        name: 'Carlos Eduardo Rocha',
        email: 'gerente.norte@horizonte.demo',
        role: 'MANAGER',
        managerId: null,
        active: true,
      },
      {
        id: 'usr_hor_mgr_sul',
        name: 'Fernanda Albuquerque',
        email: 'gerente.sul@horizonte.demo',
        role: 'MANAGER',
        managerId: null,
        active: true,
      },
      {
        id: 'usr_hor_cons_1',
        name: 'Camila Silva',
        email: 'camila.silva@horizonte.demo',
        role: 'CONSULTANT',
        managerId: 'usr_hor_mgr_norte',
        active: true,
      },
      {
        id: 'usr_hor_cons_2',
        name: 'Rafael Costa',
        email: 'rafael.costa@horizonte.demo',
        role: 'CONSULTANT',
        managerId: 'usr_hor_mgr_norte',
        active: true,
      },
      {
        id: 'usr_hor_cons_3',
        name: 'Juliana Mendes',
        email: 'juliana.mendes@horizonte.demo',
        role: 'CONSULTANT',
        managerId: 'usr_hor_mgr_sul',
        active: true,
      },
      {
        id: 'usr_hor_cons_4',
        name: 'Bruno Oliveira',
        email: 'bruno.oliveira@horizonte.demo',
        role: 'CONSULTANT',
        managerId: 'usr_hor_mgr_sul',
        active: true,
      },
      {
        id: 'usr_hor_inativo',
        name: 'Diego Ferreira (Inativo)',
        email: 'inativo@horizonte.demo',
        role: 'CONSULTANT',
        managerId: 'usr_hor_mgr_norte',
        active: false,
      },
    ];

    for (const u of usersHorizonte) {
      await prisma.user.upsert({
        where: { id: u.id },
        update: {
          name: u.name,
          role: u.role,
          managerId: u.managerId,
          active: u.active,
        },
        create: {
          id: u.id,
          organizationId: orgHorizonte.id,
          name: u.name,
          email: u.email,
          passwordHash: demoPasswordHash,
          role: u.role,
          managerId: u.managerId,
          active: u.active,
          themePreference: 'dark',
        },
      });
    }

    // Usuarios Vertice (Org 2)
    const usersVertice = [
      {
        id: 'usr_ver_admin',
        name: 'Henrique Tavares',
        email: 'admin@vertice.demo',
        role: 'ADMIN',
        managerId: null,
        active: true,
      },
      {
        id: 'usr_ver_cons_1',
        name: 'Lucas Almeida',
        email: 'lucas.almeida@vertice.demo',
        role: 'CONSULTANT',
        managerId: null,
        active: true,
      },
    ];

    for (const u of usersVertice) {
      await prisma.user.upsert({
        where: { id: u.id },
        update: { name: u.name, role: u.role, active: u.active },
        create: {
          id: u.id,
          organizationId: orgVertice.id,
          name: u.name,
          email: u.email,
          passwordHash: demoPasswordHash,
          role: u.role,
          managerId: u.managerId,
          active: u.active,
          themePreference: 'dark',
        },
      });
    }

    // Clientes ficticios Horizonte
    const now = new Date();
    const daysAgo = (days: number) => new Date(now.getTime() - days * 86400 * 1000);
    const daysAhead = (days: number) => new Date(now.getTime() + days * 86400 * 1000);
    const monthStartUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 3, 5, 0));
    const inCurrentMonthAgo = (days: number, fallbackHourOffset: number) => {
      const candidate = daysAgo(days);
      if (candidate >= monthStartUtc && candidate <= now) return candidate;
      const clamped = new Date(monthStartUtc.getTime() + fallbackHourOffset * 3600 * 1000);
      return clamped <= now ? clamped : new Date(now.getTime() - 60 * 1000);
    };

    const customersHorizonte = [
      {
        id: 'cus_hor_01',
        ownerId: 'usr_hor_cons_1',
        name: 'Beatriz Nogueira',
        companyName: 'Padaria Boa Massa Ltda',
        email: 'beatriz@boamassa.exemplo',
        phone: '(81) 99111-1001',
        classification: 'ACTIVE',
        notes: 'Interessada em pacote anual de gestao de pedidos.',
        archivedAt: null,
      },
      {
        id: 'cus_hor_02',
        ownerId: 'usr_hor_cons_1',
        name: 'Thiago Ribeiro',
        companyName: 'Clinica Sorriso Claro',
        email: 'thiago@sorrisoclaro.exemplo',
        phone: '(81) 99111-1002',
        classification: 'VIP',
        notes: 'Possui 3 unidades; decisao conjunta com diretoria.',
        archivedAt: null,
      },
      {
        id: 'cus_hor_03',
        ownerId: 'usr_hor_cons_2',
        name: 'Patricia Gomes',
        companyName: 'Estudio Arquitetura Traco',
        email: 'patricia@tracoarq.exemplo',
        phone: '(81) 99111-1003',
        classification: 'PROSPECT',
        notes: 'Solicitou demonstracao tecnica na proxima semana.',
        archivedAt: null,
      },
      {
        id: 'cus_hor_04',
        ownerId: 'usr_hor_cons_2',
        name: 'Andre Luiz Martins',
        companyName: 'Distribuidora Nordeste Ficticia',
        email: 'andre@nordestedist.exemplo',
        phone: '(81) 99111-1004',
        classification: 'LEAD',
        notes: 'Lead originado de indicacao comercial.',
        archivedAt: null,
      },
      {
        id: 'cus_hor_05',
        ownerId: 'usr_hor_cons_3',
        name: 'Larissa Peixoto',
        companyName: 'Moda Praia Recife Comercio',
        email: 'larissa@modapraia.exemplo',
        phone: '(81) 99111-1005',
        classification: 'ACTIVE',
        notes: 'Cliente recorrente com potencial de upsell.',
        archivedAt: null,
      },
      {
        id: 'cus_hor_06',
        ownerId: 'usr_hor_cons_4',
        name: 'Eduardo Cavalcanti',
        companyName: 'Oficina Express Auto Center',
        email: 'eduardo@oficinaexpress.exemplo',
        phone: '(81) 99111-1006',
        classification: 'PROSPECT',
        notes: 'Avaliando prazo de implantacao.',
        archivedAt: null,
      },
      {
        id: 'cus_hor_07',
        ownerId: 'usr_hor_cons_1',
        name: 'Marcos Vinicius (Arquivado)',
        companyName: 'Empresa Encerrada Ficticia',
        email: 'marcos.arq@encerrada.exemplo',
        phone: '(81) 99111-1007',
        classification: 'INACTIVE',
        notes: 'Conta arquivada apos encerramento das atividades.',
        archivedAt: daysAgo(20),
      },
    ];

    for (const c of customersHorizonte) {
      await prisma.customer.upsert({
        where: { id: c.id },
        update: {
          name: c.name,
          companyName: c.companyName,
          classification: c.classification,
          notes: c.notes,
          archivedAt: c.archivedAt,
        },
        create: {
          ...c,
          organizationId: orgHorizonte.id,
        },
      });
    }

    // Clientes ficticios Vertice (Org 2)
    await prisma.customer.upsert({
      where: { id: 'cus_ver_01' },
      update: { name: 'Renata Monteiro' },
      create: {
        id: 'cus_ver_01',
        organizationId: orgVertice.id,
        ownerId: 'usr_ver_cons_1',
        name: 'Renata Monteiro',
        companyName: 'Grafica Rapida Sul',
        email: 'renata@graficasul.exemplo',
        phone: '(11) 98888-2001',
        classification: 'ACTIVE',
        notes: 'Cliente ficticio da organizacao Vertice para testes de isolamento.',
      },
    });

    // Oportunidades ficticias Horizonte
    const dealsHorizonte = [
      {
        id: 'dl_hor_01',
        customerId: 'cus_hor_01',
        ownerId: 'usr_hor_cons_1',
        stageId: stageMap['hor_ganho']!,
        title: 'Implantacao CRM Padaria Boa Massa',
        amountCents: 350000,
        priority: 'HIGH',
        expectedCloseAt: inCurrentMonthAgo(5, 8),
        closedAt: inCurrentMonthAgo(4, 10),
        lossReason: null,
      },
      {
        id: 'dl_hor_02',
        customerId: 'cus_hor_02',
        ownerId: 'usr_hor_cons_1',
        stageId: stageMap['hor_negociacao']!,
        title: 'Expansao 3 Unidades Clinica Sorriso',
        amountCents: 680000,
        priority: 'URGENT',
        expectedCloseAt: daysAhead(7),
        closedAt: null,
        lossReason: null,
      },
      {
        id: 'dl_hor_03',
        customerId: 'cus_hor_03',
        ownerId: 'usr_hor_cons_2',
        stageId: stageMap['hor_proposta']!,
        title: 'Licenca Anual Estudio Traco',
        amountCents: 240000,
        priority: 'MEDIUM',
        expectedCloseAt: daysAhead(12),
        closedAt: null,
        lossReason: null,
      },
      {
        id: 'dl_hor_04',
        customerId: 'cus_hor_04',
        ownerId: 'usr_hor_cons_2',
        stageId: stageMap['hor_perdido']!,
        title: 'Pacote Distribuidora Nordeste',
        amountCents: 420000,
        priority: 'MEDIUM',
        expectedCloseAt: inCurrentMonthAgo(10, 4),
        closedAt: inCurrentMonthAgo(8, 6),
        lossReason: 'Projeto adiado por restricao orcamentaria no trimestre.',
      },
      {
        id: 'dl_hor_05',
        customerId: 'cus_hor_05',
        ownerId: 'usr_hor_cons_3',
        stageId: stageMap['hor_ganho']!,
        title: 'Plano Profissional Moda Praia',
        amountCents: 490000,
        priority: 'HIGH',
        expectedCloseAt: inCurrentMonthAgo(2, 16),
        closedAt: inCurrentMonthAgo(2, 18),
        lossReason: null,
      },
      {
        id: 'dl_hor_06',
        customerId: 'cus_hor_06',
        ownerId: 'usr_hor_cons_4',
        stageId: stageMap['hor_qualificado']!,
        title: 'Automacao Comercial Oficina Express',
        amountCents: 185000,
        priority: 'LOW',
        expectedCloseAt: daysAhead(18),
        closedAt: null,
        lossReason: null,
      },
    ];

    for (const d of dealsHorizonte) {
      await prisma.deal.upsert({
        where: { id: d.id },
        update: {
          title: d.title,
          amountCents: d.amountCents,
          stageId: d.stageId,
          closedAt: d.closedAt,
          lossReason: d.lossReason,
        },
        create: {
          ...d,
          organizationId: orgHorizonte.id,
        },
      });

      await prisma.dealHistory.upsert({
        where: { id: `dh_${d.id}_created` },
        update: {},
        create: {
          id: `dh_${d.id}_created`,
          organizationId: orgHorizonte.id,
          dealId: d.id,
          actorId: d.ownerId,
          eventType: 'CREATED',
          toStageId: d.stageId,
          note: 'Oportunidade criada no ambiente de demonstracao.',
        },
      });
    }

    // Oportunidade ficticia Vertice (Org 2)
    await prisma.deal.upsert({
      where: { id: 'dl_ver_01' },
      update: { title: 'Contrato Anual Grafica Sul' },
      create: {
        id: 'dl_ver_01',
        organizationId: orgVertice.id,
        customerId: 'cus_ver_01',
        ownerId: 'usr_ver_cons_1',
        stageId: stageMap['ver_proposta']!,
        title: 'Contrato Anual Grafica Sul',
        amountCents: 510000,
        priority: 'HIGH',
        expectedCloseAt: daysAhead(10),
      },
    });

    // Interacoes ficticias
    await prisma.interaction.upsert({
      where: { id: 'int_hor_01' },
      update: {},
      create: {
        id: 'int_hor_01',
        organizationId: orgHorizonte.id,
        customerId: 'cus_hor_02',
        dealId: 'dl_hor_02',
        authorId: 'usr_hor_cons_1',
        type: 'MEETING',
        content: 'Reuniao de alinhamento sobre implantacao nas 3 clinicas. Proposta final aprovada pelo financeiro.',
        occurredAt: daysAgo(1),
      },
    });

    await prisma.interaction.upsert({
      where: { id: 'int_hor_02' },
      update: {},
      create: {
        id: 'int_hor_02',
        organizationId: orgHorizonte.id,
        customerId: 'cus_hor_03',
        dealId: 'dl_hor_03',
        authorId: 'usr_hor_cons_2',
        type: 'CALL',
        content: 'Ligacao de acompanhamento: cliente validando cronograma interno de treinamento.',
        occurredAt: daysAgo(2),
      },
    });

    // Tarefas ficticias (pendente futura, vencida, concluida)
    await prisma.task.upsert({
      where: { id: 'tsk_hor_01' },
      update: {},
      create: {
        id: 'tsk_hor_01',
        organizationId: orgHorizonte.id,
        assigneeId: 'usr_hor_cons_1',
        createdById: 'usr_hor_mgr_norte',
        customerId: 'cus_hor_02',
        dealId: 'dl_hor_02',
        title: 'Enviar contrato revisado para assinatura',
        description: 'Confirmar condicoes de pagamento com diretoria.',
        type: 'FOLLOW_UP',
        dueAt: daysAhead(2),
        priority: 'URGENT',
        status: 'PENDING',
      },
    });

    await prisma.task.upsert({
      where: { id: 'tsk_hor_02' },
      update: {},
      create: {
        id: 'tsk_hor_02',
        organizationId: orgHorizonte.id,
        assigneeId: 'usr_hor_cons_2',
        createdById: 'usr_hor_cons_2',
        customerId: 'cus_hor_03',
        dealId: 'dl_hor_03',
        title: 'Retornar ligacao sobre duvidas da proposta',
        type: 'TASK',
        dueAt: daysAgo(2),
        priority: 'HIGH',
        status: 'PENDING',
      },
    });

    await prisma.task.upsert({
      where: { id: 'tsk_hor_03' },
      update: {},
      create: {
        id: 'tsk_hor_03',
        organizationId: orgHorizonte.id,
        assigneeId: 'usr_hor_cons_3',
        createdById: 'usr_hor_cons_3',
        customerId: 'cus_hor_05',
        dealId: 'dl_hor_05',
        title: 'Confirmar onboarding pos-venda',
        type: 'MEETING',
        dueAt: daysAgo(1),
        priority: 'MEDIUM',
        status: 'COMPLETED',
        completedAt: daysAgo(1),
      },
    });

    // Metas do mes vigente (Horizonte)
    const periodStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 3, 0, 0));
    const periodEnd = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 2, 59, 59, 999),
    );

    const goalsHorizonte = [
      {
        id: 'gol_hor_org',
        scope: 'ORGANIZATION',
        userId: null,
        managerId: null,
        targetCents: 2000000,
      },
      {
        id: 'gol_hor_team_norte',
        scope: 'TEAM',
        userId: null,
        managerId: 'usr_hor_mgr_norte',
        targetCents: 1100000,
      },
      {
        id: 'gol_hor_team_sul',
        scope: 'TEAM',
        userId: null,
        managerId: 'usr_hor_mgr_sul',
        targetCents: 900000,
      },
      {
        id: 'gol_hor_cons_1',
        scope: 'INDIVIDUAL',
        userId: 'usr_hor_cons_1',
        managerId: null,
        targetCents: 600000,
      },
      {
        id: 'gol_hor_cons_3',
        scope: 'INDIVIDUAL',
        userId: 'usr_hor_cons_3',
        managerId: null,
        targetCents: 500000,
      },
    ];

    for (const g of goalsHorizonte) {
      await prisma.goal.upsert({
        where: { id: g.id },
        update: { targetCents: g.targetCents, periodStart, periodEnd },
        create: {
          ...g,
          organizationId: orgHorizonte.id,
          periodStart,
          periodEnd,
        },
      });
    }

    // Log de auditoria inicial
    await prisma.auditLog.upsert({
      where: { id: 'aud_hor_seed_init' },
      update: {},
      create: {
        id: 'aud_hor_seed_init',
        organizationId: orgHorizonte.id,
        actorId: 'usr_hor_admin',
        entityType: 'ORGANIZATION',
        entityId: orgHorizonte.id,
        action: 'ORGANIZATION_SEEDED',
        metadataJson: JSON.stringify({ environment: 'demo', fictionalDataOnly: true }),
      },
    });

    console.log('Seed ficticio do Nexus CRM concluido com sucesso (Horizonte + Vertice).');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('Erro ao executar seed:', err);
  process.exit(1);
});
