import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRightLeft,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  UserCheck,
  UserMinus,
  Users,
} from 'lucide-react';
import {
  DASHBOARD_PERIOD_PRESET_LABELS,
  formatCentsToBRL,
  USER_ROLE_LABELS,
  type DashboardPeriodPreset,
  type DataResponse,
  type PaginatedResponse,
  type TeamsOverviewDto,
  type UserListItemDto,
} from '@nexus/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/features/auth/auth-context';
import { useDebounce } from '@/hooks/use-debounce';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import { UserFormDialog } from './user-form-dialog';

const PERIOD_OPTIONS: DashboardPeriodPreset[] = ['current_month', 'previous_month', '30d', '7d'];

export function TeamsPage() {
  const { session } = useAuth();
  const { pushToast } = useToast();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<'teams' | 'users'>('teams');
  const [preset, setPreset] = useState<DashboardPeriodPreset>('current_month');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [activeFilter, setActiveFilter] = useState<'all' | 'true' | 'false'>('all');

  const [userFormOpen, setUserFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserListItemDto | null>(null);
  const [toggleTarget, setToggleTarget] = useState<UserListItemDto | null>(null);
  const [redistOpen, setRedistOpen] = useState(false);
  const [fromUserId, setFromUserId] = useState('');
  const [toUserId, setToUserId] = useState('');
  const [includeOpenDeals, setIncludeOpenDeals] = useState(true);
  const [redistNote, setRedistNote] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  const teamsQuery = useQuery({
    queryKey: ['teams', { preset }],
    queryFn: async () => {
      const res = await apiRequest<DataResponse<TeamsOverviewDto>>(`/teams?preset=${preset}`);
      return res.data;
    },
  });

  const usersQuery = useQuery({
    queryKey: ['users', { debouncedSearch, activeFilter }],
    queryFn: async () => {
      const params = new URLSearchParams({ active: activeFilter, pageSize: '100' });
      if (debouncedSearch) params.set('search', debouncedSearch);
      return apiRequest<PaginatedResponse<UserListItemDto>>(`/users?${params.toString()}`);
    },
  });

  if (!session) return null;

  const canManageUsers = session.permissions.canManageUsers;
  const users = usersQuery.data?.data ?? [];
  const activeUsers = users.filter((u) => u.active);
  const teams = teamsQuery.data?.teams ?? [];

  const refreshAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['teams'] });
    void queryClient.invalidateQueries({ queryKey: ['users'] });
    void queryClient.invalidateQueries({ queryKey: ['customers'] });
    void queryClient.invalidateQueries({ queryKey: ['deals'] });
  };

  const handleConfirmToggleActive = async () => {
    if (!toggleTarget) return;
    setActionLoading(true);
    const nextActive = !toggleTarget.active;
    try {
      await apiRequest(`/users/${toggleTarget.id}`, {
        method: 'PATCH',
        body: { active: nextActive },
      });
      pushToast({
        variant: 'success',
        title: nextActive ? 'Conta reativada' : 'Conta desativada',
        description: nextActive
          ? `${toggleTarget.name} ja pode acessar novamente.`
          : `Sessoes de ${toggleTarget.name} foram revogadas imediatamente.`,
      });
      setToggleTarget(null);
      refreshAll();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Nao foi possivel atualizar a conta',
        description: err instanceof ApiClientError ? err.message : 'Tente novamente.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  const openRedistributeModal = (sourceId?: string) => {
    const initialFrom = sourceId ?? users[0]?.id ?? '';
    const initialTo = activeUsers.find((u) => u.id !== initialFrom)?.id ?? '';
    setFromUserId(initialFrom);
    setToUserId(initialTo);
    setIncludeOpenDeals(true);
    setRedistNote('');
    setRedistOpen(true);
  };

  const handleRedistributeSubmit = async () => {
    if (!fromUserId || !toUserId || fromUserId === toUserId) return;
    setActionLoading(true);
    try {
      const res = await apiRequest<
        DataResponse<{ transferredCustomersCount: number; transferredDealsCount: number }>
      >('/users/redistribute', {
        method: 'POST',
        body: {
          fromUserId,
          toUserId,
          includeOpenDeals,
          note: redistNote.trim() || null,
        },
      });
      pushToast({
        variant: 'success',
        title: 'Carteira redistribuida',
        description: `${res.data.transferredCustomersCount} cliente(s) e ${res.data.transferredDealsCount} negocio(s) aberto(s) transferidos preservando o historico.`,
      });
      setRedistOpen(false);
      refreshAll();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Erro ao redistribuir carteira',
        description: err instanceof ApiClientError ? err.message : 'Tente novamente.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Equipes e Usuarios</h1>
          <p className="text-sm text-muted">
            Acompanhe desempenho individual, gerencie acessos e redistribua carteiras preservando o
            historico.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeUsers.length > 1 ? (
            <Button variant="outline" onClick={() => openRedistributeModal()}>
              <ArrowRightLeft className="h-4 w-4" aria-hidden="true" />
              Redistribuir carteira
            </Button>
          ) : null}

          {canManageUsers ? (
            <Button
              onClick={() => {
                setEditingUser(null);
                setUserFormOpen(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Novo usuario
            </Button>
          ) : null}
        </div>
      </div>

      {/* Abas + Seletor de Periodo */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex rounded-lg border border-border-subtle bg-surface p-1 self-start">
          <Button
            size="sm"
            variant={tab === 'teams' ? 'primary' : 'ghost'}
            onClick={() => setTab('teams')}
          >
            <Users className="h-4 w-4" aria-hidden="true" />
            Desempenho por Equipe
          </Button>
          <Button
            size="sm"
            variant={tab === 'users' ? 'primary' : 'ghost'}
            onClick={() => setTab('users')}
          >
            Contas e Permissoes ({users.length})
          </Button>
        </div>

        {tab === 'teams' ? (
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
        ) : null}
      </div>

      {/* Aba Equipes */}
      {tab === 'teams' ? (
        teamsQuery.isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-48 w-full" />
            <Skeleton className="h-48 w-full" />
          </div>
        ) : teams.length === 0 ? (
          <EmptyState
            icon={<Users className="h-5 w-5" aria-hidden="true" />}
            title="Nenhuma equipe encontrada"
            description="Cadastre gerentes e vincule consultores para acompanhar indicadores consolidados."
          />
        ) : (
          <div className="space-y-5">
            {teams.map((team) => (
              <Card key={team.id}>
                <CardHeader>
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <CardTitle>{team.name}</CardTitle>
                      <CardDescription>
                        {team.members.length} membro(s) • Vendas ganhas:{' '}
                        <strong className="tabular-nums text-success">
                          {formatCentsToBRL(team.totals.wonRevenueCents)}
                        </strong>{' '}
                        • Conversao:{' '}
                        <strong className="tabular-nums text-ink">
                          {team.totals.conversionRate.toFixed(1).replace('.', ',')}%
                        </strong>{' '}
                        • Pipeline aberto:{' '}
                        <strong className="tabular-nums text-brand">
                          {formatCentsToBRL(team.totals.openPipelineCents)}
                        </strong>
                      </CardDescription>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-border-subtle text-xs uppercase text-muted">
                        <tr>
                          <th className="py-2.5 pr-4 font-medium">Membro</th>
                          <th className="py-2.5 px-3 font-medium">Perfil</th>
                          <th className="py-2.5 px-3 font-medium text-right">Vendas ganhas</th>
                          <th className="py-2.5 px-3 font-medium text-right">Conversao</th>
                          <th className="py-2.5 px-3 font-medium text-right">Pipeline aberto</th>
                          <th className="py-2.5 pl-3 font-medium text-right">Clientes ativos</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border-subtle/70">
                        {team.members.map((m) => (
                          <tr key={m.userId} className="hover:bg-elevated/40">
                            <td className="py-3 pr-4">
                              <p className="font-medium text-ink">
                                {m.name}
                                {!m.active ? (
                                  <Badge variant="outline" className="ml-2">
                                    Inativo
                                  </Badge>
                                ) : null}
                              </p>
                              <p className="text-xs text-muted">{m.email}</p>
                            </td>
                            <td className="py-3 px-3">
                              <Badge variant={m.role === 'MANAGER' ? 'secondary' : 'outline'}>
                                {USER_ROLE_LABELS[m.role]}
                              </Badge>
                            </td>
                            <td className="py-3 px-3 text-right font-semibold tabular-nums text-success">
                              {formatCentsToBRL(m.wonRevenueCents)}
                              <span className="block text-[11px] font-normal text-muted">
                                {m.wonCount} ganho(s)
                              </span>
                            </td>
                            <td className="py-3 px-3 text-right tabular-nums">
                              {m.conversionRate.toFixed(1).replace('.', ',')}%
                            </td>
                            <td className="py-3 px-3 text-right tabular-nums text-ink">
                              {formatCentsToBRL(m.openPipelineCents)}
                              <span className="block text-[11px] text-muted">
                                {m.openDealsCount} aberto(s)
                              </span>
                            </td>
                            <td className="py-3 pl-3 text-right tabular-nums">
                              {m.activeCustomersCount}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )
      ) : (
        /* Aba Usuarios e Contas */
        <div className="space-y-4">
          <Card>
            <CardContent className="p-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="relative sm:col-span-2">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
                    aria-hidden="true"
                  />
                  <Input
                    aria-label="Buscar usuarios"
                    placeholder="Buscar por nome ou e-mail..."
                    className="pl-9"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
                <Select
                  aria-label="Filtrar contas por status"
                  value={activeFilter}
                  onChange={(e) => setActiveFilter(e.target.value as 'all' | 'true' | 'false')}
                >
                  <option value="all">Todas as contas</option>
                  <option value="true">Somente ativos</option>
                  <option value="false">Somente inativos</option>
                </Select>
              </div>
            </CardContent>
          </Card>

          <div className="overflow-x-auto rounded-xl border border-border-subtle bg-surface">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border-subtle bg-elevated/60 text-xs uppercase text-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">Usuario</th>
                  <th className="px-4 py-3 font-medium">Perfil</th>
                  <th className="px-4 py-3 font-medium">Gerente</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-center">Carteira</th>
                  <th className="px-4 py-3 font-medium text-right">Acoes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-elevated/40">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-ink">{u.name}</p>
                      <p className="text-xs text-muted">{u.email}</p>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={u.role === 'ADMIN' ? 'primary' : 'outline'}>
                        {USER_ROLE_LABELS[u.role]}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-xs text-muted">{u.managerName ?? '—'}</td>
                    <td className="px-4 py-3">
                      <Badge variant={u.active ? 'success' : 'danger'}>
                        {u.active ? 'Ativo' : 'Inativo'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-center text-xs tabular-nums text-muted">
                      {u.activeCustomersCount} cli • {u.openDealsCount} neg
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        {activeUsers.length > 1 &&
                        (u.activeCustomersCount > 0 || u.openDealsCount > 0) ? (
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Redistribuir carteira"
                            aria-label={`Redistribuir carteira de ${u.name}`}
                            onClick={() => openRedistributeModal(u.id)}
                          >
                            <ArrowRightLeft className="h-4 w-4" aria-hidden="true" />
                          </Button>
                        ) : null}

                        {canManageUsers ? (
                          <>
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Editar usuario"
                              aria-label={`Editar ${u.name}`}
                              onClick={() => {
                                setEditingUser(u);
                                setUserFormOpen(true);
                              }}
                            >
                              <Pencil className="h-4 w-4" aria-hidden="true" />
                            </Button>

                            {u.id !== session.user.id ? (
                              <Button
                                variant="ghost"
                                size="icon"
                                title={u.active ? 'Desativar conta' : 'Reativar conta'}
                                aria-label={
                                  u.active ? `Desativar ${u.name}` : `Reativar ${u.name}`
                                }
                                onClick={() => setToggleTarget(u)}
                              >
                                {u.active ? (
                                  <UserMinus className="h-4 w-4 text-danger" aria-hidden="true" />
                                ) : (
                                  <UserCheck className="h-4 w-4 text-success" aria-hidden="true" />
                                )}
                              </Button>
                            ) : null}
                          </>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Criar / Editar Usuario */}
      <UserFormDialog
        open={userFormOpen}
        onClose={() => setUserFormOpen(false)}
        editingUser={editingUser}
        managers={users}
        onSaved={refreshAll}
      />

      {/* Confirmar Desativar / Reativar */}
      <ConfirmDialog
        open={Boolean(toggleTarget)}
        onClose={() => setToggleTarget(null)}
        onConfirm={handleConfirmToggleActive}
        isLoading={actionLoading}
        variant={toggleTarget?.active ? 'danger' : 'primary'}
        title={toggleTarget?.active ? 'Desativar conta?' : 'Reativar conta?'}
        confirmLabel={toggleTarget?.active ? 'Desativar conta' : 'Reativar conta'}
        description={
          toggleTarget?.active
            ? `Ao desativar "${toggleTarget.name}", todas as sessoes ativas serao revogadas imediatamente. O historico comercial permanece preservado e voce podera redistribuir a carteira.`
            : `Deseja reativar o acesso de "${toggleTarget?.name ?? ''}"?`
        }
      />

      {/* Modal Redistribuir Carteira */}
      <Dialog
        open={redistOpen}
        onClose={() => setRedistOpen(false)}
        title="Redistribuir carteira comercial"
        description="Transfere clientes ativos e oportunidades em aberto preservando todo o historico e interacoes."
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-2 rounded-lg bg-elevated/60 p-3 text-xs text-muted">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
            <span>
              Negocios ja ganhos ou perdidos permanecem vinculados ao consultor original para
              preservar o historico de indicadores passados.
            </span>
          </div>

          <div>
            <Label htmlFor="redist-from">Transferir carteira DE</Label>
            <Select
              id="redist-from"
              value={fromUserId}
              onChange={(e) => setFromUserId(e.target.value)}
            >
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} {!u.active ? '(Inativo)' : ''} — {u.activeCustomersCount} cli /{' '}
                  {u.openDealsCount} neg
                </option>
              ))}
            </Select>
          </div>

          <div>
            <Label htmlFor="redist-to">Para o responsavel ativo</Label>
            <Select
              id="redist-to"
              value={toUserId}
              onChange={(e) => setToUserId(e.target.value)}
            >
              <option value="">Selecione o destino...</option>
              {activeUsers
                .filter((u) => u.id !== fromUserId)
                .map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({USER_ROLE_LABELS[u.role]})
                  </option>
                ))}
            </Select>
          </div>

          <label className="flex items-center gap-2 text-sm text-ink cursor-pointer">
            <input
              type="checkbox"
              checked={includeOpenDeals}
              onChange={(e) => setIncludeOpenDeals(e.target.checked)}
              className="h-4 w-4 accent-brand"
            />
            Transferir tambem oportunidades em aberto
          </label>

          <div>
            <Label htmlFor="redist-note">Observacao (opcional)</Label>
            <Textarea
              id="redist-note"
              value={redistNote}
              onChange={(e) => setRedistNote(e.target.value)}
              placeholder="Ex.: Ferias, desligamento ou rebalanceamento de regiao..."
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRedistOpen(false)} disabled={actionLoading}>
              Cancelar
            </Button>
            <Button
              onClick={handleRedistributeSubmit}
              isLoading={actionLoading}
              disabled={!fromUserId || !toUserId || fromUserId === toUserId}
            >
              Confirmar redistribuicao
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
