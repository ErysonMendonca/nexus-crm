import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search, ShieldCheck } from 'lucide-react';
import {
  AUDIT_ENTITY_TYPES,
  type AuditEntityType,
  type AuditLogItemDto,
  type PaginatedResponse,
} from '@nexus/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/features/auth/auth-context';
import { useDebounce } from '@/hooks/use-debounce';
import { apiRequest } from '@/lib/api-client';
import { formatDateTimeInTz } from '@/lib/date';

const ENTITY_LABELS: Record<AuditEntityType, string> = {
  AUTH: 'Autenticacao',
  ORGANIZATION: 'Organizacao',
  USER: 'Usuarios',
  CUSTOMER: 'Clientes',
  DEAL: 'Oportunidades',
  PIPELINE_STAGE: 'Funil / Etapas',
  INTERACTION: 'Interacoes',
  TASK: 'Agenda / Tarefas',
  GOAL: 'Metas',
  REPORT: 'Relatorios',
};

export function AuditPage() {
  const { session } = useAuth();
  const [entityType, setEntityType] = useState('');
  const [actionSearch, setActionSearch] = useState('');
  const debouncedAction = useDebounce(actionSearch, 300);
  const [page, setPage] = useState(1);

  const auditQuery = useQuery({
    queryKey: ['audit-logs', { entityType, debouncedAction, page }],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), pageSize: '25' });
      if (entityType) params.set('entityType', entityType);
      if (debouncedAction) params.set('action', debouncedAction);
      return apiRequest<PaginatedResponse<AuditLogItemDto>>(`/audit-logs?${params.toString()}`);
    },
  });

  if (!session) return null;

  const timeZone = session.organization.timezone;
  const logs = auditQuery.data?.data ?? [];
  const meta = auditQuery.data?.meta;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">Auditoria e Historico</h1>
        <p className="text-sm text-muted">
          Registro somente-acrescimo de acoes relevantes no seu escopo autorizado (sem senhas ou
          tokens).
        </p>
      </div>

      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-3">
          <div className="relative sm:col-span-2">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <Input
              aria-label="Filtrar por acao de auditoria"
              placeholder="Filtrar por acao (ex.: DEAL_STAGE_MOVED, CUSTOMER_TRANSFERRED)..."
              className="pl-9"
              value={actionSearch}
              onChange={(e) => {
                setActionSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <Select
            aria-label="Filtrar por entidade"
            value={entityType}
            onChange={(e) => {
              setEntityType(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Todas as entidades</option>
            {AUDIT_ENTITY_TYPES.map((et) => (
              <option key={et} value={et}>
                {ENTITY_LABELS[et]}
              </option>
            ))}
          </Select>
        </CardContent>
      </Card>

      {auditQuery.isLoading ? (
        <div className="space-y-2.5">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : logs.length === 0 ? (
        <EmptyState
          icon={<ShieldCheck className="h-5 w-5" aria-hidden="true" />}
          title="Nenhum evento de auditoria encontrado"
          description="Ajuste os filtros ou execute operacoes no sistema para visualizar os registros."
        />
      ) : (
        <>
          <div className="space-y-2.5">
            {logs.map((log) => {
              const metaEntries = Object.entries(log.metadata).filter(
                ([, val]) => val !== null && val !== undefined && val !== '',
              );
              return (
                <Card key={log.id}>
                  <CardContent className="space-y-2 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="primary">{ENTITY_LABELS[log.entityType]}</Badge>
                        <span className="font-mono text-xs font-semibold text-ink">
                          {log.action}
                        </span>
                      </div>
                      <span className="text-xs tabular-nums text-muted">
                        {formatDateTimeInTz(log.createdAt, timeZone)}
                      </span>
                    </div>

                    <p className="text-xs text-muted">
                      Ator: <strong className="text-ink">{log.actorName}</strong> ({log.actorEmail})
                    </p>

                    {metaEntries.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {metaEntries.map(([key, val]) => (
                          <span
                            key={key}
                            className="rounded-md bg-elevated/70 px-2 py-0.5 font-mono text-[11px] text-muted"
                          >
                            {key}:{' '}
                            <strong className="text-ink">
                              {typeof val === 'object' ? JSON.stringify(val) : String(val)}
                            </strong>
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {meta && meta.totalPages > 1 ? (
            <div className="flex items-center justify-between text-xs text-muted">
              <span className="tabular-nums">
                Pagina {meta.page} de {meta.totalPages} ({meta.total} eventos)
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
    </div>
  );
}
