import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Columns3, List, Plus, Search } from 'lucide-react';
import {
  DEAL_PRIORITIES,
  DEAL_PRIORITY_LABELS,
  formatCentsToBRL,
  type AssignableUserDto,
  type CustomerDto,
  type DataResponse,
  type DealDto,
  type KanbanBoardDto,
  type PaginatedResponse,
  type PipelineStageDto,
} from '@nexus/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/features/auth/auth-context';
import { useDebounce } from '@/hooks/use-debounce';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import { formatDateInTz } from '@/lib/date';
import { DealFormDialog } from './deal-form-dialog';
import { KanbanBoard } from './kanban-board';
import { LossReasonDialog } from './loss-reason-dialog';

export function CrmPage() {
  const { session } = useAuth();
  const { pushToast } = useToast();
  const queryClient = useQueryClient();

  const [view, setView] = useState<'kanban' | 'list'>('kanban');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [priorityFilter, setPriorityFilter] = useState('');
  const [ownerFilter, setOwnerFilter] = useState('');
  const [archivedFilter, setArchivedFilter] = useState<'active' | 'archived' | 'all'>('active');
  const [page, setPage] = useState(1);

  const [dealModalOpen, setDealModalOpen] = useState(false);
  const [movingDealId, setMovingDealId] = useState<string | null>(null);
  const [pendingLossMove, setPendingLossMove] = useState<{
    deal: DealDto;
    targetStage: PipelineStageDto;
  } | null>(null);

  const stagesQuery = useQuery({
    queryKey: ['pipeline', 'stages'],
    queryFn: async () => {
      const res = await apiRequest<DataResponse<PipelineStageDto[]>>('/pipeline/stages');
      return res.data;
    },
  });

  const assignableQuery = useQuery({
    queryKey: ['users', 'assignable'],
    queryFn: async () => {
      const res = await apiRequest<DataResponse<AssignableUserDto[]>>('/users/assignable');
      return res.data;
    },
  });

  const customersOptionsQuery = useQuery({
    queryKey: ['customers', 'options'],
    queryFn: async () => {
      const res = await apiRequest<PaginatedResponse<CustomerDto>>(
        '/customers?archived=active&pageSize=100',
      );
      return res.data;
    },
  });

  const kanbanQuery = useQuery({
    queryKey: ['deals', 'kanban', { debouncedSearch, priorityFilter, ownerFilter }],
    enabled: view === 'kanban',
    queryFn: async () => {
      const params = new URLSearchParams({ view: 'kanban', archived: 'active' });
      if (debouncedSearch) params.set('search', debouncedSearch);
      if (priorityFilter) params.set('priority', priorityFilter);
      if (ownerFilter) params.set('ownerId', ownerFilter);
      const res = await apiRequest<DataResponse<KanbanBoardDto>>(`/deals?${params.toString()}`);
      return res.data;
    },
  });

  const listQuery = useQuery({
    queryKey: ['deals', 'list', { debouncedSearch, priorityFilter, ownerFilter, archivedFilter, page }],
    enabled: view === 'list',
    queryFn: async () => {
      const params = new URLSearchParams({
        view: 'list',
        archived: archivedFilter,
        page: String(page),
        pageSize: '20',
      });
      if (debouncedSearch) params.set('search', debouncedSearch);
      if (priorityFilter) params.set('priority', priorityFilter);
      if (ownerFilter) params.set('ownerId', ownerFilter);
      return apiRequest<PaginatedResponse<DealDto>>(`/deals?${params.toString()}`);
    },
  });

  if (!session) return null;

  const timeZone = session.organization.timezone;
  const assignableUsers = assignableQuery.data ?? [];
  const stages = stagesQuery.data ?? [];
  const customers = customersOptionsQuery.data ?? [];

  const invalidateDeals = () => {
    void queryClient.invalidateQueries({ queryKey: ['deals'] });
    void queryClient.invalidateQueries({ queryKey: ['customers'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    void queryClient.invalidateQueries({ queryKey: ['goals'] });
    void queryClient.invalidateQueries({ queryKey: ['reports'] });
  };

  const executeMove = async (
    deal: DealDto,
    targetStage: PipelineStageDto,
    lossReason?: string,
    note?: string | null,
  ) => {
    setMovingDealId(deal.id);
    try {
      await apiRequest(`/deals/${deal.id}/move`, {
        method: 'POST',
        body: {
          toStageId: targetStage.id,
          ...(lossReason ? { lossReason } : {}),
          ...(note ? { note } : {}),
        },
      });
      pushToast({
        variant: 'success',
        title: `Movido para ${targetStage.name}`,
        description: `${deal.title} atualizado e registrado no historico.`,
      });
      setPendingLossMove(null);
      invalidateDeals();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Erro ao movimentar oportunidade',
        description: err instanceof ApiClientError ? err.message : 'Tente novamente.',
      });
    } finally {
      setMovingDealId(null);
    }
  };

  const handleRequestMove = (deal: DealDto, targetStage: PipelineStageDto) => {
    if (targetStage.type === 'LOST') {
      setPendingLossMove({ deal, targetStage });
      return;
    }
    void executeMove(deal, targetStage);
  };

  return (
    <div className="min-w-0 space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">CRM e Funil de Vendas</h1>
          <p className="text-sm text-muted">
            Arraste cards no Kanban ou use o seletor acessivel de etapa em cada oportunidade.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-border-subtle bg-surface p-1">
            <Button
              variant={view === 'kanban' ? 'primary' : 'ghost'}
              size="sm"
              onClick={() => setView('kanban')}
            >
              <Columns3 className="h-4 w-4" aria-hidden="true" />
              Kanban
            </Button>
            <Button
              variant={view === 'list' ? 'primary' : 'ghost'}
              size="sm"
              onClick={() => setView('list')}
            >
              <List className="h-4 w-4" aria-hidden="true" />
              Lista
            </Button>
          </div>

          <Button onClick={() => setDealModalOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Nova oportunidade
          </Button>
        </div>
      </div>

      {/* Filtros + Resumo do Pipeline */}
      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-12">
            <div className="relative sm:col-span-2 lg:col-span-4">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
                aria-hidden="true"
              />
              <Input
                aria-label="Buscar oportunidades"
                placeholder="Buscar por titulo ou nome do cliente..."
                className="pl-9"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <div className="lg:col-span-3">
              <Select
                aria-label="Filtrar por prioridade"
                value={priorityFilter}
                onChange={(e) => {
                  setPriorityFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">Todas as prioridades</option>
                {DEAL_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {DEAL_PRIORITY_LABELS[p]}
                  </option>
                ))}
              </Select>
            </div>

            {assignableUsers.length > 1 ? (
              <div className={view === 'list' ? 'lg:col-span-3' : 'lg:col-span-5'}>
                <Select
                  aria-label="Filtrar por responsavel"
                  value={ownerFilter}
                  onChange={(e) => {
                    setOwnerFilter(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">Todos responsaveis</option>
                  {assignableUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </Select>
              </div>
            ) : null}

            {view === 'list' ? (
              <div className={assignableUsers.length > 1 ? 'sm:col-span-2 lg:col-span-2' : 'lg:col-span-5'}>
                <Select
                  aria-label="Filtrar por status"
                  value={archivedFilter}
                  onChange={(e) => {
                    setArchivedFilter(e.target.value as 'active' | 'archived' | 'all');
                    setPage(1);
                  }}
                >
                  <option value="active">Ativos</option>
                  <option value="archived">Arquivados</option>
                  <option value="all">Todos</option>
                </Select>
              </div>
            ) : null}
          </div>

          {view === 'kanban' && kanbanQuery.data ? (
            <div className="flex flex-wrap items-center gap-4 border-t border-border-subtle/70 pt-3 text-xs text-muted">
              <span>
                Negocios no quadro:{' '}
                <strong className="tabular-nums text-ink">{kanbanQuery.data.totalDeals}</strong>
              </span>
              <span>
                Pipeline em aberto:{' '}
                <strong className="tabular-nums text-success">
                  {formatCentsToBRL(kanbanQuery.data.totalOpenAmountCents)}
                </strong>
              </span>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Visao Kanban */}
      {view === 'kanban' ? (
        kanbanQuery.isLoading ? (
          <div className="flex gap-4 overflow-hidden">
            <Skeleton className="h-80 w-72 shrink-0" />
            <Skeleton className="h-80 w-72 shrink-0" />
            <Skeleton className="h-80 w-72 shrink-0" />
          </div>
        ) : kanbanQuery.isError || !kanbanQuery.data ? (
          <Card>
            <CardContent className="p-6 text-center text-sm text-danger">
              Nao foi possivel carregar o funil Kanban.
            </CardContent>
          </Card>
        ) : (
          <KanbanBoard
            board={kanbanQuery.data}
            timeZone={timeZone}
            movingDealId={movingDealId}
            onRequestMove={handleRequestMove}
          />
        )
      ) : listQuery.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : (listQuery.data?.data.length ?? 0) === 0 ? (
        <EmptyState
          title="Nenhuma oportunidade encontrada"
          description="Crie uma nova oportunidade ou ajuste os filtros ativos."
          action={
            <Button onClick={() => setDealModalOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Nova oportunidade
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          <div className="overflow-x-auto rounded-xl border border-border-subtle bg-surface">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border-subtle bg-elevated/60 text-xs uppercase text-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">Oportunidade</th>
                  <th className="px-4 py-3 font-medium">Cliente</th>
                  <th className="px-4 py-3 font-medium">Etapa</th>
                  <th className="px-4 py-3 font-medium">Valor</th>
                  <th className="px-4 py-3 font-medium">Responsavel</th>
                  <th className="px-4 py-3 font-medium">Previsao</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {listQuery.data!.data.map((deal) => (
                  <tr key={deal.id} className="hover:bg-elevated/40">
                    <td className="px-4 py-3">
                      <Link
                        to={`/crm/negocios/${deal.id}`}
                        className="font-semibold text-ink hover:text-brand"
                      >
                        {deal.title}
                      </Link>
                      {deal.archivedAt ? (
                        <Badge variant="outline" className="ml-2">
                          Arquivado
                        </Badge>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted">{deal.customerName}</td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: deal.stageColor }}
                          aria-hidden="true"
                        />
                        {deal.stageName}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-semibold tabular-nums">
                      {formatCentsToBRL(deal.amountCents)}
                    </td>
                    <td className="px-4 py-3 text-xs text-ink">{deal.ownerName}</td>
                    <td className="px-4 py-3 text-xs tabular-nums text-muted">
                      {formatDateInTz(deal.expectedCloseAt, timeZone)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {listQuery.data && listQuery.data.meta.totalPages > 1 ? (
            <div className="flex items-center justify-between text-xs text-muted">
              <span className="tabular-nums">
                Pagina {listQuery.data.meta.page} de {listQuery.data.meta.totalPages}
              </span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Anterior
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= listQuery.data.meta.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Proxima
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      )}

      <DealFormDialog
        open={dealModalOpen}
        onClose={() => setDealModalOpen(false)}
        customers={customers}
        stages={stages}
        assignableUsers={assignableUsers}
        canChooseOwner={session.user.role !== 'CONSULTANT'}
        currentUserId={session.user.id}
        onSaved={invalidateDeals}
      />

      <LossReasonDialog
        open={Boolean(pendingLossMove)}
        dealTitle={pendingLossMove?.deal.title ?? ''}
        stageName={pendingLossMove?.targetStage.name ?? ''}
        isLoading={Boolean(movingDealId)}
        onClose={() => setPendingLossMove(null)}
        onConfirm={(lossReason, note) => {
          if (pendingLossMove) {
            void executeMove(pendingLossMove.deal, pendingLossMove.targetStage, lossReason, note);
          }
        }}
      />
    </div>
  );
}
