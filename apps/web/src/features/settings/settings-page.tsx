import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowUp,
  Building2,
  Columns3,
  Pencil,
  Plus,
  Trash2,
  UserCog,
} from 'lucide-react';
import {
  STAGE_TYPE_LABELS,
  type DataResponse,
  type PipelineStageWithCountDto,
} from '@nexus/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/features/auth/auth-context';
import { ProfileSecurityPage } from '@/features/auth/profile-security-page';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import { StageFormDialog } from './stage-form-dialog';

const BRAZIL_TIMEZONES = [
  'America/Recife',
  'America/Sao_Paulo',
  'America/Fortaleza',
  'America/Bahia',
  'America/Manaus',
  'America/Belem',
  'America/Cuiaba',
  'America/Rio_Branco',
];

export function SettingsPage() {
  const { session, refreshSession } = useAuth();
  const { pushToast } = useToast();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<'profile' | 'organization' | 'pipeline'>('profile');
  const [orgName, setOrgName] = useState(session?.organization.name ?? '');
  const [orgTimezone, setOrgTimezone] = useState(session?.organization.timezone ?? 'America/Recife');
  const [savingOrg, setSavingOrg] = useState(false);

  const [stageFormOpen, setStageFormOpen] = useState(false);
  const [editingStage, setEditingStage] = useState<PipelineStageWithCountDto | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PipelineStageWithCountDto | null>(null);
  const [transferToStageId, setTransferToStageId] = useState('');
  const [busyStages, setBusyStages] = useState(false);

  const stagesQuery = useQuery({
    queryKey: ['pipeline', 'stages'],
    enabled: Boolean(session?.permissions.canManagePipelineStages),
    queryFn: async () => {
      const res = await apiRequest<DataResponse<PipelineStageWithCountDto[]>>('/pipeline/stages');
      return res.data;
    },
  });

  if (!session) return null;

  const isAdmin = session.permissions.canManageOrganization;
  const stages = stagesQuery.data ?? [];

  const refreshStages = () => {
    void queryClient.invalidateQueries({ queryKey: ['pipeline', 'stages'] });
    void queryClient.invalidateQueries({ queryKey: ['deals'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const handleSaveOrganization = async (event: FormEvent) => {
    event.preventDefault();
    setSavingOrg(true);
    try {
      await apiRequest('/organization', {
        method: 'PATCH',
        body: { name: orgName.trim(), timezone: orgTimezone },
      });
      await refreshSession();
      pushToast({
        variant: 'success',
        title: 'Organizacao atualizada',
        description: 'Nome e fuso horario aplicados em toda a plataforma.',
      });
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Erro ao atualizar organizacao',
        description: err instanceof ApiClientError ? err.message : 'Tente novamente.',
      });
    } finally {
      setSavingOrg(false);
    }
  };

  const handleMoveOrder = async (index: number, delta: -1 | 1) => {
    const nextIndex = index + delta;
    if (nextIndex < 0 || nextIndex >= stages.length) return;
    const reordered = [...stages];
    const [moved] = reordered.splice(index, 1);
    if (!moved) return;
    reordered.splice(nextIndex, 0, moved);

    setBusyStages(true);
    try {
      await apiRequest('/pipeline/stages/reorder', {
        method: 'POST',
        body: { stageIds: reordered.map((s) => s.id) },
      });
      pushToast({
        variant: 'success',
        title: 'Ordem das etapas salva',
        description: 'Todos os negocios vinculados foram preservados.',
      });
      refreshStages();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Erro ao reordenar etapas',
        description: err instanceof ApiClientError ? err.message : 'Tente novamente.',
      });
    } finally {
      setBusyStages(false);
    }
  };

  const openDeleteStageModal = (stage: PipelineStageWithCountDto) => {
    setDeleteTarget(stage);
    const fallbackTarget = stages.find((s) => s.id !== stage.id && s.type === stage.type)
      ?? stages.find((s) => s.id !== stage.id);
    setTransferToStageId(fallbackTarget?.id ?? '');
  };

  const handleConfirmDeleteStage = async () => {
    if (!deleteTarget) return;
    setBusyStages(true);
    try {
      const query =
        deleteTarget.dealsCount > 0 && transferToStageId
          ? `?transferToStageId=${encodeURIComponent(transferToStageId)}`
          : '';
      await apiRequest(`/pipeline/stages/${deleteTarget.id}${query}`, {
        method: 'DELETE',
      });
      pushToast({
        variant: 'success',
        title: 'Etapa excluida',
        description:
          deleteTarget.dealsCount > 0
            ? `${deleteTarget.dealsCount} negocio(s) transferido(s) preservando o historico.`
            : 'Etapa removida do funil.',
      });
      setDeleteTarget(null);
      refreshStages();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Nao foi possivel excluir a etapa',
        description: err instanceof ApiClientError ? err.message : 'Tente novamente.',
      });
    } finally {
      setBusyStages(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">Configuracoes</h1>
        <p className="text-sm text-muted">
          Gerencie seu perfil, tema, dados da organizacao e etapas personalizaveis do funil.
        </p>
      </div>

      {/* Abas */}
      <div className="inline-flex flex-wrap gap-1 rounded-lg border border-border-subtle bg-surface p-1">
        <Button
          size="sm"
          variant={tab === 'profile' ? 'primary' : 'ghost'}
          onClick={() => setTab('profile')}
        >
          <UserCog className="h-4 w-4" aria-hidden="true" />
          Perfil e Seguranca
        </Button>

        {isAdmin ? (
          <>
            <Button
              size="sm"
              variant={tab === 'organization' ? 'primary' : 'ghost'}
              onClick={() => setTab('organization')}
            >
              <Building2 className="h-4 w-4" aria-hidden="true" />
              Organizacao
            </Button>
            <Button
              size="sm"
              variant={tab === 'pipeline' ? 'primary' : 'ghost'}
              onClick={() => setTab('pipeline')}
            >
              <Columns3 className="h-4 w-4" aria-hidden="true" />
              Etapas do Funil
            </Button>
          </>
        ) : null}
      </div>

      {tab === 'profile' ? (
        <ProfileSecurityPage />
      ) : tab === 'organization' && isAdmin ? (
        <Card className="max-w-xl">
          <CardHeader>
            <CardTitle>Dados da Organizacao</CardTitle>
            <CardDescription>
              O fuso horario define a exibicao de datas e o corte de periodo nos indicadores.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveOrganization} className="space-y-4">
              <div>
                <Label htmlFor="org-name">Nome da empresa *</Label>
                <Input
                  id="org-name"
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  required
                />
              </div>

              <div>
                <Label htmlFor="org-tz">Fuso horario (IANA)</Label>
                <Select
                  id="org-tz"
                  value={orgTimezone}
                  onChange={(e) => setOrgTimezone(e.target.value)}
                >
                  {BRAZIL_TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </Select>
              </div>

              <Button type="submit" isLoading={savingOrg}>
                Salvar organizacao
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : tab === 'pipeline' && isAdmin ? (
        <Card>
          <CardHeader>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Etapas do Funil Comercial</CardTitle>
                <CardDescription>
                  Personalize nomes, cores e ordem sem perder negocios. A exclusao de etapas com
                  negocios exige transferencia previa.
                </CardDescription>
              </div>
              <Button
                size="sm"
                onClick={() => {
                  setEditingStage(null);
                  setStageFormOpen(true);
                }}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Nova etapa
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {stagesQuery.isLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
              </div>
            ) : (
              <ul className="divide-y divide-border-subtle">
                {stages.map((stage, index) => (
                  <li
                    key={stage.id}
                    className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className="h-3.5 w-3.5 shrink-0 rounded-full"
                        style={{ backgroundColor: stage.color }}
                        aria-hidden="true"
                      />
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-ink">{stage.name}</span>
                          <Badge
                            variant={
                              stage.type === 'WON'
                                ? 'success'
                                : stage.type === 'LOST'
                                  ? 'danger'
                                  : 'outline'
                            }
                          >
                            {STAGE_TYPE_LABELS[stage.type]}
                          </Badge>
                          {stage.isDefault ? <Badge variant="primary">Padrao</Badge> : null}
                        </div>
                        <p className="text-xs text-muted tabular-nums">
                          Posicao #{index + 1} • {stage.dealsCount} negocio(s) vinculado(s)
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={index === 0 || busyStages}
                        aria-label={`Subir etapa ${stage.name}`}
                        onClick={() => void handleMoveOrder(index, -1)}
                      >
                        <ArrowUp className="h-4 w-4" aria-hidden="true" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={index === stages.length - 1 || busyStages}
                        aria-label={`Descer etapa ${stage.name}`}
                        onClick={() => void handleMoveOrder(index, 1)}
                      >
                        <ArrowDown className="h-4 w-4" aria-hidden="true" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Editar etapa ${stage.name}`}
                        onClick={() => {
                          setEditingStage(stage);
                          setStageFormOpen(true);
                        }}
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Excluir etapa ${stage.name}`}
                        onClick={() => openDeleteStageModal(stage)}
                      >
                        <Trash2 className="h-4 w-4 text-danger" aria-hidden="true" />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      ) : null}

      <StageFormDialog
        open={stageFormOpen}
        onClose={() => setStageFormOpen(false)}
        editingStage={editingStage}
        onSaved={refreshStages}
      />

      {/* Modal Excluir Etapa (com transferencia obrigatoria se houver negocios) */}
      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={`Excluir etapa "${deleteTarget?.name ?? ''}"`}
        maxWidthClass="max-w-md"
      >
        {deleteTarget ? (
          <div className="space-y-4">
            {deleteTarget.dealsCount > 0 ? (
              <>
                <p className="text-sm text-muted">
                  Esta etapa possui{' '}
                  <strong className="tabular-nums text-ink">{deleteTarget.dealsCount}</strong>{' '}
                  negocio(s) vinculado(s). Selecione a etapa de destino para transferir todos os
                  negocios antes da exclusao:
                </p>
                <div>
                  <Label htmlFor="transfer-stage-select">Transferir negocios para *</Label>
                  <Select
                    id="transfer-stage-select"
                    value={transferToStageId}
                    onChange={(e) => setTransferToStageId(e.target.value)}
                  >
                    {stages
                      .filter((s) => s.id !== deleteTarget.id)
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({STAGE_TYPE_LABELS[s.type]})
                        </option>
                      ))}
                  </Select>
                </div>
              </>
            ) : (
              <p className="text-sm text-muted">
                Nenhum negocio esta atualmente vinculado a esta etapa. Deseja confirma-la para
                exclusao?
              </p>
            )}

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setDeleteTarget(null)} disabled={busyStages}>
                Cancelar
              </Button>
              <Button
                variant="danger"
                isLoading={busyStages}
                disabled={deleteTarget.dealsCount > 0 && !transferToStageId}
                onClick={() => void handleConfirmDeleteStage()}
              >
                Confirmar exclusao
              </Button>
            </div>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
