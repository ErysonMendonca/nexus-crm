import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  CalendarClock,
  Check,
  Columns3,
  GraduationCap,
  History,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  Target,
  Users,
  UsersRound,
} from 'lucide-react';
import { NexusBrand, NexusLogoMark } from '@/components/brand/nexus-logo';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { useAuth } from '@/features/auth/auth-context';
import { useTheme } from '@/hooks/use-theme';
import { cn } from '@/lib/cn';

interface BenefitItem {
  icon: typeof Columns3;
  title: string;
  description: string;
  accentClass: string;
}

interface CrmPlan {
  id: 'essencial' | 'profissional' | 'enterprise';
  name: string;
  tagline: string;
  monthlyPrice: number;
  annualPrice: number;
  highlight?: boolean;
  badge?: string;
  ctaLabel: string;
  features: string[];
}

const BENEFITS: BenefitItem[] = [
  {
    icon: Columns3,
    title: 'Funil Kanban visual e acessível',
    description:
      'Arraste oportunidades entre etapas ou use o seletor acessível em cada card, com contagem e somatório financeiro em BRL atualizados na hora.',
    accentClass: 'bg-brand/15 text-brand',
  },
  {
    icon: BarChart3,
    title: 'Dashboard com indicadores reais',
    description:
      'Acompanhe vendas ganhas, conversão, pipeline aberto, clientes ativos, metas e projeção linear calculados diretamente do banco de dados.',
    accentClass: 'bg-accent/15 text-accent',
  },
  {
    icon: Users,
    title: 'Carteira com histórico imutável',
    description:
      'Centralize clientes, notas, ligações e reuniões sem perder dados ao arquivar ou transferir responsabilidades entre consultores.',
    accentClass: 'bg-success/15 text-success',
  },
  {
    icon: Target,
    title: 'Metas em 3 níveis e ranking',
    description:
      'Defina metas para Organização, Equipes e Consultores com barra de progresso, saldo restante e ranking comercial automático.',
    accentClass: 'bg-warning/15 text-warning',
  },
  {
    icon: CalendarClock,
    title: 'Agenda, calendário e CSV seguro',
    description:
      'Controle follow-ups vencidos em Lista ou Calendário mensal e exporte relatórios conciliados com proteção contra fórmulas maliciosas.',
    accentClass: 'bg-brand/15 text-brand',
  },
  {
    icon: ShieldCheck,
    title: 'Segurança e onboarding guiado',
    description:
      'Isolamento multi-tenant, senhas Argon2id, cookies HttpOnly, CSRF, auditoria completa e tutorial passo a passo para cada novo usuário.',
    accentClass: 'bg-accent/15 text-accent',
  },
];

const PLANS: CrmPlan[] = [
  {
    id: 'essencial',
    name: 'Essencial',
    tagline: 'Para consultores autônomos e operações comerciais iniciantes.',
    monthlyPrice: 79,
    annualPrice: 63,
    ctaLabel: 'Explorar plano Essencial',
    features: [
      'Até 3 usuários ativos na organização',
      'Clientes e oportunidades ilimitados',
      'Funil Kanban + visualização em lista',
      'Agenda, tarefas e calendário mensal',
      'Timeline cronológica de interações',
      'Tutorial interativo de primeiros passos',
    ],
  },
  {
    id: 'profissional',
    name: 'Profissional',
    tagline: 'Para equipes de vendas em crescimento que cobram metas reais.',
    monthlyPrice: 199,
    annualPrice: 159,
    highlight: true,
    badge: 'Mais popular',
    ctaLabel: 'Começar no Profissional',
    features: [
      'Até 15 usuários (Admin, Gerentes e Consultores)',
      'Tudo do plano Essencial incluso',
      'Metas de Organização, Equipe e Consultor + Ranking',
      'Redistribuição de carteira preservando histórico',
      'Relatórios conciliados e exportação CSV segura',
      'Etapas do funil totalmente personalizáveis',
    ],
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    tagline: 'Para múltiplas equipes com governança, auditoria e escala.',
    monthlyPrice: 449,
    annualPrice: 359,
    badge: 'Governança total',
    ctaLabel: 'Conhecer plano Enterprise',
    features: [
      'Usuários e equipes ilimitados',
      'Tudo do plano Profissional incluso',
      'Isolamento multi-tenant em nível de banco e API',
      'Trilha completa de auditoria filtrável por escopo',
      'Configurações dedicadas de fuso e segurança',
      'Onboarding assistido para toda a operação',
    ],
  },
];

