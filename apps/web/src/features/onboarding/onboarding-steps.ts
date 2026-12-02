import type { LucideIcon } from 'lucide-react';
import {
  CalendarClock,
  CheckCircle2,
  Columns3,
  FileBarChart2,
  GraduationCap,
  LayoutDashboard,
  MessageSquareText,
  Settings,
  Target,
  Users,
  UsersRound,
} from 'lucide-react';
import type { AuthPermissionsDto, UserRole } from '@nexus/shared';

export interface OnboardingStep {
  id: string;
  route: string;
  routeLabel: string;
  layout: 'modal' | 'floating';
  icon: LucideIcon;
  badge: string;
  title: string;
  description: string;
  checklist: string[];
  roleHint: string;
}

function getRoleOverviewHint(role: UserRole): string {
  switch (role) {
    case 'ADMIN':
      return 'Como Administrador, você tem visão completa da organização, gerencia equipes, etapas do funil, metas e auditoria.';
    case 'MANAGER':
      return 'Como Gerente, você acompanha sua carteira própria e os resultados, clientes e metas dos consultores da sua equipe.';
    default:
      return 'Como Consultor, sua área concentra exclusivamente os clientes, oportunidades, metas e tarefas da sua carteira.';
  }
}

export function buildOnboardingSteps(params: {
  role: UserRole;
  permissions: AuthPermissionsDto;
  firstName: string;
  organizationName: string;
}): OnboardingStep[] {
  const { role, permissions, firstName, organizationName } = params;

  const steps: OnboardingStep[] = [
    {
      id: 'welcome',
      route: '/dashboard',
      routeLabel: 'Boas-vindas',
      layout: 'modal',
      icon: GraduationCap,
      badge: 'Guia inicial • ~2 min',
      title: `Olá, ${firstName}! Bem-vindo ao Nexus CRM`,
      description: `Preparamos um tour guiado passo a passo pela organização ${organizationName} para você dominar o fluxo comercial completo desde o primeiro acesso.`,
      checklist: [
        'Vamos navegar pelas telas reais do sistema sem alterar nenhum dado salvo.',
        'Você pode avançar, voltar, pular para qualquer passo ou pausar quando quiser.',
        'Este guia pode ser reaberto a qualquer momento pelo botão Tutorial no topo.',
      ],
      roleHint: getRoleOverviewHint(role),
    },
    {
      id: 'dashboard',
      route: '/dashboard',
      routeLabel: 'Dashboard',
      layout: 'floating',
      icon: LayoutDashboard,
      badge: 'Visão executiva',
      title: 'Dashboard e indicadores em tempo real',
      description:
        'Acompanhe vendas ganhas, taxa de conversão, pipeline aberto, clientes ativos e andamento da meta calculados diretamente sobre os registros do banco.',
      checklist: [
        'Use os botões de período (Mês atual, Últimos 7/30 dias ou Personalizado) para recalcular cards e gráficos.',
        'A projeção linear sinaliza automaticamente quando o período ainda está em andamento.',
        'Alterne entre tema escuro e tema claro no ícone de sol/lua no cabeçalho superior.',
      ],
      roleHint:
        role === 'CONSULTANT'
          ? 'Os números exibidos refletem apenas os negócios e clientes da sua carteira.'
          : 'Você pode filtrar o Dashboard por consultor específico ou ver o consolidado do seu escopo.',
    },
    {
      id: 'customers',
      route: '/clientes',
      routeLabel: 'Clientes',
      layout: 'floating',
      icon: Users,
      badge: 'Base comercial',
      title: 'Cadastro e carteira de clientes',
      description:
        'Centralize contatos, empresas, classificações (Lead, Prospect, Cliente ativo e VIP) e observações comerciais sem perder histórico.',
      checklist: [
        'Clique em "+ Novo cliente" para cadastrar um contato; o sistema bloqueia e-mail duplicado entre clientes ativos.',
        'Use a busca instantânea e os filtros por classificação, status ou responsável.',
        'Em vez de apagar definitivamente, arquive clientes para preservar oportunidades e interações passadas.',
      ],
      roleHint: permissions.canTransferRecords
        ? 'Você também pode transferir a responsabilidade de clientes entre usuários ativos preservando o histórico.'
        : 'Novos clientes cadastrados por você ficam vinculados automaticamente à sua carteira.',
    },
    {
      id: 'kanban',
      route: '/crm',
      routeLabel: 'CRM / Kanban',
      layout: 'floating',
      icon: Columns3,
      badge: 'Funil de vendas',
      title: 'Oportunidades e quadro Kanban',
      description:
        'Visualize todas as negociações agrupadas por etapa do funil com contagem e soma financeira automática por coluna.',
      checklist: [
        'Clique em "+ Nova oportunidade" para vincular um valor em reais a um cliente.',
        'Arraste cards entre colunas ou use o seletor "Etapa:" dentro de cada card (ideal para teclado e celular).',
        'Ao mover para "Perdido", informe o motivo obrigatório; reabrir um negócio mantém 100% do histórico.',
      ],
      roleHint:
        'Alterne entre as visões Kanban e Lista no canto superior direito conforme sua preferência de trabalho.',
    },
    {
      id: 'interactions',
      route: '/crm',
      routeLabel: 'Interações e Histórico',
      layout: 'floating',
      icon: MessageSquareText,
      badge: 'Rastreabilidade',
      title: 'Interações e histórico imutável',
      description:
        'Cada oportunidade e cada cliente possui uma página de detalhes com linha do tempo cronológica de contatos e transições.',
      checklist: [
        'Clique no título de qualquer card no Kanban (ou em "Ver ficha" em Clientes) para abrir os detalhes.',
        'Registre ligações, reuniões, e-mails, mensagens ou notas vinculadas ao cliente e à negociação.',
        'Toda mudança de etapa ou transferência fica registrada com data, hora e autor.',
      ],
      roleHint:
        'Os horários seguem automaticamente o fuso horário configurado para sua organização.',
    },
    {
      id: 'goals',
      route: '/metas',
      routeLabel: 'Metas',
      layout: 'floating',
      icon: Target,
      badge: 'Desempenho',
      title: 'Metas comerciais e ranking',
      description:
        'Acompanhe o valor realizado, percentual atingido, saldo restante e projeção linear de faturamento junto ao ranking comercial.',
      checklist: [
        'Filtre por período ou escopo (Organização, Equipe e Individual) para comparar metas ativas.',
        'O ranking ordena por vendas ganhas no período, usando conversão e quantidade de ganhos como desempate.',
        'Quando uma oportunidade é fechada como Ganho no Kanban, o progresso da meta atualiza automaticamente.',
      ],
      roleHint: permissions.canManageOrgGoals
        ? 'Como Administrador, você pode criar, editar e arquivar metas de organização, equipe e consultores.'
        : permissions.canManageTeamGoals
          ? 'Como Gerente, você pode definir e ajustar metas para sua equipe e seus consultores.'
          : 'Acompanhe aqui sua meta individual e sua evolução ao longo do mês.',
    },
    {
      id: 'agenda',
      route: '/agenda',
      routeLabel: 'Agenda',
      layout: 'floating',
      icon: CalendarClock,
      badge: 'Produtividade',
      title: 'Agenda, tarefas e calendário',
      description:
        'Organize follow-ups, reuniões e lembretes internos com alertas automáticos de prazo e visão em calendário mensal.',
      checklist: [
        'Clique em "+ Nova tarefa" para agendar um compromisso vinculado a um cliente ou oportunidade.',
        'Tarefas vencidas são destacadas automaticamente em vermelho nos indicadores do topo.',
        'Alterne entre "Lista" e "Calendário" e conclua ou reabra tarefas mantendo o histórico.',
      ],
      roleHint:
        'Suas próximas tarefas pendentes também aparecem resumidas no rodapé do Dashboard.',
    },
    {
      id: 'reports',
      route: '/relatorios',
      routeLabel: 'Relatórios',
      layout: 'floating',
      icon: FileBarChart2,
      badge: 'Análise e CSV',
      title: 'Relatórios conciliados e exportação CSV',
      description:
        'Consulte o desempenho comercial detalhado por consultor e período com totais idênticos aos do Dashboard.',
      checklist: [
        'Combine filtros de período, situação e responsável antes de analisar a tabela.',
        'Clique em "Exportar CSV" para baixar os dados filtrados compatíveis com Excel e Google Sheets.',
        'A exportação aplica proteção automática contra injeção de fórmulas maliciosas em planilhas.',
      ],
      roleHint:
        'Tanto os números na tela quanto o CSV exportado respeitam estritamente o seu perfil de acesso.',
    },
  ];

  if (permissions.canViewTeams) {
    steps.push({
      id: 'teams',
      route: '/equipes',
      routeLabel: 'Equipes',
      layout: 'floating',
      icon: UsersRound,
      badge: 'Gestão comercial',
      title: 'Equipes e redistribuição de carteira',
      description:
        'Gerencie consultores, vínculos com gerentes e redistribuição segura de carteiras sem perder histórico de negociações.',
      checklist: [
        permissions.canManageUsers
          ? 'Cadastre novos usuários, defina perfis e vincule consultores aos seus respectivos gerentes.'
          : 'Acompanhe todos os consultores da sua equipe com indicadores individuais de carteira.',
        'Use a redistribuição em lote para transferir clientes e negócios abertos entre membros ativos.',
        permissions.canManageUsers
          ? 'Desativar um usuário revoga imediatamente todas as sessões ativas dele por segurança.'
          : 'Toda transferência gera registro na trilha de auditoria e no histórico das oportunidades.',
      ],
      roleHint: permissions.canManageUsers
        ? 'Apenas Administradores podem criar contas, alterar papéis e ativar ou desativar usuários.'
        : 'Como Gerente, você visualiza e redistribui carteiras dentro da sua própria equipe.',
    });
  }

  steps.push(
    {
      id: 'settings-audit',
      route: '/configuracoes',
      routeLabel: 'Configurações',
      layout: 'floating',
      icon: Settings,
      badge: 'Personalização e controle',
      title: 'Configurações, funil e auditoria',
      description:
        'Personalize seu perfil, altere sua senha com segurança e acompanhe o histórico auditável de ações críticas do sistema.',
      checklist: [
        'Na aba "Perfil e Segurança", ajuste seu nome de exibição, tema padrão e senha de acesso.',
        permissions.canManagePipelineStages
          ? 'Em "Organização" e "Etapas do Funil", ajuste o fuso horário e personalize ou reordene as colunas do Kanban.'
          : 'Acesse o menu "Auditoria" para acompanhar o histórico de eventos vinculados às suas operações.',
        'Sempre que quiser rever este passo a passo, clique em "Tutorial" no cabeçalho ou no card abaixo.',
      ],
      roleHint: permissions.canViewAllAuditLogs
        ? 'Em Auditoria, você visualiza todos os eventos críticos da organização com filtros por entidade e período.'
        : 'Os registros de auditoria exibem apenas os eventos dentro do seu escopo autorizado.',
    },
    {
      id: 'finish',
      route: '/dashboard',
      routeLabel: 'Conclusão',
      layout: 'modal',
      icon: CheckCircle2,
      badge: 'Tour concluído',
      title: 'Tudo pronto para começar!',
      description:
        'Você já conhece todos os módulos essenciais do Nexus CRM. Experimente agora o fluxo comercial completo na prática:',
      checklist: [
        '1. Cadastre um cliente em "Clientes" e abra uma oportunidade em "CRM / Kanban".',
        '2. Movimente o negócio entre etapas, registre um contato e feche como "Ganho".',
        '3. Volte ao Dashboard para ver KPIs, metas e gráficos atualizados automaticamente.',
      ],
      roleHint:
        'Dica: o botão "Tutorial" permanece disponível no topo da tela caso deseje revisar qualquer etapa depois.',
    },
  );

  return steps;
}
