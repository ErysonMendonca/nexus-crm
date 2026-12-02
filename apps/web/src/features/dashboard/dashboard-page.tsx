import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowRight,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  Percent,
  Target,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  DASHBOARD_PERIOD_PRESET_LABELS,
  DASHBOARD_PERIOD_PRESETS,
  DEAL_PRIORITY_LABELS,
  formatCentsToBRL,
  GOAL_SCOPE_LABELS,
  type AssignableUserDto,
  type DashboardPeriodPreset,
  type DashboardResponseDto,
  type DataResponse,
} from '@nexus/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/features/auth/auth-context';
import { apiRequest } from '@/lib/api-client';
import { formatDateInTz, formatDateTimeInTz } from '@/lib/date';

function isValidPreset(value: string | null): value is DashboardPeriodPreset {
  return value !== null && (DASHBOARD_PERIOD_PRESETS as readonly string[]).includes(value);
}

function formatCompactBRLAxis(cents: number): string {
  const reais = Math.round(cents / 100);
  if (Math.abs(reais) >= 1000) {
    const k = reais / 1000;
    const formatted = Number.isInteger(k) ? String(k) : k.toFixed(1).replace('.', ',');
    return `R$\u00A0${formatted}k`;
  }
  return `R$\u00A0${reais}`;
}

interface CustomTooltipProps {
  active?: boolean;
  label?: string;
  payload?: Array<{
    value?: number;
    payload?: {
      wonRevenueCents?: number;
      wonCount?: number;
      lostCount?: number;
      totalAmountCents?: number;
      dealsCount?: number;
      stageName?: string;
    };
  }>;
}

function RevenueTooltip({ active, label, payload }: CustomTooltipProps) {
  if (!active || !payload?.length) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  return (
    <div className="rounded-lg border border-border-subtle bg-surface px-3 py-2 text-xs shadow-lg">
      <p className="font-semibold text-ink">{label}</p>
      <p className="mt-1 tabular-nums text-success">
        Vendas ganhas: <strong>{formatCentsToBRL(point.wonRevenueCents ?? 0)}</strong>
      </p>
      <p className="tabular-nums text-muted">
        Ganhos: {point.wonCount ?? 0} • Perdidos: {point.lostCount ?? 0}
      </p>
    </div>
  );
}

function FunnelTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload?.length) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  return (
    <div className="rounded-lg border border-border-subtle bg-surface px-3 py-2 text-xs shadow-lg">
      <p className="font-semibold text-ink">{point.stageName}</p>
      <p className="mt-1 tabular-nums text-ink">
        Total: <strong>{formatCentsToBRL(point.totalAmountCents ?? 0)}</strong>
      </p>
      <p className="tabular-nums text-muted">{point.dealsCount ?? 0} negocio(s)</p>
    </div>
  );
}

