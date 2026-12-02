import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import {
  Archive,
  ArrowLeft,
  Briefcase,
  Building2,
  Mail,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  User,
} from 'lucide-react';
import {
  CUSTOMER_CLASSIFICATION_LABELS,
  DEAL_PRIORITY_LABELS,
  formatCentsToBRL,
  type AssignableUserDto,
  type CustomerDto,
  type DataResponse,
  type DealDto,
  type InteractionDto,
  type PipelineStageDto,
} from '@nexus/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/features/auth/auth-context';
import { DealFormDialog } from '@/features/deals/deal-form-dialog';
import { InteractionTimeline } from '@/features/interactions/interaction-timeline';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import { formatDateTimeInTz } from '@/lib/date';
import { CustomerFormDialog } from './customer-form-dialog';

interface CustomerDetailPayload {
  customer: CustomerDto;
  deals: DealDto[];
  recentInteractions: InteractionDto[];
  pendingTasksCount: number;
}

export function CustomerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { session } = useAuth();
  const { pushToast } = useToast();
  const queryClient = useQueryClient();

  const [editOpen, setEditOpen] = useState(false);
  const [dealModalOpen, setDealModalOpen] = useState(false);
  const [archiveConfirmOpen, setArchiveConfirmOpen] = useState(false);
  const [archiveLoading, setArchiveLoading] = useState(false);

  const detailQuery = useQuery({
    queryKey: ['customers', 'detail', id],
    enabled: Boolean(id),
    queryFn: async () => {
      const res = await apiRequest<DataResponse<CustomerDetailPayload>>(`/customers/${id}`);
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
        <Skeleton className="h-44 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (detailQuery.isError || !detailQuery.data) {
    return (
      <EmptyState
        title="Cliente nao encontrado"
        description="Este registro nao existe ou nao esta disponivel no seu escopo de acesso."
        action={
          <Link to="/clientes">
            <Button variant="outline">Voltar para Clientes</Button>
          </Link>
        }
      />
    );
  }

  const { customer, deals, recentInteractions } = detailQuery.data;
  const timeZone = session.organization.timezone;

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['customers', 'detail', id] });
    void queryClient.invalidateQueries({ queryKey: ['customers'] });
    void queryClient.invalidateQueries({ queryKey: ['deals'] });
  };

  const handleToggleArchive = async () => {
    setArchiveLoading(true);
    const isArchived = Boolean(customer.archivedAt);
    try {
      await apiRequest(`/customers/${customer.id}/${isArchived ? 'restore' : 'archive'}`, {
        method: 'POST',
      });
      pushToast({
        variant: 'success',
        title: isArchived ? 'Cliente restaurado' : 'Cliente arquivado',
      });
      setArchiveConfirmOpen(false);
      refresh();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Erro ao atualizar cliente',
        description: err instanceof ApiClientError ? err.message : 'Tente novamente.',
      });
    } finally {
      setArchiveLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <Link
            to="/clientes"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Voltar para Clientes
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-ink">{customer.name}</h1>
            <Badge variant="primary">
              {CUSTOMER_CLASSIFICATION_LABELS[customer.classification]}
            </Badge>
            {customer.archivedAt ? <Badge variant="outline">Arquivado</Badge> : null}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {!customer.archivedAt ? (
            <Button onClick={() => setDealModalOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Nova oportunidade
            </Button>
          ) : null}
          <Button variant="outline" onClick={() => setEditOpen(true)}>
            <Pencil className="h-4 w-4" aria-hidden="true" />
            Editar
          </Button>
          <Button variant="outline" onClick={() => setArchiveConfirmOpen(true)}>
            {customer.archivedAt ? (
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

      {/* Dados do cliente + Oportunidades */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle>Dados cadastrais</CardTitle>
            <CardDescription>
              Atualizado em {formatDateTimeInTz(customer.updatedAt, timeZone)}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {customer.companyName ? (
              <div className="flex items-center gap-2 text-ink">
                <Building2 className="h-4 w-4 text-muted" aria-hidden="true" />
                <span>{customer.companyName}</span>
              </div>
            ) : null}
            <div className="flex items-center gap-2 text-ink">
              <Mail className="h-4 w-4 text-muted" aria-hidden="true" />
              <span>{customer.email ?? 'Sem e-mail informado'}</span>
            </div>
            <div className="flex items-center gap-2 text-ink">
              <Phone className="h-4 w-4 text-muted" aria-hidden="true" />
              <span>{customer.phone ?? 'Sem telefone informado'}</span>
            </div>
            <div className="flex items-center gap-2 text-ink">
              <User className="h-4 w-4 text-muted" aria-hidden="true" />
              <span>Responsavel: {customer.owner.name}</span>
            </div>
            {customer.notes ? (
              <div className="rounded-lg bg-elevated/60 p-3 text-xs text-muted whitespace-pre-wrap">
                {customer.notes}
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Oportunidades associadas ({deals.length})</CardTitle>
                <CardDescription>Negocios vinculados a este cliente no funil</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {deals.length === 0 ? (
              <EmptyState
                icon={<Briefcase className="h-5 w-5" aria-hidden="true" />}
                title="Nenhuma oportunidade vinculada"
                description="Crie uma oportunidade para acompanhar este cliente no Kanban comercial."
                action={
                  !customer.archivedAt ? (
                    <Button size="sm" onClick={() => setDealModalOpen(true)}>
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Criar oportunidade
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <div className="space-y-2.5">
                {deals.map((deal) => (
                  <Link
                    key={deal.id}
                    to={`/crm/negocios/${deal.id}`}
                    className="flex flex-col gap-2 rounded-xl border border-border-subtle bg-canvas/60 p-3.5 transition-colors hover:border-brand/50 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-ink">{deal.title}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: deal.stageColor }}
                            aria-hidden="true"
                          />
                          {deal.stageName}
                        </span>
                        <span>•</span>
                        <span>Prioridade: {DEAL_PRIORITY_LABELS[deal.priority]}</span>
                        <span>•</span>
                        <span>{deal.ownerName}</span>
                      </div>
                    </div>
                    <div className="text-left sm:text-right">
                      <p className="font-bold tabular-nums text-ink">
                        {formatCentsToBRL(deal.amountCents)}
                      </p>
                      {deal.archivedAt ? <Badge variant="outline">Arquivado</Badge> : null}
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Historico cronologico de interacoes */}
      <Card>
        <CardHeader>
          <CardTitle>Historico de Interacoes</CardTitle>
          <CardDescription>
            Contatos, reunioes, e-mails e notas em ordem cronologica (preservado mesmo apos transferencias).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <InteractionTimeline
            customerId={customer.id}
            dealOptions={deals.map((d) => ({ id: d.id, title: d.title }))}
            interactions={recentInteractions}
            timeZone={timeZone}
            onCreated={refresh}
          />
        </CardContent>
      </Card>

      <CustomerFormDialog
        open={editOpen}
        onClose={() => setEditOpen(false)}
        editingCustomer={customer}
        assignableUsers={assignableQuery.data ?? []}
        canChooseOwner={session.user.role !== 'CONSULTANT'}
        currentUserId={session.user.id}
        onSaved={refresh}
      />

      <DealFormDialog
        open={dealModalOpen}
        onClose={() => setDealModalOpen(false)}
        fixedCustomer={{ id: customer.id, name: customer.name }}
        stages={stagesQuery.data ?? []}
        assignableUsers={assignableQuery.data ?? []}
        canChooseOwner={session.user.role !== 'CONSULTANT'}
        currentUserId={session.user.id}
        onSaved={refresh}
      />

      <ConfirmDialog
        open={archiveConfirmOpen}
        onClose={() => setArchiveConfirmOpen(false)}
        onConfirm={handleToggleArchive}
        isLoading={archiveLoading}
        variant={customer.archivedAt ? 'primary' : 'danger'}
        title={customer.archivedAt ? 'Restaurar cliente?' : 'Arquivar cliente?'}
        confirmLabel={customer.archivedAt ? 'Restaurar' : 'Arquivar'}
        description={
          customer.archivedAt
            ? `Deseja restaurar "${customer.name}"?`
            : `O cliente "${customer.name}" sera arquivado logicamente sem apagar seu historico.`
        }
      />
    </div>
  );
}
