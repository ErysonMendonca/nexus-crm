import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import {
  Archive,
  ArrowLeft,
  ArrowRight,
  ArrowRightLeft,
  Calendar,
  History,
  Pencil,
  RotateCcw,
  User,
} from 'lucide-react';
import {
  DEAL_PRIORITY_LABELS,
  formatCentsToBRL,
  type AssignableUserDto,
  type DataResponse,
  type DealDto,
  type DealHistoryItemDto,
  type InteractionDto,
  type PipelineStageDto,
} from '@nexus/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/features/auth/auth-context';
import { InteractionTimeline } from '@/features/interactions/interaction-timeline';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import { formatDateInTz, formatDateTimeInTz } from '@/lib/date';
import { DealFormDialog } from './deal-form-dialog';
import { LossReasonDialog } from './loss-reason-dialog';

interface DealDetailPayload {
  deal: DealDto;
  history: DealHistoryItemDto[];
  interactions: InteractionDto[];
}

function describeHistoryEvent(item: DealHistoryItemDto): string {
  switch (item.eventType) {
    case 'CREATED':
      return `Oportunidade criada na etapa "${item.toStageName ?? '—'}"`;
    case 'REOPENED':
      return `Reaberta de "${item.fromStageName ?? '—'}" para "${item.toStageName ?? '—'}"`;
    case 'STAGE_CHANGED':
      return `Movida de "${item.fromStageName ?? '—'}" para "${item.toStageName ?? '—'}"`;
    case 'OWNER_CHANGED':
      return `Responsavel transferido de ${item.fromOwnerName ?? '—'} para ${item.toOwnerName ?? '—'}`;
    case 'ARCHIVED':
      return 'Oportunidade arquivada logicamente';
    case 'RESTORED':
      return 'Oportunidade restaurada para o funil ativo';
  }
}