export function DashboardPage() {
  const { session } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const rawPreset = searchParams.get('preset');
  const preset: DashboardPeriodPreset = isValidPreset(rawPreset) ? rawPreset : 'current_month';
  const periodStart = searchParams.get('periodStart') ?? '';
  const periodEnd = searchParams.get('periodEnd') ?? '';
  const ownerId = searchParams.get('ownerId') ?? '';

  const assignableQuery = useQuery({
    queryKey: ['users', 'assignable'],
    queryFn: async () => {
      const res = await apiRequest<DataResponse<AssignableUserDto[]>>('/users/assignable');
      return res.data;
    },
  });

  const canQueryCustom = preset !== 'custom' || (Boolean(periodStart) && Boolean(periodEnd));

  const dashboardQuery = useQuery({
    queryKey: ['dashboard', { preset, periodStart, periodEnd, ownerId }],
    enabled: canQueryCustom,
    queryFn: async () => {
      const params = new URLSearchParams({ preset });
      if (preset === 'custom' && periodStart && periodEnd) {
        params.set('periodStart', periodStart);
        params.set('periodEnd', periodEnd);
      }
      if (ownerId) {
        params.set('ownerId', ownerId);
      }
      const res = await apiRequest<DataResponse<DashboardResponseDto>>(
        `/dashboard?${params.toString()}`,
      );
      return res.data;
    },
  });

  if (!session) return null;

  const assignableUsers = assignableQuery.data ?? [];
  const data = dashboardQuery.data;
  const timeZone = session.organization.timezone;

  const updateParams = (updates: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams);
    for (const [k, v] of Object.entries(updates)) {
      if (!v) next.delete(k);
      else next.set(k, v);
    }
    setSearchParams(next, { replace: true });
  };

  const handlePresetChange = (nextPreset: DashboardPeriodPreset) => {
    if (nextPreset === 'custom') {
      const fallbackStart = data?.period.startDate ?? new Date().toISOString().slice(0, 10);
      const fallbackEnd = data?.period.endDate ?? new Date().toISOString().slice(0, 10);
      updateParams({
        preset: 'custom',
        periodStart: periodStart || fallbackStart,
        periodEnd: periodEnd || fallbackEnd,
      });
    } else {
      updateParams({ preset: nextPreset, periodStart: null, periodEnd: null });
    }
  };

  const hasAnySalesInPeriod = (data?.kpis.wonCount ?? 0) > 0 || (data?.kpis.lostCount ?? 0) > 0;
  const progressBarWidth =
    data?.goalProgress.percentage !== null && data?.goalProgress.percentage !== undefined
      ? Math.min(data.goalProgress.percentage, 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* Cabecalho */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Dashboard</h1>
          <p className="text-sm text-muted">
            Indicadores comerciais reais de{' '}
            <strong className="text-ink">{session.organization.name}</strong>
            {data
              ? ` • ${formatDateInTz(`${data.period.startDate}T12:00:00Z`, timeZone)} a ${formatDateInTz(`${data.period.endDate}T12:00:00Z`, timeZone)}`
              : ''}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link to="/crm">
            <Button size="sm">
              Abrir Kanban
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </Link>
          <Link to="/clientes">
            <Button variant="outline" size="sm">
              Clientes
            </Button>
          </Link>
        </div>
      </div>

      {/* Barra de filtros sincronizada na URL */}
      <Card>
        <CardContent className="p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              {DASHBOARD_PERIOD_PRESETS.map((p) => (
                <Button
                  key={p}
                  size="sm"
                  variant={preset === p ? 'primary' : 'outline'}
                  onClick={() => handlePresetChange(p)}
                >
                  {DASHBOARD_PERIOD_PRESET_LABELS[p]}
                </Button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {preset === 'custom' ? (
                <>
                  <Input
                    type="date"
                    aria-label="Data inicial do periodo"
                    value={periodStart}
                    onChange={(e) => updateParams({ periodStart: e.target.value })}
                    className="w-auto"
                  />
                  <span className="text-xs text-muted">ate</span>
                  <Input
                    type="date"
                    aria-label="Data final do periodo"
                    value={periodEnd}
                    onChange={(e) => updateParams({ periodEnd: e.target.value })}
                    className="w-auto"
                  />
                </>
              ) : null}

              {assignableUsers.length > 1 ? (
                <Select
                  aria-label="Filtrar indicadores por responsavel"
                  value={ownerId}
                  onChange={(e) => updateParams({ ownerId: e.target.value || null })}
                  className="w-52"
                >
                  <option value="">
                    {session.user.role === 'ADMIN' ? 'Toda a organizacao' : 'Toda a equipe'}
                  </option>
                  {assignableUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </Select>
              ) : null}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Conteudo */}
      {dashboardQuery.isLoading ? (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <Skeleton className="h-80 w-full" />
            <Skeleton className="h-80 w-full" />
          </div>
        </div>
      ) : dashboardQuery.isError || !data ? (
        <Card>
          <CardContent className="p-6 text-center text-sm text-danger">
            Nao foi possivel carregar os indicadores do dashboard. Verifique os filtros e tente
            novamente.
          </CardContent>
        </Card>
      ) : (
        <>
          {/* 5 Cards KPI */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center justify-between text-xs text-muted">
                  <span>Vendas ganhas</span>
                  <TrendingUp className="h-4 w-4 text-success" aria-hidden="true" />
                </div>
                <p className="mt-2 text-xl font-bold tabular-nums text-ink">
                  {formatCentsToBRL(data.kpis.wonRevenueCents)}
                </p>
                <p className="mt-1 text-[11px] text-muted tabular-nums">
                  {data.kpis.wonCount} negocio(s) ganho(s) • nao representa caixa
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <div className="flex items-center justify-between text-xs text-muted">
                  <span>Conversao</span>
                  <Percent className="h-4 w-4 text-accent" aria-hidden="true" />
                </div>
                <p className="mt-2 text-xl font-bold tabular-nums text-ink">
                  {data.kpis.conversionRate.toFixed(1).replace('.', ',')}%
                </p>
                <p className="mt-1 text-[11px] text-muted tabular-nums">
                  {data.kpis.wonCount} ganho(s) / {data.kpis.wonCount + data.kpis.lostCount}{' '}
                  fechado(s)
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <div className="flex items-center justify-between text-xs text-muted">
                  <span>Pipeline aberto</span>
                  <Briefcase className="h-4 w-4 text-brand" aria-hidden="true" />
                </div>
                <p className="mt-2 text-xl font-bold tabular-nums text-ink">
                  {formatCentsToBRL(data.kpis.openPipelineCents)}
                </p>
                <p className="mt-1 text-[11px] text-muted tabular-nums">
                  {data.kpis.openDealsCount} oportunidade(s) em andamento
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <div className="flex items-center justify-between text-xs text-muted">
                  <span>Clientes ativos</span>
                  <Users className="h-4 w-4 text-accent" aria-hidden="true" />
                </div>
                <p className="mt-2 text-xl font-bold tabular-nums text-ink">
                  {data.kpis.activeCustomersCount}
                </p>
                <p className="mt-1 text-[11px] text-muted">Base nao arquivada no escopo</p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <div className="flex items-center justify-between text-xs text-muted">
                  <span>Meta ({GOAL_SCOPE_LABELS[data.goalProgress.scope]})</span>
                  <Target className="h-4 w-4 text-warning" aria-hidden="true" />
                </div>
                <p className="mt-2 text-xl font-bold tabular-nums text-ink">
                  {data.goalProgress.percentage !== null
                    ? `${data.goalProgress.percentage.toFixed(1).replace('.', ',')}%`
                    : 'Sem meta'}
                </p>
                {data.goalProgress.targetCents !== null ? (
                  <>
                    <div
                      className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-elevated"
                      role="progressbar"
                      aria-valuenow={Math.round(progressBarWidth)}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <div
                        className="h-full rounded-full bg-brand transition-all"
                        style={{ width: `${progressBarWidth}%` }}
                      />
                    </div>
                    <p className="mt-1 text-[11px] text-muted tabular-nums">
                      Alvo: {formatCentsToBRL(data.goalProgress.targetCents)}
                    </p>
                  </>
                ) : (
                  <p className="mt-1 text-[11px] text-muted">Nenhuma meta ativa no periodo</p>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Projecao Simples (sinalizada como Estimativa) */}
          {data.goalProgress.projectedCents !== null ? (
            <Card>
              <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-medium text-ink">
                    Projecao linear de faturamento para o periodo:
                  </span>
                  <strong className="tabular-nums text-brand">
                    {formatCentsToBRL(data.goalProgress.projectedCents)}
                  </strong>
                  {data.goalProgress.isEstimate ? (
                    <Badge variant="warning">Estimativa</Badge>
                  ) : (
                    <Badge variant="success">Periodo encerrado</Badge>
                  )}
                </div>
                <p className="text-xs text-muted tabular-nums">
                  Base: {data.goalProgress.elapsedDays} de {data.goalProgress.totalDays} dia(s)
                  {data.goalProgress.remainingCents !== null && data.goalProgress.remainingCents > 0
                    ? ` • Saldo para meta: ${formatCentsToBRL(data.goalProgress.remainingCents)}`
                    : data.goalProgress.surplusCents > 0
                      ? ` • Superavit: ${formatCentsToBRL(data.goalProgress.surplusCents)}`
                      : ''}
                </p>
              </CardContent>
            </Card>
          ) : null}

          {/* Graficos Recharts */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Evolucao de Vendas Ganhas</CardTitle>
                <CardDescription>
                  Faturamento de oportunidades ganhas com fechamento no periodo selecionado
                </CardDescription>
              </CardHeader>
              <CardContent>
                {!hasAnySalesInPeriod ? (
                  <EmptyState
                    icon={<TrendingUp className="h-5 w-5" aria-hidden="true" />}
                    title="Sem fechamentos no periodo"
                    description="Movimente uma oportunidade para Ganho no Kanban para visualizar a curva real de vendas."
                    className="py-10"
                  />
                ) : (
                  <div className="h-72 w-full min-w-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart
                        data={data.revenueSeries}
                        margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                      >
                        <defs>
                          <linearGradient id="nexusRevGradient" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#8B5CF6" stopOpacity={0.35} />
                            <stop offset="95%" stopColor="#8B5CF6" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                        <XAxis
                          dataKey="label"
                          tick={{ fill: 'var(--text-secondary)', fontSize: 11 }}
                          tickLine={false}
                          axisLine={false}
                        />
                        <YAxis
                          width={68}
                          tick={{ fill: 'var(--text-secondary)', fontSize: 11 }}
                          tickLine={false}
                          axisLine={false}
                          tickFormatter={formatCompactBRLAxis}
                        />
                        <Tooltip content={<RevenueTooltip />} />
                        <Area
                          type="monotone"
                          dataKey="wonRevenueCents"
                          stroke="#8B5CF6"
                          strokeWidth={2}
                          fill="url(#nexusRevGradient)"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Distribuicao por Etapa do Funil</CardTitle>
                <CardDescription>
                  Volume financeiro por etapa (abertas atuais + ganhos/perdas do periodo)
                </CardDescription>
              </CardHeader>
              <CardContent>
                {data.funnelBreakdown.every((s) => s.dealsCount === 0) ? (
                  <EmptyState
                    icon={<Briefcase className="h-5 w-5" aria-hidden="true" />}
                    title="Funil sem oportunidades"
                    description="Cadastre uma oportunidade no CRM para acompanhar a distribuicao por etapa."
                    className="py-10"
                  />
                ) : (
                  <div className="h-72 w-full min-w-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={data.funnelBreakdown}
                        margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                        <XAxis
                          dataKey="stageName"
                          tick={{ fill: 'var(--text-secondary)', fontSize: 11 }}
                          tickLine={false}
                          axisLine={false}
                        />
                        <YAxis
                          width={68}
                          tick={{ fill: 'var(--text-secondary)', fontSize: 11 }}
                          tickLine={false}
                          axisLine={false}
                          tickFormatter={formatCompactBRLAxis}
                        />
                        <Tooltip content={<FunnelTooltip />} />
                        <Bar dataKey="totalAmountCents" radius={[6, 6, 0, 0]}>
                          {data.funnelBreakdown.map((entry) => (
                            <Cell key={entry.stageId} fill={entry.stageColor} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Proximas tarefas e pendencias */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <CalendarClock className="h-4 w-4 text-accent" aria-hidden="true" />
                <CardTitle>Proximas Tarefas e Follow-ups</CardTitle>
              </div>
              <CardDescription>
                Pendencias em aberto no seu escopo ordenadas por prazo
              </CardDescription>
            </CardHeader>
            <CardContent>
              {data.upcomingTasks.length === 0 ? (
                <div className="flex items-center gap-2 rounded-lg bg-elevated/50 p-4 text-sm text-muted">
                  <CheckCircle2 className="h-4 w-4 text-success" aria-hidden="true" />
                  Nenhuma tarefa pendente no momento.
                </div>
              ) : (
                <ul className="divide-y divide-border-subtle">
                  {data.upcomingTasks.map((task) => (
                    <li
                      key={task.id}
                      className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-ink">{task.title}</span>
                          {task.isOverdue ? (
                            <Badge variant="danger">
                              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                              Vencida
                            </Badge>
                          ) : null}
                          <Badge variant="outline">{DEAL_PRIORITY_LABELS[task.priority]}</Badge>
                        </div>
                        <p className="mt-0.5 text-xs text-muted">
                          Responsavel: {task.assigneeName}
                          {task.customerName ? ` • Cliente: ${task.customerName}` : ''}
                          {task.dealId && task.dealTitle ? (
                            <>
                              {' '}
                              •{' '}
                              <Link
                                to={`/crm/negocios/${task.dealId}`}
                                className="text-brand hover:underline"
                              >
                                {task.dealTitle}
                              </Link>
                            </>
                          ) : null}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 text-xs font-medium tabular-nums ${
                          task.isOverdue ? 'text-danger' : 'text-muted'
                        }`}
                      >
                        {formatDateTimeInTz(task.dueAt, timeZone)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