const DEMO_PERSONAS = [
  {
    key: 'admin',
    role: 'Administrador',
    name: 'Marina Vasconcelos',
    email: 'admin@horizonte.demo',
    summary: 'Visão global da organização, equipes, etapas do funil, metas e auditoria.',
    icon: ShieldCheck,
  },
  {
    key: 'manager',
    role: 'Gerente',
    name: 'Carlos Eduardo Rocha',
    email: 'gerente.norte@horizonte.demo',
    summary: 'Gestão da própria carteira, equipe Norte, metas coletivas e transferências.',
    icon: UsersRound,
  },
  {
    key: 'consultant',
    role: 'Consultor',
    name: 'Camila Silva',
    email: 'camila.silva@horizonte.demo',
    summary: 'Foco operacional nos próprios clientes, Kanban, agenda e meta individual.',
    icon: GraduationCap,
  },
] as const;

function formatPriceBRL(value: number): string {
  return `R$ ${value.toLocaleString('pt-BR')}`;
}

export function WelcomePage() {
  const { session } = useAuth();
  const { resolvedTheme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('annual');
  const [selectedPlan, setSelectedPlan] = useState<CrmPlan | null>(null);

  const primaryActionTarget = session ? '/dashboard' : '/login?demo=admin';

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-canvas text-ink">
      {/* Navegacao Superior */}
      <header className="sticky top-0 z-30 border-b border-border-subtle bg-surface/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 lg:px-6">
          <Link to="/" className="min-w-0">
            <NexusBrand subtitle="Gestão Comercial" size="sm" />
          </Link>

          <nav aria-label="Seções da página inicial" className="hidden items-center gap-6 md:flex">
            <a href="#beneficios" className="text-sm font-medium text-muted hover:text-ink">
              Benefícios
            </a>
            <a href="#planos" className="text-sm font-medium text-muted hover:text-ink">
              Planos
            </a>
            <a href="#demo" className="text-sm font-medium text-muted hover:text-ink">
              Demonstração
            </a>
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <Button
              variant="outline"
              size="icon"
              onClick={toggleTheme}
              aria-label={resolvedTheme === 'dark' ? 'Ativar tema claro' : 'Ativar tema escuro'}
              title={resolvedTheme === 'dark' ? 'Ativar tema claro' : 'Ativar tema escuro'}
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="h-4 w-4 text-warning" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4 text-brand" aria-hidden="true" />
              )}
            </Button>

            {session ? (
              <Link to="/dashboard">
                <Button size="sm">
                  Abrir Dashboard
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
            ) : (
              <>
                <Link to="/login">
                  <Button variant="outline" size="sm">
                    Entrar
                  </Button>
                </Link>
                <Link to="/login?demo=admin" className="hidden sm:inline-flex">
                  <Button size="sm">
                    Testar grátis
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main>
        {/* Hero de Recepcao */}
        <section className="relative overflow-hidden border-b border-border-subtle">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 -z-0 h-96 bg-[radial-gradient(ellipse_at_top,rgba(139,92,246,0.18),rgba(6,182,212,0.06)_45%,transparent_72%)]"
          />
          <div className="relative z-10 mx-auto max-w-6xl px-4 py-14 sm:py-20 lg:px-6">
            <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
              <NexusLogoMark size="xl" animated className="mb-6" />

              <Badge variant="primary" className="mb-4 px-3 py-1 text-xs">
                <Sparkles className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                Bem-vindo ao Nexus CRM • Gestão comercial inteligente
              </Badge>

              <h1 className="text-3xl font-bold tracking-tight text-ink sm:text-5xl">
                Transforme leads em vendas previsíveis em um{' '}
                <span className="bg-gradient-to-r from-brand via-indigo-400 to-accent bg-clip-text text-transparent">
                  CRM moderno e seguro
                </span>
              </h1>

              <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted sm:text-lg">
                Receba clientes, acompanhe cada oportunidade no funil Kanban, cobre metas reais por
                equipe e preserve 100% do histórico comercial — tudo em português e pronto para
                desktop e celular.
              </p>

              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <Button size="lg" onClick={() => navigate(primaryActionTarget)}>
                  {session ? 'Voltar para o Dashboard' : 'Acessar demonstração interativa'}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
                <a href="#planos">
                  <Button variant="outline" size="lg">
                    Ver planos e valores
                  </Button>
                </a>
              </div>
            </div>

            {/* Faixa de Destaques */}
            <div className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: 'Módulos integrados', value: '12', helper: 'Do lead ao relatório CSV' },
                { label: 'Perfis de acesso', value: '3 níveis', helper: 'Admin, Gerente e Consultor' },
                { label: 'Isolamento de dados', value: 'Multi-Tenant', helper: 'Separado por organização' },
                { label: 'Onboarding guiado', value: 'Passo a passo', helper: 'Para cada novo vendedor' },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-xl border border-border-subtle bg-surface/85 p-4 text-center backdrop-blur-xs"
                >
                  <p className="text-xl font-bold tracking-tight text-ink">{stat.value}</p>
                  <p className="mt-0.5 text-xs font-semibold text-brand">{stat.label}</p>
                  <p className="mt-0.5 text-xs text-muted">{stat.helper}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Secao de Beneficios */}
        <section id="beneficios" className="mx-auto max-w-6xl px-4 py-16 lg:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <Badge variant="outline">Por que escolher o Nexus CRM</Badge>
            <h2 className="mt-3 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
              Tudo o que sua equipe comercial precisa para vender com clareza
            </h2>
            <p className="mt-2 text-sm text-muted sm:text-base">
              Elimine controles paralelos em planilhas e dê visibilidade real da prospecção ao
              fechamento para vendedores, gerentes e diretoria.
            </p>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {BENEFITS.map((benefit) => {
              const Icon = benefit.icon;
              return (
                <Card key={benefit.title} className="transition-colors hover:border-brand/40">
                  <CardHeader>
                    <div
                      className={cn(
                        'mb-2 flex h-10 w-10 items-center justify-center rounded-xl',
                        benefit.accentClass,
                      )}
                    >
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <CardTitle>{benefit.title}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm leading-relaxed text-muted">{benefit.description}</p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>

        {/* Secao de Planos do CRM */}
        <section
          id="planos"
          className="border-y border-border-subtle bg-elevated/35 py-16"
        >
          <div className="mx-auto max-w-6xl px-4 lg:px-6">
            <div className="mx-auto max-w-2xl text-center">
              <Badge variant="primary">Planos do Nexus CRM</Badge>
              <h2 className="mt-3 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
                Escolha o plano ideal para o momento da sua equipe
              </h2>
              <p className="mt-2 text-sm text-muted sm:text-base">
                Planos transparentes em reais, sem fidelidade obrigatória e com onboarding
                interativo incluso desde o primeiro dia.
              </p>

              {/* Alternador Mensal / Anual */}
              <div
                className="mt-6 inline-flex items-center gap-1 rounded-xl border border-border-subtle bg-surface p-1"
                role="group"
                aria-label="Ciclo de faturamento dos planos"
              >
                <button
                  type="button"
                  onClick={() => setBillingCycle('monthly')}
                  aria-pressed={billingCycle === 'monthly'}
                  className={cn(
                    'rounded-lg px-4 py-2 text-xs font-semibold transition-colors cursor-pointer sm:text-sm',
                    billingCycle === 'monthly'
                      ? 'bg-brand text-white shadow-xs'
                      : 'text-muted hover:text-ink',
                  )}
                >
                  Cobrança mensal
                </button>
                <button
                  type="button"
                  onClick={() => setBillingCycle('annual')}
                  aria-pressed={billingCycle === 'annual'}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors cursor-pointer sm:text-sm',
                    billingCycle === 'annual'
                      ? 'bg-brand text-white shadow-xs'
                      : 'text-muted hover:text-ink',
                  )}
                >
                  <span>Cobrança anual</span>
                  <span
                    className={cn(
                      'rounded-full px-2 py-0.5 text-[10px] font-bold',
                      billingCycle === 'annual'
                        ? 'bg-white/20 text-white'
                        : 'bg-success/15 text-success',
                    )}
                  >
                    -20%
                  </span>
                </button>
              </div>
            </div>

            <div className="mt-10 grid gap-6 lg:grid-cols-3">
              {PLANS.map((plan) => {
                const price = billingCycle === 'annual' ? plan.annualPrice : plan.monthlyPrice;
                return (
                  <Card
                    key={plan.id}
                    className={cn(
                      'flex flex-col justify-between transition-all',
                      plan.highlight
                        ? 'border-brand ring-1 ring-brand/40 shadow-lg shadow-brand/10'
                        : 'hover:border-brand/40',
                    )}
                  >
                    <div>
                      <CardHeader>
                        <div className="flex items-center justify-between gap-2">
                          <CardTitle className="text-lg">{plan.name}</CardTitle>
                          {plan.badge ? (
                            <Badge variant={plan.highlight ? 'primary' : 'outline'}>
                              {plan.badge}
                            </Badge>
                          ) : null}
                        </div>
                        <CardDescription>{plan.tagline}</CardDescription>

                        <div className="pt-4">
                          <div className="flex items-baseline gap-1.5">
                            <span className="text-3xl font-bold tracking-tight tabular-nums text-ink">
                              {formatPriceBRL(price)}
                            </span>
                            <span className="text-xs font-medium text-muted">/ mês</span>
                          </div>
                          <p className="mt-1 text-xs text-muted">
                            {billingCycle === 'annual'
                              ? `Equivalente anual (${formatPriceBRL(price * 12)}/ano) — economia de 20%`
                              : 'Faturamento mensal flexível sem multa de cancelamento'}
                          </p>
                        </div>
                      </CardHeader>

                      <CardContent className="space-y-3 border-t border-border-subtle/70 pt-4">
                        <ul className="space-y-2.5">
                          {plan.features.map((feat) => (
                            <li key={feat} className="flex items-start gap-2.5 text-sm text-ink">
                              <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-success/15 text-success">
                                <Check className="h-3 w-3" aria-hidden="true" />
                              </span>
                              <span>{feat}</span>
                            </li>
                          ))}
                        </ul>
                      </CardContent>
                    </div>

                    <div className="p-5 pt-2">
                      <Button
                        variant={plan.highlight ? 'primary' : 'outline'}
                        className="w-full"
                        onClick={() => setSelectedPlan(plan)}
                      >
                        {plan.ctaLabel}
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>

            <p className="mt-6 text-center text-xs text-muted">
              Os planos acima ilustram a estrutura comercial SaaS do Nexus CRM. Nenhuma cobrança é
              realizada — clique em qualquer plano para testar gratuitamente a demonstração completa
              com dados fictícios.
            </p>
          </div>
        </section>

        {/* Acesso Rapido a Demonstracao por Perfil */}
        <section id="demo" className="mx-auto max-w-6xl px-4 py-16 lg:px-6">
          <div className="rounded-2xl border border-brand/30 bg-gradient-to-br from-surface via-surface to-brand/10 p-6 sm:p-8">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-brand">
                  <History className="h-4 w-4" aria-hidden="true" />
                  Ambiente de demonstração completo
                </div>
                <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-ink">
                  Experimente o Nexus CRM na visão de cada perfil
                </h2>
                <p className="mt-1 text-sm text-muted">
                  Escolha um perfil fictício abaixo para abrir a tela de login já preenchida e
                  testar permissões, metas, Kanban e tutorial passo a passo.
                </p>
              </div>
              <Link to="/login">
                <Button variant="outline" size="sm">
                  Ir para Login manual
                </Button>
              </Link>
            </div>

            <div className="mt-6 grid gap-4 md:grid-cols-3">
              {DEMO_PERSONAS.map((persona) => {
                const Icon = persona.icon;
                return (
                  <div
                    key={persona.key}
                    className="flex flex-col justify-between rounded-xl border border-border-subtle bg-canvas/75 p-4"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="primary">{persona.role}</Badge>
                        <Icon className="h-4 w-4 text-muted" aria-hidden="true" />
                      </div>
                      <p className="mt-2.5 text-sm font-semibold text-ink">{persona.name}</p>
                      <p className="text-xs text-muted">{persona.email}</p>
                      <p className="mt-2 text-xs leading-relaxed text-muted">{persona.summary}</p>
                    </div>

                    <div className="mt-4">
                      <Link to={`/login?demo=${persona.key}`}>
                        <Button variant="outline" size="sm" className="w-full">
                          Entrar como {persona.role}
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Rodape */}
      <footer className="border-t border-border-subtle bg-surface/70">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 text-center sm:flex-row sm:text-left lg:px-6">
          <NexusBrand subtitle="Gestão Comercial SaaS Multi-Tenant" size="sm" />
          <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-muted">
            <span>Dados exclusivamente fictícios para demonstração</span>
            <Link to="/login" className="font-medium text-brand hover:underline">
              Acessar sistema
            </Link>
          </div>
        </div>
      </footer>

      {/* Modal de Resumo do Plano Selecionado */}
      <Dialog
        open={Boolean(selectedPlan)}
        onClose={() => setSelectedPlan(null)}
        title={selectedPlan ? `Plano ${selectedPlan.name} — Nexus CRM` : ''}
        description={selectedPlan?.tagline}
      >
        {selectedPlan ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-brand/30 bg-brand/5 p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-muted">
                    Investimento ({billingCycle === 'annual' ? 'anual com 20% OFF' : 'mensal'})
                  </p>
                  <p className="mt-0.5 text-2xl font-bold tabular-nums text-ink">
                    {formatPriceBRL(
                      billingCycle === 'annual'
                        ? selectedPlan.annualPrice
                        : selectedPlan.monthlyPrice,
                    )}
                    <span className="text-xs font-normal text-muted"> / mês</span>
                  </p>
                </div>
                <Badge variant="success">Teste gratuito liberado</Badge>
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
                Recursos incluídos neste plano
              </p>
              <ul className="space-y-2">
                {selectedPlan.features.map((feat) => (
                  <li key={feat} className="flex items-start gap-2 text-sm text-ink">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>

            <p className="rounded-lg bg-elevated/60 px-3 py-2 text-xs text-muted">
              Você pode testar agora mesmo todos os módulos do plano{' '}
              <strong className="text-ink">{selectedPlan.name}</strong> gratuitamente no ambiente
              demonstrativo, sem necessidade de cartão de crédito.
            </p>

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setSelectedPlan(null)}>
                Fechar
              </Button>
              <Button
                onClick={() => {
                  const target = session
                    ? '/dashboard'
                    : `/login?demo=admin&plan=${selectedPlan.id}`;
                  setSelectedPlan(null);
                  navigate(target);
                }}
              >
                {session ? 'Abrir Dashboard' : 'Acessar demonstração agora'}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