export function DealDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { session } = useAuth();
  const { pushToast } = useToast();
  const queryClient = useQueryClient();

  const [editOpen, setEditOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [transferOwnerId, setTransferOwnerId] = useState('');
  const [transferNote, setTransferNote] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [pendingLossStage, setPendingLossStage] = useState<PipelineStageDto | null>(null);

  const detailQuery = useQuery({
    queryKey: ['deals', 'detail', id],
    enabled: Boolean(id),
    queryFn: async () => {
      const res = await apiRequest<DataResponse<DealDetailPayload>>(`/deals/${id}`);
      return res.data;
    },
  });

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

  if (!session) return null;

  if (detailQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (detailQuery.isError || !detailQuery.data) {
    return (
      <EmptyState
        title="Oportunidade nao encontrada"
        description="Este negocio nao existe ou nao pertence ao seu escopo autorizado."
        action={
          <Link to="/crm">
            <Button variant="outline">Voltar para o CRM</Button>
          </Link>
        }
      />
    );
  }

  const { deal, history, interactions } = detailQuery.data;
  const stages = stagesQuery.data ?? [];
  const assignableUsers = assignableQuery.data ?? [];
  const timeZone = session.organization.timezone;

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['deals', 'detail', id] });
    void queryClient.invalidateQueries({ queryKey: ['deals'] });
    void queryClient.invalidateQueries({ queryKey: ['customers'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    void queryClient.invalidateQueries({ queryKey: ['goals'] });
    void queryClient.invalidateQueries({ queryKey: ['reports'] });
  };

  const executeMove = async (targetStage: PipelineStageDto, lossReason?: string, note?: string | null) => {
    setActionLoading(true);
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
        title: `Etapa alterada para ${targetStage.name}`,
        description: 'Historico atualizado de forma atomica.',
      });
      setPendingLossStage(null);
      refresh();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Erro ao mover oportunidade',
        description: err instanceof ApiClientError ? err.message : 'Tente novamente.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleStageSelect = (stageId: string) => {
    const target = stages.find((s) => s.id === stageId);
    if (!target || target.id === deal.stageId) return;
    if (target.type === 'LOST') {
      setPendingLossStage(target);
      return;
    }
    void executeMove(target);
  };

  const handleArchiveToggle = async () => {
    setActionLoading(true);
    const isArchived = Boolean(deal.archivedAt);
    try {
      await apiRequest(`/deals/${deal.id}/${isArchived ? 'restore' : 'archive'}`, {
        method: 'POST',
      });
      pushToast({
        variant: 'success',
        title: isArchived ? 'Oportunidade restaurada' : 'Oportunidade arquivada',
      });
      setArchiveOpen(false);
      refresh();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Erro ao atualizar oportunidade',
        description: err instanceof ApiClientError ? err.message : 'Tente novamente.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleTransferSubmit = async () => {
    if (!transferOwnerId) return;
    setActionLoading(true);
    try {
      await apiRequest(`/deals/${deal.id}/transfer`, {
        method: 'POST',
        body: { newOwnerId: transferOwnerId, note: transferNote.trim() || null },
      });
      pushToast({
        variant: 'success',
        title: 'Responsavel atualizado',
        description: 'Transferencia registrada no historico da oportunidade.',
      });
      setTransferOpen(false);
      refresh();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Erro ao transferir',
        description: err instanceof ApiClientError ? err.message : 'Tente novamente.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 space-y-1">
          <Link
            to="/crm"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Voltar para o CRM / Kanban
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-ink">{deal.title}</h1>
            <Badge
              variant={
                deal.stageType === 'WON'
                  ? 'success'
                  : deal.stageType === 'LOST'
                    ? 'danger'
                    : 'primary'
              }
            >
              {deal.stageName}
            </Badge>
            {deal.archivedAt ? <Badge variant="outline">Arquivado</Badge> : null}
          </div>
          <p className="text-sm text-muted">
            Cliente:{' '}
            <Link
              to={`/clientes/${deal.customerId}`}
              className="font-medium text-brand hover:underline"
            >
              {deal.customerName}
              {deal.customerCompanyName ? ` (${deal.customerCompanyName})` : ''}
            </Link>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!deal.archivedAt ? (
            <div className="w-48">
              <Select
                aria-label="Alterar etapa da oportunidade"
                value={deal.stageId}
                disabled={actionLoading}
                onChange={(e) => handleStageSelect(e.target.value)}
              >
                {stages.map((s) => (
                  <option key={s.id} value={s.id}>
                    Etapa: {s.name}
                  </option>
                ))}
              </Select>
            </div>
          ) : null}

          <Button variant="outline" onClick={() => setEditOpen(true)}>
            <Pencil className="h-4 w-4" aria-hidden="true" />
            Editar
          </Button>

          {session.permissions.canTransferRecords && assignableUsers.length > 1 ? (
            <Button
              variant="outline"
              onClick={() => {
                setTransferOwnerId(
                  assignableUsers.find((u) => u.id !== deal.ownerId)?.id ?? deal.ownerId,
                );
                setTransferNote('');
                setTransferOpen(true);
              }}
            >
              <ArrowRightLeft className="h-4 w-4" aria-hidden="true" />
              Transferir
            </Button>
          ) : null}

          <Button variant="outline" onClick={() => setArchiveOpen(true)}>
            {deal.archivedAt ? (
              <>
                <RotateCcw className="h-4 w-4 text-success" aria-hidden="true" />
                Restaurar
              </>
            ) : (
              <>
                <Archive className="h-4 w-4 text-warning" aria-hidden="true" />
                Arquivar
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Resumo Financeiro e Status */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted">Valor da oportunidade</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-ink">
              {formatCentsToBRL(deal.amountCents)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted">Prioridade</p>
            <p className="mt-1 text-base font-semibold text-ink">
              {DEAL_PRIORITY_LABELS[deal.priority]}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted">Responsavel</p>
            <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-ink">
              <User className="h-4 w-4 text-muted" aria-hidden="true" />
              {deal.ownerName}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted">
              {deal.closedAt ? 'Data de fechamento' : 'Previsao de fechamento'}
            </p>
            <p className="mt-1 flex items-center gap-1.5 text-sm font-medium tabular-nums text-ink">
              <Calendar className="h-4 w-4 text-muted" aria-hidden="true" />
              {deal.closedAt
                ? formatDateTimeInTz(deal.closedAt, timeZone)
                : formatDateInTz(deal.expectedCloseAt, timeZone)}
            </p>
          </CardContent>
        </Card>
      </div>

      {deal.lossReason ? (
        <div className="rounded-xl border border-danger/40 bg-danger/10 p-4 text-sm">
          <p className="font-semibold text-danger">Motivo da perda registrado</p>
          <p className="mt-1 text-ink">{deal.lossReason}</p>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Historico de movimentacoes */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-brand" aria-hidden="true" />
              <CardTitle>Historico de Movimentacoes ({history.length})</CardTitle>
            </div>
            <CardDescription>
              Trilha imutavel de etapas, reaberturas e transferencias de responsavel.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {history.length === 0 ? (
              <p className="text-sm text-muted">Nenhum evento registrado.</p>
            ) : (
              <ol className="space-y-3">
                {history.map((item) => (
                  <li
                    key={item.id}
                    className="rounded-lg border border-border-subtle bg-canvas/60 p-3.5 text-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium text-ink">{describeHistoryEvent(item)}</span>
                      <span className="text-xs tabular-nums text-muted">
                        {formatDateTimeInTz(item.createdAt, timeZone)}
                      </span>
                    </div>
                    {item.fromStageName && item.toStageName && item.fromStageName !== item.toStageName ? (
                      <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-muted">
                        <span>{item.fromStageName}</span>
                        <ArrowRight className="h-3 w-3" aria-hidden="true" />
                        <strong className="text-ink">{item.toStageName}</strong>
                      </p>
                    ) : null}
                    {item.note ? (
                      <p className="mt-1.5 text-xs text-muted">Nota: {item.note}</p>
                    ) : null}
                    <p className="mt-1.5 text-[11px] text-muted">Por {item.actorName}</p>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>

        {/* Interacoes vinculadas */}
        <Card>
          <CardHeader>
            <CardTitle>Interacoes da Oportunidade ({interactions.length})</CardTitle>
            <CardDescription>
              Registros comerciais vinculados a este negocio e ao cliente.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <InteractionTimeline
              customerId={deal.customerId}
              fixedDealId={deal.id}
              interactions={interactions}
              timeZone={timeZone}
              onCreated={refresh}
            />
          </CardContent>
        </Card>
      </div>

      <DealFormDialog
        open={editOpen}
        onClose={() => setEditOpen(false)}
        editingDeal={deal}
        stages={stages}
        assignableUsers={assignableUsers}
        canChooseOwner={session.user.role !== 'CONSULTANT'}
        currentUserId={session.user.id}
        onSaved={refresh}
      />

      <LossReasonDialog
        open={Boolean(pendingLossStage)}
        dealTitle={deal.title}
        stageName={pendingLossStage?.name ?? ''}
        isLoading={actionLoading}
        onClose={() => setPendingLossStage(null)}
        onConfirm={(lossReason, note) => {
          if (pendingLossStage) {
            void executeMove(pendingLossStage, lossReason, note);
          }
        }}
      />

      <ConfirmDialog
        open={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        onConfirm={handleArchiveToggle}
        isLoading={actionLoading}
        variant={deal.archivedAt ? 'primary' : 'danger'}
        title={deal.archivedAt ? 'Restaurar oportunidade?' : 'Arquivar oportunidade?'}
        confirmLabel={deal.archivedAt ? 'Restaurar' : 'Arquivar'}
        description={
          deal.archivedAt
            ? `Deseja restaurar "${deal.title}" para o funil ativo?`
            : `A oportunidade "${deal.title}" sera arquivada logicamente preservando todo o historico.`
        }
      />

      <Dialog
        open={transferOpen}
        onClose={() => setTransferOpen(false)}
        title="Transferir responsavel da oportunidade"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <div>
            <Label htmlFor="deal-transfer-owner">Novo responsavel</Label>
            <Select
              id="deal-transfer-owner"
              value={transferOwnerId}
              onChange={(e) => setTransferOwnerId(e.target.value)}
            >
              {assignableUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="deal-transfer-note">Observacao (opcional)</Label>
            <Textarea
              id="deal-transfer-note"
              value={transferNote}
              onChange={(e) => setTransferNote(e.target.value)}
              placeholder="Motivo da transferencia..."
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setTransferOpen(false)} disabled={actionLoading}>
              Cancelar
            </Button>
            <Button onClick={handleTransferSubmit} isLoading={actionLoading}>
              Confirmar transferencia
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
