import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  CalendarClock,
  Check,
  Columns3,
  Moon,
  ShieldCheck,
  Sun,
  Target,
  Users,
} from 'lucide-react';
import { NexusFlowCompanion } from '@/components/brand/nexus-flow-track';
import { NexusLoadingScreen } from '@/components/brand/nexus-loading-screen';
import { NexusBrand, NexusLogoMark } from '@/components/brand/nexus-logo';
import { ScrollReveal } from '@/components/brand/scroll-reveal';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { useAuth } from '@/features/auth/auth-context';
import { useTheme } from '@/hooks/use-theme';
import { cn } from '@/lib/cn';

interface CapabilityItem {
  code: string;
  icon: typeof Columns3;
  title: string;
  description: string;
}

interface CrmPlan {
  id: 'essencial' | 'profissional' | 'enterprise';
  name: string;
  tagline: string;
  monthlyPrice: number;
  annualPrice: number;
  recommended?: boolean;
  ctaLabel: string;
  features: string[];
}

const CAPABILITIES: CapabilityItem[] = [
  {
    code: '01',
    icon: Columns3,
    title: 'Funil Kanban com controle total',
    description:
      'Movimente oportunidades por arrastar-e-soltar ou seletor acessível em cada card, com contagem e somatório financeiro por etapa atualizados na hora.',
  },
  {
    code: '02',
    icon: BarChart3,
    title: 'Indicadores reais sem planilhas paralelas',
    description:
      'Vendas ganhas, taxa de conversão, pipeline em aberto, atingimento de meta e projeção linear calculados diretamente sobre os dados persistidos.',
  },
  {
    code: '03',
    icon: Users,
    title: 'Carteira e histórico que nunca se perdem',
    description:
      'Cadastre clientes com bloqueio de e-mail duplicado, arquive sem apagar histórico e transfira carteiras preservando todas as interações anteriores.',
  },
  {
    code: '04',
    icon: Target,
    title: 'Metas em três níveis e ranking comercial',
    description:
      'Acompanhe objetivos da organização, de cada equipe e de cada consultor com progresso, saldo restante e ranking automático por faturamento.',
  },
  {
    code: '05',
    icon: CalendarClock,
    title: 'Agenda integrada e exportação CSV segura',
    description:
      'Organize follow-ups em Lista ou Calendário mensal com alertas de vencimento e baixe relatórios conciliados protegidos contra fórmulas maliciosas.',
  },
  {
    code: '06',
    icon: ShieldCheck,
    title: 'Governança multi-tenant e onboarding guiado',
    description:
      'Isolamento estrito por organização, senhas Argon2id, sessões revogáveis, auditoria completa e tutorial passo a passo para cada novo usuário.',
  },
];

const PLANS: CrmPlan[] = [
  {
    id: 'essencial',
    name: 'Essencial',
    tagline: 'Para consultores autônomos e operações comerciais enxutas.',
    monthlyPrice: 79,
    annualPrice: 63,
    ctaLabel: 'Explorar Essencial',
    features: [
      'Até 3 usuários ativos na organização',
      'Clientes e oportunidades ilimitados',
      'Funil Kanban e visualização em lista',
      'Agenda, tarefas e calendário mensal',
      'Linha do tempo de interações comerciais',
      'Tutorial interativo de primeiros passos',
    ],
  },
  {
    id: 'profissional',
    name: 'Profissional',
    tagline: 'Para equipes de vendas em expansão com metas e gestão ativa.',
    monthlyPrice: 199,
    annualPrice: 159,
    recommended: true,
    ctaLabel: 'Começar no Profissional',
    features: [
      'Até 15 usuários (Admin, Gerentes e Consultores)',
      'Todos os recursos do plano Essencial',
      'Metas por Organização, Equipe e Consultor + Ranking',
      'Redistribuição de carteira preservando histórico',
      'Relatórios gerenciais e exportação CSV segura',
      'Personalização e reordenação das etapas do funil',
    ],
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    tagline: 'Para operações com múltiplas equipes e exigência de auditoria.',
    monthlyPrice: 449,
    annualPrice: 359,
    ctaLabel: 'Conhecer Enterprise',
    features: [
      'Usuários e equipes ilimitados',
      'Todos os recursos do plano Profissional',
      'Isolamento multi-tenant no banco e na API',
      'Trilha completa de auditoria por período e ator',
      'Configurações dedicadas de fuso e governança',
      'Onboarding assistido para toda a equipe comercial',
    ],
  },
];

