import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Archive,
  ArrowRightLeft,
  Building2,
  Mail,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Search,
  Users,
} from 'lucide-react';
import {
  CUSTOMER_CLASSIFICATION_LABELS,
  CUSTOMER_CLASSIFICATIONS,
  type AssignableUserDto,
  type CustomerClassification,
  type CustomerDto,
  type DataResponse,
  type PaginatedResponse,
} from '@nexus/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
import { CustomerFormDialog } from './customer-form-dialog';

function classificationBadgeVariant(classification: CustomerClassification) {
  switch (classification) {
    case 'VIP':
      return 'primary';
    case 'ACTIVE':
      return 'success';
    case 'PROSPECT':
      return 'secondary';
    case 'INACTIVE':
      return 'outline';
    default:
      return 'warning';
  }
}

export function CustomersPage() {
  const { session } = useAuth();
  const { pushToast } = useToast();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [classification, setClassification] = useState<string>('');
  const [ownerFilter, setOwnerFilter] = useState<string>('');
  const [archived, setArchived] = useState<'active' | 'archived' | 'all'>('active');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerDto | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<CustomerDto | null>(null);
  const [transferTarget, setTransferTarget] = useState<CustomerDto | null>(null);
  const [transferOwnerId, setTransferOwnerId] = useState('');
  const [transferOpenDeals, setTransferOpenDeals] = useState(true);
  const [transferNote, setTransferNote] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  const assignableQuery = useQuery({
    queryKey: ['users', 'assignable'],
    queryFn: async () => {
      const res = await apiRequest<DataResponse<AssignableUserDto[]>>('/users/assignable');
      return res.data;
    },
  });

  const customersQuery = useQuery({
    queryKey: ['customers', { debouncedSearch, classification, ownerFilter, archived, page }],
    queryFn: async () => {
      const params = new URLSearchParams();
      params.set('archived', archived);
      params.set('page', String(page));
      params.set('pageSize', '20');
      if (debouncedSearch) params.set('search', debouncedSearch);
      if (classification) params.set('classification', classification);
      if (ownerFilter) params.set('ownerId', ownerFilter);
      return apiRequest<PaginatedResponse<CustomerDto>>(`/customers?${params.toString()}`);
    },
  });

  if (!session) return null;

  const canTransfer = session.permissions.canTransferRecords;
  const assignableUsers = assignableQuery.data ?? [];
  const customers = customersQuery.data?.data ?? [];
  const meta = customersQuery.data?.meta;

  const refreshAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['customers'] });
  };

  const handleConfirmArchiveToggle = async () => {
    if (!archiveTarget) return;
    setActionLoading(true);
    const isArchived = Boolean(archiveTarget.archivedAt);
    try {
      await apiRequest(`/customers/${archiveTarget.id}/${isArchived ? 'restore' : 'archive'}`, {
        method: 'POST',
      });
      pushToast({
        variant: 'success',
        title: isArchived ? 'Cliente restaurado' : 'Cliente arquivado',
        description: isArchived
          ? `${archiveTarget.name} voltou para a carteira ativa.`
          : `${archiveTarget.name} foi arquivado preservando todo o historico.`,
      });
      setArchiveTarget(null);
      refreshAll();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Nao foi possivel concluir',
        description: err instanceof ApiClientError ? err.message : 'Tente novamente.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  const openTransferModal = (customer: CustomerDto) => {
    setTransferTarget(customer);
    const fallback = assignableUsers.find((u) => u.id !== customer.ownerId)?.id ?? customer.ownerId;
    setTransferOwnerId(fallback);
    setTransferOpenDeals(true);
    setTransferNote('');
  };

  const handleTransferSubmit = async () => {
    if (!transferTarget || !transferOwnerId) return;
    setActionLoading(true);
    try {
      await apiRequest(`/customers/${transferTarget.id}/transfer`, {
        method: 'POST',
        body: {
          newOwnerId: transferOwnerId,
          transferOpenDeals,
          note: transferNote.trim() || null,
        },
      });
      pushToast({
        variant: 'success',
        title: 'Responsavel transferido',
        description: 'Carteira atualizada preservando interacoes e historico.',
      });
      setTransferTarget(null);
      refreshAll();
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
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Clientes</h1>
          <p className="text-sm text-muted">
            Gerencie contatos, empresas, classificacoes, oportunidades e historico comercial.
          </p>
        </div>
        <Button
          onClick={() => {
            setEditingCustomer(null);
            setFormOpen(true);
          }}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Novo cliente
        </Button>
      </div>

      {/* Filtros */}
      <Card>
        <CardContent className="p-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-12">
            <div className="relative sm:col-span-2 lg:col-span-4">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
                aria-hidden="true"
              />
              <Input
                aria-label="Buscar clientes"
                placeholder="Buscar por nome, empresa, e-mail ou telefone..."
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
                aria-label="Filtrar por classificacao"
                value={classification}
                onChange={(e) => {
                  setClassification(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">Todas as classificacoes</option>
                {CUSTOMER_CLASSIFICATIONS.map((c) => (
                  <option key={c} value={c}>
                    {CUSTOMER_CLASSIFICATION_LABELS[c]}
                  </option>
                ))}
              </Select>
            </div>

            <div className={assignableUsers.length > 1 ? 'lg:col-span-2' : 'lg:col-span-5'}>
              <Select
                aria-label="Filtrar por status de arquivamento"
                value={archived}
                onChange={(e) => {
                  setArchived(e.target.value as 'active' | 'archived' | 'all');
                  setPage(1);
                }}
              >
                <option value="active">Ativos</option>
                <option value="archived">Arquivados</option>
                <option value="all">Todos</option>
              </Select>
            </div>

            {assignableUsers.length > 1 ? (
              <div className="sm:col-span-2 lg:col-span-3">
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
          </div>
        </CardContent>
      </Card>

      {/* Conteudo */}
      {customersQuery.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : customersQuery.isError ? (
        <Card>
          <CardContent className="p-6 text-center text-sm text-danger">
            Nao foi possivel carregar a lista de clientes. Tente recarregar a pagina.
          </CardContent>
        </Card>
      ) : customers.length === 0 ? (
        <EmptyState
          icon={<Users className="h-5 w-5" aria-hidden="true" />}
          title="Nenhum cliente encontrado"
          description={
            search || classification || ownerFilter
              ? 'Ajuste os filtros aplicados ou cadastre um novo cliente.'
              : 'Cadastre seu primeiro cliente para comecar a registrar oportunidades e interacoes.'
          }
          action={
            <Button
              onClick={() => {
                setEditingCustomer(null);
                setFormOpen(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Cadastrar primeiro cliente
            </Button>
          }
        />
      ) : (
        <>
          {/* Tabela Desktop */}
          <div className="hidden overflow-hidden rounded-xl border border-border-subtle bg-surface md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border-subtle bg-elevated/60 text-xs uppercase text-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">Cliente / Empresa</th>
                  <th className="px-4 py-3 font-medium">Contato</th>
                  <th className="px-4 py-3 font-medium">Classificacao</th>
                  <th className="px-4 py-3 font-medium">Responsavel</th>
                  <th className="px-4 py-3 font-medium text-center">Negocios</th>
                  <th className="px-4 py-3 font-medium text-right">Acoes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {customers.map((customer) => (
                  <tr key={customer.id} className="hover:bg-elevated/40 transition-colors">
                    <td className="px-4 py-3">
                      <Link
                        to={`/clientes/${customer.id}`}
                        className="font-semibold text-ink hover:text-brand"
                      >
                        {customer.name}
                      </Link>
                      {customer.companyName ? (
                        <p className="text-xs text-muted">{customer.companyName}</p>
                      ) : null}
                      {customer.archivedAt ? (
                        <Badge variant="outline" className="mt-1">
                          Arquivado
                        </Badge>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted space-y-0.5">
                      {customer.email ? <p>{customer.email}</p> : null}
                      {customer.phone ? <p>{customer.phone}</p> : null}
                      {!customer.email && !customer.phone ? <p>Sem contato</p> : null}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={classificationBadgeVariant(customer.classification)}>
                        {CUSTOMER_CLASSIFICATION_LABELS[customer.classification]}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-xs text-ink">{customer.owner.name}</td>
                    <td className="px-4 py-3 text-center tabular-nums font-medium">
                      {customer.dealsCount}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Editar ${customer.name}`}
                          title="Editar"
                          onClick={() => {
                            setEditingCustomer(customer);
                            setFormOpen(true);
                          }}
                        >
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                        </Button>
                        {canTransfer && assignableUsers.length > 1 ? (
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Transferir ${customer.name}`}
                            title="Transferir responsavel"
                            onClick={() => openTransferModal(customer)}
                          >
                            <ArrowRightLeft className="h-4 w-4" aria-hidden="true" />
                          </Button>
                        ) : null}
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={
                            customer.archivedAt
                              ? `Restaurar ${customer.name}`
                              : `Arquivar ${customer.name}`
                          }
                          title={customer.archivedAt ? 'Restaurar' : 'Arquivar'}
                          onClick={() => setArchiveTarget(customer)}
                        >
                          {customer.archivedAt ? (
                            <RotateCcw className="h-4 w-4 text-success" aria-hidden="true" />
                          ) : (
                            <Archive className="h-4 w-4 text-warning" aria-hidden="true" />
                          )}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Cards Mobile */}
          <div className="space-y-3 md:hidden">
            {customers.map((customer) => (
              <Card key={customer.id}>
                <CardContent className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Link
                        to={`/clientes/${customer.id}`}
                        className="text-base font-semibold text-ink hover:text-brand"
                      >
                        {customer.name}
                      </Link>
                      {customer.companyName ? (
                        <p className="flex items-center gap-1 text-xs text-muted">
                          <Building2 className="h-3 w-3" aria-hidden="true" />
                          {customer.companyName}
                        </p>
                      ) : null}
                    </div>
                    <Badge variant={classificationBadgeVariant(customer.classification)}>
                      {CUSTOMER_CLASSIFICATION_LABELS[customer.classification]}
                    </Badge>
                  </div>
                  <div className="space-y-1 text-xs text-muted">
                    {customer.email ? (
                      <p className="flex items-center gap-1.5">
                        <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                        {customer.email}
                      </p>
                    ) : null}
                    {customer.phone ? (
                      <p className="flex items-center gap-1.5">
                        <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                        {customer.phone}
                      </p>
                    ) : null}
                    <p>
                      Responsavel: <strong className="text-ink">{customer.owner.name}</strong> •{' '}
                      <span className="tabular-nums">{customer.dealsCount}</span> negocio(s)
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Link to={`/clientes/${customer.id}`}>
                      <Button variant="outline" size="sm">
                        Ver ficha
                      </Button>
                    </Link>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setEditingCustomer(customer);
                        setFormOpen(true);
                      }}
                    >
                      Editar
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setArchiveTarget(customer)}>
                      {customer.archivedAt ? 'Restaurar' : 'Arquivar'}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Paginacao */}
          {meta && meta.totalPages > 1 ? (
            <div className="flex items-center justify-between text-xs text-muted">
              <span className="tabular-nums">
                Pagina {meta.page} de {meta.totalPages} ({meta.total} registros)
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
                  disabled={page >= meta.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Proxima
                </Button>
              </div>
            </div>
          ) : null}
        </>
      )}

      {/* Modal Criar / Editar */}
      <CustomerFormDialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        editingCustomer={editingCustomer}
        assignableUsers={assignableUsers}
        canChooseOwner={session.user.role !== 'CONSULTANT'}
        currentUserId={session.user.id}
        onSaved={refreshAll}
      />

      {/* Confirmacao Arquivar / Restaurar */}
      <ConfirmDialog
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        onConfirm={handleConfirmArchiveToggle}
        isLoading={actionLoading}
        variant={archiveTarget?.archivedAt ? 'primary' : 'danger'}
        title={archiveTarget?.archivedAt ? 'Restaurar cliente?' : 'Arquivar cliente?'}
        confirmLabel={archiveTarget?.archivedAt ? 'Restaurar' : 'Arquivar'}
        description={
          archiveTarget?.archivedAt
            ? `Deseja restaurar "${archiveTarget.name}" para a carteira ativa?`
            : `Ao arquivar "${archiveTarget?.name ?? ''}", o cliente sai da lista ativa mas todas as interacoes e oportunidades permanecem preservadas no historico.`
        }
      />

      {/* Modal Transferir Responsavel */}
      <Dialog
        open={Boolean(transferTarget)}
        onClose={() => setTransferTarget(null)}
        title="Transferir responsavel"
        description={`Redistribuir "${transferTarget?.name ?? ''}" preservando todo o historico.`}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <div>
            <Label htmlFor="transfer-owner-select">Novo responsavel</Label>
            <Select
              id="transfer-owner-select"
              value={transferOwnerId}
              onChange={(e) => setTransferOwnerId(e.target.value)}
            >
              {assignableUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.email})
                </option>
              ))}
            </Select>
          </div>

          <label className="flex items-center gap-2 text-sm text-ink cursor-pointer">
            <input
              type="checkbox"
              checked={transferOpenDeals}
              onChange={(e) => setTransferOpenDeals(e.target.checked)}
              className="h-4 w-4 rounded border-border-subtle accent-brand"
            />
            Transferir tambem oportunidades em aberto deste cliente
          </label>

          <div>
            <Label htmlFor="transfer-note">Observacao (opcional)</Label>
            <Textarea
              id="transfer-note"
              placeholder="Motivo da redistribuicao..."
              value={transferNote}
              onChange={(e) => setTransferNote(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => setTransferTarget(null)}
              disabled={actionLoading}
            >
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
