import { useState, type FormEvent } from 'react';
import {
  DEAL_PRIORITIES,
  DEAL_PRIORITY_LABELS,
  parseBRLToCents,
  type AssignableUserDto,
  type CustomerDto,
  type DataResponse,
  type DealDto,
  type DealPriority,
  type PipelineStageDto,
} from '@nexus/shared';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/toast';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import { toDateInputValue } from '@/lib/date';

interface DealFormDialogProps {
  open: boolean;
  onClose: () => void;
  editingDeal?: DealDto | null;
  fixedCustomer?: { id: string; name: string };
  customers?: CustomerDto[];
  stages: PipelineStageDto[];
  assignableUsers: AssignableUserDto[];
  canChooseOwner: boolean;
  currentUserId: string;
  onSaved: (deal: DealDto) => void;
}

function DealFormDialogContent({
  onClose,
  editingDeal,
  fixedCustomer,
  customers = [],
  stages,
  assignableUsers,
  canChooseOwner,
  currentUserId,
  onSaved,
}: Omit<DealFormDialogProps, 'open'>) {
  const { pushToast } = useToast();
  const defaultStageId = stages.find((s) => s.isDefault)?.id ?? stages[0]?.id ?? '';

  const [title, setTitle] = useState(editingDeal?.title ?? '');
  const [customerId, setCustomerId] = useState(
    editingDeal?.customerId ?? fixedCustomer?.id ?? customers[0]?.id ?? '',
  );
  const [stageId, setStageId] = useState(editingDeal?.stageId ?? defaultStageId);
  const [ownerId, setOwnerId] = useState(editingDeal?.ownerId ?? currentUserId);
  const [amountInput, setAmountInput] = useState(
    editingDeal ? (editingDeal.amountCents / 100).toFixed(2).replace('.', ',') : '',
  );
  const [priority, setPriority] = useState<DealPriority>(editingDeal?.priority ?? 'MEDIUM');
  const [expectedCloseDate, setExpectedCloseDate] = useState(
    editingDeal ? toDateInputValue(editingDeal.expectedCloseAt) : '',
  );
  const [lossReason, setLossReason] = useState(editingDeal?.lossReason ?? '');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const selectedStage = stages.find((s) => s.id === stageId);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMsg(null);

    if (title.trim().length < 2) {
      setErrorMsg('Informe o titulo da oportunidade (minimo de 2 caracteres).');
      return;
    }

    let amountCents: number;
    try {
      amountCents = parseBRLToCents(amountInput || '0');
    } catch {
      setErrorMsg('Informe um valor monetario valido e nao negativo (ex.: 1.200,00).');
      return;
    }

    const expectedCloseAt = expectedCloseDate
      ? new Date(`${expectedCloseDate}T15:00:00.000Z`).toISOString()
      : null;

    setSubmitting(true);
    try {
      const res = editingDeal
        ? await apiRequest<DataResponse<DealDto>>(`/deals/${editingDeal.id}`, {
            method: 'PATCH',
            body: {
              title: title.trim(),
              amountCents,
              priority,
              expectedCloseAt,
              ...(editingDeal.stageType === 'LOST' ? { lossReason: lossReason.trim() } : {}),
            },
          })
        : await apiRequest<DataResponse<DealDto>>('/deals', {
            method: 'POST',
            body: {
              customerId,
              stageId,
              ...(canChooseOwner ? { ownerId } : {}),
              title: title.trim(),
              amountCents,
              priority,
              expectedCloseAt,
              ...(selectedStage?.type === 'LOST' ? { lossReason: lossReason.trim() } : {}),
            },
          });

      pushToast({
        variant: 'success',
        title: editingDeal ? 'Oportunidade atualizada' : 'Oportunidade criada',
        description: res.data.title,
      });

      onSaved(res.data);
      onClose();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMsg(err.details?.[0]?.message ?? err.message);
      } else {
        setErrorMsg('Nao foi possivel salvar a oportunidade.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const showLossReasonField = editingDeal
    ? editingDeal.stageType === 'LOST'
    : selectedStage?.type === 'LOST';

  return (
    <Dialog
      open
      onClose={onClose}
      title={editingDeal ? 'Editar oportunidade' : 'Nova oportunidade'}
      description={
        editingDeal
          ? 'Atualize valor, prioridade ou previsao de fechamento.'
          : 'Vincule um negocio a um cliente e etapa do funil comercial.'
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMsg ? (
          <div
            role="alert"
            className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger"
          >
            {errorMsg}
          </div>
        ) : null}

        <div>
          <Label htmlFor="deal-title">Titulo da oportunidade *</Label>
          <Input
            id="deal-title"
            placeholder="Ex.: Implantacao Plano Comercial"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
        </div>

        {!editingDeal ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="deal-customer">Cliente *</Label>
              {fixedCustomer ? (
                <Input id="deal-customer" value={fixedCustomer.name} disabled />
              ) : (
                <Select
                  id="deal-customer"
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  required
                >
                  <option value="">Selecione um cliente...</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                      {c.companyName ? ` — ${c.companyName}` : ''}
                    </option>
                  ))}
                </Select>
              )}
            </div>

            <div>
              <Label htmlFor="deal-stage">Etapa inicial *</Label>
              <Select
                id="deal-stage"
                value={stageId}
                onChange={(e) => setStageId(e.target.value)}
                required
              >
                {stages.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <Label htmlFor="deal-amount">Valor (R$) *</Label>
            <Input
              id="deal-amount"
              placeholder="1.200,00"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              required
            />
          </div>

          <div>
            <Label htmlFor="deal-priority">Prioridade</Label>
            <Select
              id="deal-priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value as DealPriority)}
            >
              {DEAL_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {DEAL_PRIORITY_LABELS[p]}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <Label htmlFor="deal-expected-close">Previsao de fechamento</Label>
            <Input
              id="deal-expected-close"
              type="date"
              value={expectedCloseDate}
              onChange={(e) => setExpectedCloseDate(e.target.value)}
            />
          </div>
        </div>

        {!editingDeal && canChooseOwner && assignableUsers.length > 1 ? (
          <div>
            <Label htmlFor="deal-owner">Responsavel</Label>
            <Select
              id="deal-owner"
              value={ownerId}
              onChange={(e) => setOwnerId(e.target.value)}
            >
              {assignableUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </Select>
          </div>
        ) : null}

        {showLossReasonField ? (
          <div>
            <Label htmlFor="deal-loss-reason">Motivo da perda *</Label>
            <Textarea
              id="deal-loss-reason"
              placeholder="Descreva o motivo da perda (minimo 3 caracteres)..."
              value={lossReason}
              onChange={(e) => setLossReason(e.target.value)}
              required
            />
          </div>
        ) : null}

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            Cancelar
          </Button>
          <Button type="submit" isLoading={submitting}>
            {editingDeal ? 'Salvar alteracoes' : 'Criar oportunidade'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function DealFormDialog({ open, ...props }: DealFormDialogProps) {
  if (!open) return null;
  return <DealFormDialogContent key={props.editingDeal?.id ?? 'new'} {...props} />;
}
