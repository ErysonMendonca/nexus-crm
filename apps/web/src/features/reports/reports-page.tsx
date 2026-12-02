import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Download, FileSpreadsheet } from 'lucide-react';
import {
  DASHBOARD_PERIOD_PRESET_LABELS,
  DASHBOARD_PERIOD_PRESETS,
  formatCentsToBRL,
  STAGE_TYPE_LABELS,
  STAGE_TYPES,
  type AssignableUserDto,
  type DashboardPeriodPreset,
  type DataResponse,
  type SalesReportDto,
  type StageType,
} from '@nexus/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/features/auth/auth-context';
import { apiRequest } from '@/lib/api-client';
import { formatDateTimeInTz } from '@/lib/date';

export function ReportsPage() {
  const { session } = useAuth();
  const { pushToast } = useToast();

  const [preset, setPreset] = useState<DashboardPeriodPreset>('current_month');
  const [periodStart, setPeriodStart] = useState('');
  const [periodEnd, setPeriodEnd] = useState('');
  const [ownerId, setOwnerId] = useState('');
  const [stageType, setStageType] = useState<'ALL' | StageType>('ALL');
  const [exporting, setExporting] = useState(false);

  const assignableQuery = useQuery({
    queryKey: ['users', 'assignable'],
    queryFn: async () => {
      const res = await apiRequest<DataResponse<AssignableUserDto[]>>('/users/assignable');
      return res.data;
    },
  });

  const buildParams = () => {
    const params = new URLSearchParams({ preset, stageType });
    if (preset === 'custom' && periodStart && periodEnd) {
      params.set('periodStart', periodStart);
      params.set('periodEnd', periodEnd);
    }
    if (ownerId) params.set('ownerId', ownerId);
    return params;
  };

  const canQuery = preset !== 'custom' || (Boolean(periodStart) && Boolean(periodEnd));

  const reportQuery = useQuery({
    queryKey: ['reports', 'sales', { preset, periodStart, periodEnd, ownerId, stageType }],
    enabled: canQuery,
    queryFn: async () => {
      const res = await apiRequest<DataResponse<SalesReportDto>>(
        `/reports/sales?${buildParams().toString()}`,
      );
      return res.data;
    },
  });

  if (!session) return null;

  const data = reportQuery.data;
  const assignableUsers = assignableQuery.data ?? [];
  const timeZone = session.organization.timezone;

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const response = await fetch(`/api/v1/reports/sales/export?${buildParams().toString()}`, {
        method: 'GET',
        credentials: 'include',
      });
      if (!response.ok) {
        throw new Error('Falha ao exportar CSV.');
      }
      const blob = await response.blob();
      const disposition = response.headers.get('content-disposition') ?? '';
      const match = /filename="([^"]+)"/.exec(disposition);
      const filename = match?.[1] ?? 'nexus-relatorio-vendas.csv';

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      pushToast({
        variant: 'success',
        title: 'CSV exportado com sucesso',
        description: `${filename} gerado respeitando filtros e permissoes.`,
      });
    } catch {
      pushToast({
        variant: 'error',
        title: 'Erro na exportacao',
        description: 'Nao foi possivel gerar o arquivo CSV.',
      });
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Relatorios Comerciais</h1>
          <p className="text-sm text-muted">
            Totais conciliados com o Dashboard e exportacao CSV protegida contra formulas
            maliciosas.
          </p>
        </div>

        <Button onClick={() => void handleExportCsv()} isLoading={exporting} disabled={!data}>
          <Download className="h-4 w-4" aria-hidden="true" />
          Exportar CSV
        </Button>
      </div>

      {/* Filtros */}
      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="flex flex-wrap items-center gap-2">
            {DASHBOARD_PERIOD_PRESETS.map((p) => (
              <Button
                key={p}
                size="sm"
                variant={preset === p ? 'primary' : 'outline'}
                onClick={() => {
                  setPreset(p);
                  if (p === 'custom' && !periodStart && data) {
                    setPeriodStart(data.period.startDate);
                    setPeriodEnd(data.period.endDate);
                  }
                }}
              >
                {DASHBOARD_PERIOD_PRESET_LABELS[p]}
              </Button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {preset === 'custom' ? (
              <>
                <Input
                  type="date"
                  aria-label="Inicio do relatorio"
                  value={periodStart}
                  onChange={(e) => setPeriodStart(e.target.value)}
                  className="w-auto"
                />
                <span className="text-xs text-muted">ate</span>
                <Input
                  type="date"
                  aria-label="Fim do relatorio"
                  value={periodEnd}
                  onChange={(e) => setPeriodEnd(e.target.value)}
                  className="w-auto"
                />
              </>
            ) : null}

            <Select
              aria-label="Filtrar por situacao das etapas"
              value={stageType}
              onChange={(e) => setStageType(e.target.value as 'ALL' | StageType)}
              className="w-44"
            >
              <option value="ALL">Todas situacoes</option>
              {STAGE_TYPES.map((st) => (
                <option key={st} value={st}>
                  {STAGE_TYPE_LABELS[st]}
                </option>
              ))}
            </Select>

            {assignableUsers.length > 1 ? (
              <Select
                aria-label="Filtrar relatorio por responsavel"
                value={ownerId}
                onChange={(e) => setOwnerId(e.target.value)}
                className="w-52"
              >
                <option value="">Todos responsaveis</option>
                {assignableUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </Select>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {reportQuery.isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-56 w-full" />
        </div>
      ) : !data ? (
        <EmptyState
          icon={<FileSpreadsheet className="h-5 w-5" aria-hidden="true" />}
          title="Selecione um periodo valido"
          description="Informe data inicial e final para gerar o relatorio."
        />
      ) : (
        <>
          {/* Resumo conciliado com o Dashboard */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted">Vendas ganhas</p>
                <p className="mt-1 text-xl font-bold tabular-nums text-success">
                  {formatCentsToBRL(data.summary.wonRevenueCents)}
                </p>
                <p className="text-xs text-muted tabular-nums">{data.summary.wonCount} ganho(s)</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted">Conversao</p>
                <p className="mt-1 text-xl font-bold tabular-nums text-ink">
                  {data.summary.conversionRate.toFixed(1).replace('.', ',')}%
                </p>
                <p className="text-xs text-muted tabular-nums">
                  {data.summary.wonCount}G / {data.summary.lostCount}P
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted">Pipeline aberto</p>
                <p className="mt-1 text-xl font-bold tabular-nums text-brand">
                  {formatCentsToBRL(data.summary.openPipelineCents)}
                </p>
                <p className="text-xs text-muted tabular-nums">
                  {data.summary.openDealsCount} negocio(s)
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted">Clientes ativos</p>
                <p className="mt-1 text-xl font-bold tabular-nums text-ink">
                  {data.summary.activeCustomersCount}
                </p>
                <p className="text-xs text-muted">Base no escopo filtrado</p>
              </CardContent>
            </Card>
          </div>

          {/* Desempenho por Consultor */}
          <Card>
            <CardHeader>
              <CardTitle>Desempenho por Consultor</CardTitle>
              <CardDescription>
                Periodo: {data.period.startDate} a {data.period.endDate} ({data.period.timezone})
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border-subtle text-xs uppercase text-muted">
                    <tr>
                      <th className="py-2.5 pr-4 font-medium">Consultor</th>
                      <th className="py-2.5 px-3 font-medium text-right">Vendas ganhas</th>
                      <th className="py-2.5 px-3 font-medium text-right">G / P</th>
                      <th className="py-2.5 px-3 font-medium text-right">Conversao</th>
                      <th className="py-2.5 pl-3 font-medium text-right">Pipeline aberto</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle/70">
                    {data.byConsultant.map((row) => (
                      <tr key={row.userId} className="hover:bg-elevated/40">
                        <td className="py-3 pr-4">
                          <p className="font-medium text-ink">{row.name}</p>
                          <p className="text-xs text-muted">{row.email}</p>
                        </td>
                        <td className="py-3 px-3 text-right font-semibold tabular-nums text-success">
                          {formatCentsToBRL(row.wonRevenueCents)}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-muted">
                          {row.wonCount} / {row.lostCount}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums">
                          {row.conversionRate.toFixed(1).replace('.', ',')}%
                        </td>
                        <td className="py-3 pl-3 text-right tabular-nums">
                          {formatCentsToBRL(row.openPipelineCents)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          {/* Detalhamento de Negocios */}
          <Card>
            <CardHeader>
              <CardTitle>Oportunidades no Relatorio ({data.deals.length})</CardTitle>
              <CardDescription>
                Estes sao exatamente os registros incluidos no arquivo CSV exportado.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {data.deals.length === 0 ? (
                <p className="text-sm text-muted">
                  Nenhuma oportunidade corresponde aos filtros aplicados.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-border-subtle text-xs uppercase text-muted">
                      <tr>
                        <th className="py-2.5 pr-4 font-medium">Oportunidade</th>
                        <th className="py-2.5 px-3 font-medium">Cliente</th>
                        <th className="py-2.5 px-3 font-medium">Responsavel</th>
                        <th className="py-2.5 px-3 font-medium">Etapa</th>
                        <th className="py-2.5 px-3 font-medium text-right">Valor</th>
                        <th className="py-2.5 pl-3 font-medium text-right">Fechamento</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle/70">
                      {data.deals.map((d) => (
                        <tr key={d.id} className="hover:bg-elevated/40">
                          <td className="py-3 pr-4 font-medium">
                            <Link
                              to={`/crm/negocios/${d.id}`}
                              className="text-ink hover:text-brand"
                            >
                              {d.title}
                            </Link>
                          </td>
                          <td className="py-3 px-3 text-xs text-muted">{d.customerName}</td>
                          <td className="py-3 px-3 text-xs text-ink">{d.ownerName}</td>
                          <td className="py-3 px-3">
                            <Badge
                              variant={
                                d.stageType === 'WON'
                                  ? 'success'
                                  : d.stageType === 'LOST'
                                    ? 'danger'
                                    : 'primary'
                              }
                            >
                              {d.stageName}
                            </Badge>
                          </td>
                          <td className="py-3 px-3 text-right font-semibold tabular-nums">
                            {formatCentsToBRL(d.amountCents)}
                          </td>
                          <td className="py-3 pl-3 text-right text-xs tabular-nums text-muted">
                            {formatDateTimeInTz(d.closedAt, timeZone)}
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
    </div>
  );
}
