import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, Award, Pencil, Plus, Target } from 'lucide-react';
import {
  DASHBOARD_PERIOD_PRESET_LABELS,
  formatCentsToBRL,
  GOAL_SCOPE_LABELS,
  GOAL_SCOPES,
  USER_ROLE_LABELS,
  type AssignableUserDto,
  type DashboardPeriodPreset,
  type DataResponse,
  type GoalScope,
  type GoalsOverviewResponseDto,
  type GoalWithProgressDto,
} from '@nexus/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/features/auth/auth-context';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import { formatDateInTz } from '@/lib/date';
import { GoalFormDialog } from './goal-form-dialog';

const PERIOD_OPTIONS: DashboardPeriodPreset[] = ['current_month', 'previous_month', '30d', '7d'];

function scopeBadgeVariant(scope: GoalScope) {
  if (scope === 'ORGANIZATION') return 'primary';
  if (scope === 'TEAM') return 'secondary';
  return 'outline';
}

export function GoalsPage() {
  const { session } = useAuth();
  const { pushToast } = useToast();
  const queryClient = useQueryClient();

  const [preset, setPreset] = useState<DashboardPeriodPreset>('current_month');
  const [scopeFilter, setScopeFilter] = useState<string>('');
  const [formOpen, setFormOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<GoalWithProgressDto | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<GoalWithProgressDto | null>(null);
  const [archiveLoading, setArchiveLoading] = useState(false);

  const assignableQuery = useQuery({
    queryKey: ['users', 'assignable'],
    queryFn: async () => {
      const res = await apiRequest<DataResponse<AssignableUserDto[]>>('/users/assignable');
      return res.data;
    },
  });

  const goalsQuery = useQuery({
    queryKey: ['goals', { preset, scopeFilter }],
    queryFn: async () => {
      const params = new URLSearchParams({ preset });
      if (scopeFilter) params.set('scope', scopeFilter);
      const res = await apiRequest<DataResponse<GoalsOverviewResponseDto>>(
        `/goals?${params.toString()}`,
      );
      return res.data;
    },
  });

  if (!session) return null;

  const timeZone = session.organization.timezone;
  const canCreateGoals = session.permissions.canManageTeamGoals;
  const data = goalsQuery.data;
  const goals = data?.goals ?? [];
  const ranking = data?.ranking ?? [];

  const canManageSpecificGoal = (goal: GoalWithProgressDto): boolean => {
    if (session.user.role === 'ADMIN') return true;
    if (session.user.role === 'MANAGER') {
      return goal.scope !== 'ORGANIZATION';
    }
    return false;
  };

  const refreshAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['goals'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const handleConfirmArchive = async () => {
    if (!archiveTarget) return;
    setArchiveLoading(true);
    try {
      await apiRequest(`/goals/${archiveTarget.id}/archive`, { method: 'POST' });
      pushToast({
        variant: 'success',
        title: 'Meta arquivada',
        description: 'A meta foi arquivada sem alterar historico de vendas.',
      });
      setArchiveTarget(null);
      refreshAll();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Nao foi possivel arquivar',
        description: err instanceof ApiClientError ? err.message : 'Tente novamente.',
      });
    } finally {
      setArchiveLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Metas e Ranking</h1>
          <p className="text-sm text-muted">
            Acompanhe atingimento individual, de equipe e organizacional com projecao linear e
            ranking comercial.
          </p>
        </div>

        {canCreateGoals ? (
          <Button
            onClick={() => {
              setEditingGoal(null);
              setFormOpen(true);
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Nova meta
          </Button>
        ) : null}
      </div>

      {/* Filtros */}
      <Card>
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {PERIOD_OPTIONS.map((p) => (
              <Button
                key={p}
                size="sm"
                variant={preset === p ? 'primary' : 'outline'}
                onClick={() => setPreset(p)}
              >
                {DASHBOARD_PERIOD_PRESET_LABELS[p]}
              </Button>
            ))}
          </div>

          <Select
            aria-label="Filtrar metas por escopo"
            value={scopeFilter}
            onChange={(e) => setScopeFilter(e.target.value)}
            className="w-48"
          >
            <option value="">Todos os escopos</option>
            {GOAL_SCOPES.map((s) => (
              <option key={s} value={s}>
                {GOAL_SCOPE_LABELS[s]}
              </option>
            ))}
          </Select>
        </CardContent>
      </Card>

      {goalsQuery.isLoading ? (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            <Skeleton className="h-44 w-full" />
            <Skeleton className="h-44 w-full" />
            <Skeleton className="h-44 w-full" />
          </div>
          <Skeleton className="h-56 w-full" />
        </div>
      ) : (
        <>
          {/* Cards de Metas */}
          {goals.length === 0 ? (
            <EmptyState
              icon={<Target className="h-5 w-5" aria-hidden="true" />}
              title="Nenhuma meta ativa neste periodo"
              description={
                canCreateGoals
                  ? 'Cadastre metas coletivas ou individuais para acompanhar percentual atingido, saldo e projecao.'
                  : 'Nenhuma meta individual foi definida para o seu usuario neste periodo.'
              }
              action={
                canCreateGoals ? (
                  <Button
                    onClick={() => {
                      setEditingGoal(null);
                      setFormOpen(true);
                    }}
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Cadastrar primeira meta
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {goals.map((goal) => {
                const title =
                  goal.scope === 'ORGANIZATION'
                    ? session.organization.name
                    : goal.scope === 'TEAM'
                      ? `Equipe ${goal.managerName ?? '—'}`
                      : (goal.userName ?? 'Consultor');
                const pct = goal.percentage ?? 0;
                const clampedBar = Math.min(pct, 100);
                const editable = canManageSpecificGoal(goal);

                return (
                  <Card key={goal.id}>
                    <CardHeader className="pb-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <Badge variant={scopeBadgeVariant(goal.scope)}>
                            {GOAL_SCOPE_LABELS[goal.scope]}
                          </Badge>
                          <CardTitle className="mt-2 truncate">{title}</CardTitle>
                          <CardDescription className="text-xs tabular-nums">
                            {formatDateInTz(`${goal.startDate}T12:00:00Z`, timeZone)} a{' '}
                            {formatDateInTz(`${goal.endDate}T12:00:00Z`, timeZone)}
                          </CardDescription>
                        </div>

                        {editable ? (
                          <div className="flex gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Editar meta"
                              aria-label={`Editar meta ${title}`}
                              onClick={() => {
                                setEditingGoal(goal);
                                setFormOpen(true);
                              }}
                            >
                              <Pencil className="h-4 w-4" aria-hidden="true" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Arquivar meta"
                              aria-label={`Arquivar meta ${title}`}
                              onClick={() => setArchiveTarget(goal)}
                            >
                              <Archive className="h-4 w-4 text-warning" aria-hidden="true" />
                            </Button>
                          </div>
                        ) : null}
                      </div>
                    </CardHeader>

                    <CardContent className="space-y-3">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-lg font-bold tabular-nums text-ink">
                          {formatCentsToBRL(goal.achievedCents)}
                        </span>
                        <span className="text-sm font-semibold tabular-nums text-brand">
                          {goal.percentage !== null
                            ? `${goal.percentage.toFixed(1).replace('.', ',')}%`
                            : '—'}
                        </span>
                      </div>

                      <div
                        className="h-2 w-full overflow-hidden rounded-full bg-elevated"
                        role="progressbar"
                        aria-valuenow={Math.round(clampedBar)}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        <div
                          className={`h-full rounded-full transition-all ${
                            pct >= 100 ? 'bg-success' : 'bg-brand'
                          }`}
                          style={{ width: `${clampedBar}%` }}
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs text-muted">
                        <div>
                          <span className="block text-[11px]">Meta alvo</span>
                          <strong className="tabular-nums text-ink">
                            {formatCentsToBRL(goal.targetCents)}
                          </strong>
                        </div>
                        <div className="text-right">
                          <span className="block text-[11px]">
                            {goal.surplusCents > 0 ? 'Superavit' : 'Saldo restante'}
                          </span>
                          <strong
                            className={`tabular-nums ${
                              goal.surplusCents > 0 ? 'text-success' : 'text-ink'
                            }`}
                          >
                            {formatCentsToBRL(
                              goal.surplusCents > 0 ? goal.surplusCents : goal.remainingCents,
                            )}
                          </strong>
                        </div>
                      </div>

                      {goal.projectedCents !== null ? (
                        <div className="flex items-center justify-between gap-2 rounded-lg bg-elevated/60 px-3 py-2 text-xs">
                          <span className="text-muted">
                            Projecao:{' '}
                            <strong className="tabular-nums text-ink">
                              {formatCentsToBRL(goal.projectedCents)}
                            </strong>
                          </span>
                          {goal.isEstimate ? (
                            <Badge variant="warning">Estimativa</Badge>
                          ) : (
                            <Badge variant="success">Final</Badge>
                          )}
                        </div>
                      ) : null}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}

          {/* Ranking Comercial */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Award className="h-4 w-4 text-warning" aria-hidden="true" />
                <CardTitle>Ranking Comercial</CardTitle>
              </div>
              <CardDescription>
                Ordenado por vendas ganhas no periodo (desempate: taxa de conversao e quantidade de
                ganhos)
              </CardDescription>
            </CardHeader>
            <CardContent>
              {ranking.length === 0 ? (
                <p className="text-sm text-muted">Nenhum vendedor ativo no escopo selecionado.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-border-subtle text-xs uppercase text-muted">
                      <tr>
                        <th className="py-2.5 pr-3 font-medium">Pos.</th>
                        <th className="py-2.5 px-3 font-medium">Consultor</th>
                        <th className="py-2.5 px-3 font-medium">Equipe / Gerente</th>
                        <th className="py-2.5 px-3 font-medium text-right">Vendas ganhas</th>
                        <th className="py-2.5 px-3 font-medium text-right">Conversao</th>
                        <th className="py-2.5 px-3 font-medium text-right">Pipeline aberto</th>
                        <th className="py-2.5 pl-3 font-medium text-right">Meta individual</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle/70">
                      {ranking.map((item) => (
                        <tr key={item.userId} className="hover:bg-elevated/40">
                          <td className="py-3 pr-3 font-bold tabular-nums">
                            <Badge
                              variant={
                                item.rank === 1
                                  ? 'warning'
                                  : item.rank === 2
                                    ? 'secondary'
                                    : item.rank === 3
                                      ? 'primary'
                                      : 'outline'
                              }
                            >
                              #{item.rank}
                            </Badge>
                          </td>
                          <td className="py-3 px-3">
                            <p className="font-semibold text-ink">{item.name}</p>
                            <p className="text-xs text-muted">{USER_ROLE_LABELS[item.role]}</p>
                          </td>
                          <td className="py-3 px-3 text-xs text-muted">
                            {item.managerName ?? '—'}
                          </td>
                          <td className="py-3 px-3 text-right font-bold tabular-nums text-success">
                            {formatCentsToBRL(item.wonRevenueCents)}
                            <span className="block text-[11px] font-normal text-muted">
                              {item.wonCount}G / {item.lostCount}P
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right tabular-nums">
                            {item.conversionRate.toFixed(1).replace('.', ',')}%
                          </td>
                          <td className="py-3 px-3 text-right tabular-nums">
                            {formatCentsToBRL(item.openPipelineCents)}
                          </td>
                          <td className="py-3 pl-3 text-right tabular-nums">
                            {item.goalPercentage !== null ? (
                              <span className="font-semibold text-brand">
                                {item.goalPercentage.toFixed(1).replace('.', ',')}%
                              </span>
                            ) : (
                              <span className="text-xs text-muted">Sem meta</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}

      <GoalFormDialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        editingGoal={editingGoal}
        actorRole={session.user.role}
        actorUserId={session.user.id}
        assignableUsers={assignableQuery.data ?? []}
        defaultStartDate={data?.period.startDate ?? new Date().toISOString().slice(0, 10)}
        defaultEndDate={data?.period.endDate ?? new Date().toISOString().slice(0, 10)}
        onSaved={refreshAll}
      />

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        onConfirm={handleConfirmArchive}
        isLoading={archiveLoading}
        title="Arquivar meta?"
        confirmLabel="Arquivar meta"
        description="Esta meta sera arquivada logicamente e deixara de aparecer no painel ativo."
      />
    </div>
  );
}