const DEMO_PERSONAS = [
  {
    key: 'admin',
    index: 'A',
    role: 'Administrador',
    name: 'Marina Vasconcelos',
    email: 'admin@horizonte.demo',
    summary: 'Acesso integral à organização, equipes, etapas do funil, metas e trilha de auditoria.',
  },
  {
    key: 'manager',
    index: 'G',
    role: 'Gerente',
    name: 'Carlos Eduardo Rocha',
    email: 'gerente.norte@horizonte.demo',
    summary: 'Supervisão da equipe Norte, carteira própria, metas coletivas e transferências.',
  },
  {
    key: 'consultant',
    index: 'C',
    role: 'Consultor',
    name: 'Camila Silva',
    email: 'camila.silva@horizonte.demo',
    summary: 'Operação diária focada nos próprios clientes, negociações no Kanban e agenda.',
  },
] as const;

const PREVIEW_DEALS = [
  {
    title: 'Expansão 3 Unidades Clínica Sorriso',
    stage: 'Negociação',
    amount: 'R$ 6.800,00',
    dotClass: 'bg-pink-500',
  },
  {
    title: 'Plano Profissional Moda Praia',
    stage: 'Ganho',
    amount: 'R$ 4.900,00',
    dotClass: 'bg-success',
  },
  {
    title: 'Licença Anual Estúdio Traço',
    stage: 'Proposta',
    amount: 'R$ 2.400,00',
    dotClass: 'bg-warning',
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
    <div className="relative min-h-screen w-full max-w-full overflow-x-clip bg-canvas text-ink">
      {/* Tela de abertura com animacao da logo Nexus */}
      <NexusLoadingScreen durationMs={900} caption="Carregando Nexus CRM" />

      {/* Logo viva que desliza continuamente acompanhando o scroll da pagina */}
      <NexusFlowCompanion />

      {/* Navegacao Superior */}
      <header className="sticky top-0 z-30 border-b border-border-subtle/80 bg-canvas/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 lg:px-6">
          <Link to="/" className="min-w-0">
            <NexusBrand subtitle="Gestão Comercial" size="sm" />
          </Link>

          <nav aria-label="Seções da página inicial" className="hidden items-center gap-7 md:flex">
            <a href="#beneficios" className="text-sm text-muted transition-colors hover:text-ink">
              Produto
            </a>
            <a href="#planos" className="text-sm text-muted transition-colors hover:text-ink">
              Planos
            </a>
            <a href="#demo" className="text-sm text-muted transition-colors hover:text-ink">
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
                  <Button variant="ghost" size="sm">
                    Entrar
                  </Button>
                </Link>
                <Link to="/login?demo=admin" className="hidden sm:inline-flex">
                  <Button size="sm">
                    Testar sistema
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="relative z-20">
        {/* Hero Editorial Assimetrico */}
        <section className="relative border-b border-border-subtle">
          <div
            aria-hidden="true"
            className="nexus-grid-bg pointer-events-none absolute inset-0 opacity-30"
          />

          <div className="relative mx-auto max-w-6xl px-4 py-16 sm:py-24 lg:px-6">
            <div className="grid items-center gap-12 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <ScrollReveal delayMs={60}>
                  <div className="flex items-center gap-3 text-[11px] font-medium uppercase tracking-[0.22em] text-muted">
                    <span className="h-px w-6 bg-brand" aria-hidden="true" />
                    <span>Nexus CRM · Gestão Comercial</span>
                  </div>
                </ScrollReveal>

                <ScrollReveal delayMs={140}>
                  <h1 className="mt-5 text-3xl font-semibold tracking-[-0.03em] leading-[1.08] text-ink sm:text-5xl lg:text-[3.35rem]">
                    Controle real do funil comercial, do primeiro contato ao fechamento.
                  </h1>
                </ScrollReveal>

                <ScrollReveal delayMs={220}>
                  <p className="mt-5 max-w-xl text-base leading-relaxed text-muted sm:text-lg">
                    Centralize clientes, conduza oportunidades em Kanban, acompanhe metas por
                    equipe e preserve o histórico completo de cada negociação em uma interface feita
                    para uso diário.
                  </p>
                </ScrollReveal>

                <ScrollReveal delayMs={300}>
                  <div className="mt-8 flex flex-wrap items-center gap-3">
                    <Button size="lg" onClick={() => navigate(primaryActionTarget)}>
                      {session ? 'Voltar ao Dashboard' : 'Acessar demonstração ao vivo'}
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <a href="#planos">
                      <Button variant="outline" size="lg">
                        Ver planos e valores
                      </Button>
                    </a>
                  </div>
                </ScrollReveal>

                <ScrollReveal delayMs={380}>
                  <div className="mt-12 grid grid-cols-2 gap-6 border-t border-border-subtle pt-6 sm:grid-cols-4">
                    {[
                      { value: '12', label: 'Módulos integrados' },
                      { value: '3 perfis', label: 'Admin, Gerente, Consultor' },
                      { value: 'Multi-tenant', label: 'Isolamento por empresa' },
                      { value: '100% pt-BR', label: 'BRL e fuso Brasil' },
                    ].map((metric) => (
                      <div key={metric.label}>
                        <p className="text-lg font-semibold tracking-tight text-ink">
                          {metric.value}
                        </p>
                        <p className="mt-0.5 text-xs text-muted">{metric.label}</p>
                      </div>
                    ))}
                  </div>
                </ScrollReveal>
              </div>

              {/* Bloco visual do produto acompanhando a logo fluida */}
              <div className="lg:col-span-5">
                <ScrollReveal direction="right" delayMs={220}>
                  <div className="rounded-2xl border border-border-subtle bg-surface/90 p-5 shadow-2xl backdrop-blur-md">
                    <div className="flex items-center justify-between border-b border-border-subtle pb-4">
                      <div className="flex items-center gap-2.5">
                        <NexusLogoMark size="sm" />
                        <div>
                          <p className="text-xs font-semibold text-ink">
                            Horizonte Soluções Comerciais
                          </p>
                          <p className="text-[11px] text-muted">Resumo comercial do mês vigente</p>
                        </div>
                      </div>
                      <span className="h-2 w-2 rounded-full bg-success" aria-hidden="true" />
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-3">
                      <div className="rounded-xl border border-border-subtle bg-canvas/70 p-3.5">
                        <p className="text-[11px] text-muted">Vendas ganhas</p>
                        <p className="mt-1 text-lg font-bold tabular-nums text-ink">R$ 8.400,00</p>
                        <p className="mt-0.5 text-[11px] text-success">Conversão 66,7%</p>
                      </div>
                      <div className="rounded-xl border border-border-subtle bg-canvas/70 p-3.5">
                        <p className="text-[11px] text-muted">Pipeline aberto</p>
                        <p className="mt-1 text-lg font-bold tabular-nums text-ink">R$ 11.050,00</p>
                        <p className="mt-0.5 text-[11px] text-muted">3 negociações ativas</p>
                      </div>
                    </div>

                    <div className="mt-4 space-y-2">
                      <p className="text-[11px] font-medium uppercase tracking-wider text-muted">
                        Movimentações recentes no funil
                      </p>
                      {PREVIEW_DEALS.map((deal) => (
                        <div
                          key={deal.title}
                          className="flex items-center justify-between gap-3 rounded-lg border border-border-subtle/70 bg-canvas/50 px-3 py-2.5"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className={cn('h-2 w-2 shrink-0 rounded-full', deal.dotClass)}
                              aria-hidden="true"
                            />
                            <div className="min-w-0">
                              <p className="truncate text-xs font-medium text-ink">{deal.title}</p>
                              <p className="text-[11px] text-muted">{deal.stage}</p>
                            </div>
                          </div>
                          <span className="shrink-0 text-xs font-semibold tabular-nums text-ink">
                            {deal.amount}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </ScrollReveal>
              </div>
            </div>
          </div>
        </section>

        {/* Secao 01 — Beneficios em Matriz Editorial (sem icon-boxes vibecodados) */}
        <section id="beneficios" className="mx-auto max-w-6xl px-4 py-20 lg:px-6">
          <ScrollReveal>
            <div className="max-w-2xl">
              <div className="flex items-center gap-3 text-[11px] font-medium uppercase tracking-[0.22em] text-muted">
                <span className="h-px w-6 bg-brand" aria-hidden="true" />
                <span>01 — O que o sistema entrega</span>
              </div>
              <h2 className="mt-4 text-2xl font-semibold tracking-[-0.02em] text-ink sm:text-4xl">
                Visibilidade comercial real, sem o peso de ferramentas infladas.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">
                Cada módulo conversa com o mesmo banco de dados e segue as mesmas fórmulas — o que
                aparece no Kanban reflete imediatamente no Dashboard, nas Metas e nos Relatórios.
              </p>
            </div>
          </ScrollReveal>

          <div className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-border-subtle bg-border-subtle md:grid-cols-2 lg:grid-cols-3">
            {CAPABILITIES.map((item, idx) => {
              const Icon = item.icon;
              return (
                <ScrollReveal
                  key={item.code}
                  delayMs={(idx % 3) * 90}
                  className="bg-surface/95 backdrop-blur-xs"
                >
                  <article className="group flex h-full flex-col justify-between p-6 transition-colors hover:bg-elevated/45 lg:p-7">
                    <div>
                      <div className="flex items-center justify-between text-xs text-muted">
                        <span className="font-mono tracking-wider">{item.code}</span>
                        <Icon
                          className="h-4 w-4 text-muted transition-colors group-hover:text-brand"
                          aria-hidden="true"
                        />
                      </div>
                      <h3 className="mt-5 text-base font-semibold tracking-tight text-ink">
                        {item.title}
                      </h3>
                      <p className="mt-2.5 text-sm leading-relaxed text-muted">
                        {item.description}
                      </p>
                    </div>
                  </article>
                </ScrollReveal>
              );
            })}
          </div>
        </section>

        {/* Secao 02 — Planos do CRM (arquitetura limpa, sem badges neon) */}
        <section id="planos" className="border-y border-border-subtle bg-surface/55 py-20">
          <div className="mx-auto max-w-6xl px-4 lg:px-6">
            <ScrollReveal>
              <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
                <div className="max-w-xl">
                  <div className="flex items-center gap-3 text-[11px] font-medium uppercase tracking-[0.22em] text-muted">
                    <span className="h-px w-6 bg-brand" aria-hidden="true" />
                    <span>02 — Planos do CRM</span>
                  </div>
                  <h2 className="mt-4 text-2xl font-semibold tracking-[-0.02em] text-ink sm:text-4xl">
                    Planos objetivos em reais para cada tamanho de operação.
                  </h2>
                </div>

                {/* Alternador limpo Mensal / Anual */}
                <div
                  className="inline-flex self-start rounded-lg border border-border-subtle bg-canvas p-1 lg:self-auto"
                  role="group"
                  aria-label="Ciclo de faturamento dos planos"
                >
                  <button
                    type="button"
                    onClick={() => setBillingCycle('monthly')}
                    aria-pressed={billingCycle === 'monthly'}
                    className={cn(
                      'rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer sm:text-sm',
                      billingCycle === 'monthly'
                        ? 'bg-surface text-ink shadow-xs'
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
                      'rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer sm:text-sm',
                      billingCycle === 'annual'
                        ? 'bg-surface text-ink shadow-xs'
                        : 'text-muted hover:text-ink',
                    )}
                  >
                    Cobrança anual{' '}
                    <span className="ml-1 text-[11px] font-semibold text-brand">-20%</span>
                  </button>
                </div>
              </div>
            </ScrollReveal>

            <div className="mt-12 grid gap-6 lg:grid-cols-3">
              {PLANS.map((plan, idx) => {
                const price = billingCycle === 'annual' ? plan.annualPrice : plan.monthlyPrice;
                return (
                  <ScrollReveal key={plan.id} delayMs={idx * 100}>
                    <div
                      className={cn(
                        'relative flex h-full flex-col justify-between overflow-hidden rounded-2xl border bg-canvas/90 p-6 backdrop-blur-xs transition-colors lg:p-7',
                        plan.recommended
                          ? 'border-brand/60 bg-surface shadow-xl'
                          : 'border-border-subtle hover:border-muted/50',
                      )}
                    >
                      {plan.recommended ? (
                        <div
                          aria-hidden="true"
                          className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-brand via-indigo-400 to-accent"
                        />
                      ) : null}

                      <div>
                        <div className="flex items-baseline justify-between gap-2">
                          <h3 className="text-lg font-semibold tracking-tight text-ink">
                            {plan.name}
                          </h3>
                          {plan.recommended ? (
                            <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand">
                              Recomendado
                            </span>
                          ) : null}
                        </div>

                        <p className="mt-2 text-sm text-muted">{plan.tagline}</p>

                        <div className="mt-6 border-b border-border-subtle pb-6">
                          <div className="flex items-baseline gap-1.5">
                            <span className="text-3xl font-semibold tracking-tight tabular-nums text-ink">
                              {formatPriceBRL(price)}
                            </span>
                            <span className="text-xs text-muted">/ mês</span>
                          </div>
                          <p className="mt-1 text-xs text-muted">
                            {billingCycle === 'annual'
                              ? `${formatPriceBRL(price * 12)} cobrado anualmente`
                              : 'Sem fidelidade obrigatória'}
                          </p>
                        </div>

                        <ul className="mt-6 space-y-3">
                          {plan.features.map((feat) => (
                            <li key={feat} className="flex items-start gap-2.5 text-sm text-ink">
                              <Check
                                className="mt-0.5 h-4 w-4 shrink-0 text-brand"
                                aria-hidden="true"
                              />
                              <span>{feat}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="mt-8">
                        <Button
                          variant={plan.recommended ? 'primary' : 'outline'}
                          className="w-full"
                          onClick={() => setSelectedPlan(plan)}
                        >
                          {plan.ctaLabel}
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      </div>
                    </div>
                  </ScrollReveal>
                );
              })}
            </div>

            <ScrollReveal delayMs={120}>
              <p className="mt-8 text-xs text-muted">
                Os valores acima ilustram a estrutura comercial SaaS do Nexus CRM. No ambiente de
                demonstração todos os módulos estão abertos gratuitamente com dados fictícios, sem
                nenhuma cobrança.
              </p>
            </ScrollReveal>
          </div>
        </section>

        {/* Secao 03 — Acesso Demonstrativo por Perfil */}
        <section id="demo" className="mx-auto max-w-6xl px-4 py-20 lg:px-6">
          <ScrollReveal>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-xl">
                <div className="flex items-center gap-3 text-[11px] font-medium uppercase tracking-[0.22em] text-muted">
                  <span className="h-px w-6 bg-brand" aria-hidden="true" />
                  <span>03 — Teste na prática</span>
                </div>
                <h2 className="mt-4 text-2xl font-semibold tracking-[-0.02em] text-ink sm:text-3xl">
                  Entre com um perfil fictício e valide permissões reais.
                </h2>
              </div>

              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-brand hover:underline"
              >
                Abrir login manual
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </ScrollReveal>

          <div className="mt-10 grid gap-px overflow-hidden rounded-2xl border border-border-subtle bg-border-subtle md:grid-cols-3">
            {DEMO_PERSONAS.map((persona, idx) => (
              <ScrollReveal
                key={persona.key}
                delayMs={idx * 90}
                className="bg-surface/95 backdrop-blur-xs"
              >
                <div className="flex h-full flex-col justify-between p-6 transition-colors hover:bg-elevated/45">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand">
                        {persona.role}
                      </span>
                      <span className="font-mono text-xs text-muted">{persona.index}</span>
                    </div>
                    <p className="mt-3 text-base font-semibold text-ink">{persona.name}</p>
                    <p className="text-xs text-muted">{persona.email}</p>
                    <p className="mt-3 text-sm leading-relaxed text-muted">{persona.summary}</p>
                  </div>

                  <div className="mt-6 border-t border-border-subtle pt-4">
                    <Link
                      to={`/login?demo=${persona.key}`}
                      className="inline-flex items-center gap-1.5 text-sm font-medium text-ink transition-colors hover:text-brand"
                    >
                      Entrar como {persona.role}
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </ScrollReveal>
            ))}
          </div>
        </section>
      </main>

      {/* Rodape Minimalista */}
      <footer className="relative z-20 border-t border-border-subtle bg-canvas/90">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 text-center sm:flex-row sm:text-left lg:px-6">
          <NexusBrand subtitle="Gestão Comercial Multi-Tenant" size="sm" />
          <div className="flex flex-wrap items-center justify-center gap-5 text-xs text-muted">
            <span>Ambiente demonstrativo com dados fictícios</span>
            <Link to="/login" className="font-medium text-ink hover:text-brand">
              Acessar conta
            </Link>
          </div>
        </div>
      </footer>

      {/* Modal de Resumo do Plano */}
      <Dialog
        open={Boolean(selectedPlan)}
        onClose={() => setSelectedPlan(null)}
        title={selectedPlan ? `Plano ${selectedPlan.name} — Nexus CRM` : ''}
        description={selectedPlan?.tagline}
      >
        {selectedPlan ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border-subtle pb-4">
              <div>
                <p className="text-xs text-muted">
                  {billingCycle === 'annual' ? 'Faturamento anual (-20%)' : 'Faturamento mensal'}
                </p>
                <p className="mt-0.5 text-2xl font-semibold tabular-nums text-ink">
                  {formatPriceBRL(
                    billingCycle === 'annual'
                      ? selectedPlan.annualPrice
                      : selectedPlan.monthlyPrice,
                  )}
                  <span className="text-xs font-normal text-muted"> / mês</span>
                </p>
              </div>
              <span className="text-xs font-medium text-success">
                Demonstração gratuita disponível
              </span>
            </div>

            <div>
              <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
                O que está incluído
              </p>
              <ul className="space-y-2">
                {selectedPlan.features.map((feat) => (
                  <li key={feat} className="flex items-start gap-2 text-sm text-ink">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>

            <p className="text-xs leading-relaxed text-muted">
              Explore todos os módulos do plano{' '}
              <strong className="text-ink">{selectedPlan.name}</strong> gratuitamente no ambiente
              demonstrativo, sem necessidade de cartão de crédito.
            </p>

            <div className="flex flex-wrap justify-end gap-2 border-t border-border-subtle pt-4">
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
