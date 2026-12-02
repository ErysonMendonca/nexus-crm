import { useState, type FormEvent } from 'react';
import {
  GOAL_SCOPE_LABELS,
  parseBRLToCents,
  type AssignableUserDto,
  type GoalScope,
  type GoalWithProgressDto,
  type UserRole,
} from '@nexus/shared';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { useToast } from '@/components/ui/toast';
import { apiRequest, ApiClientError } from '@/lib/api-client';

interface GoalFormDialogProps {
  open: boolean;
  onClose: () => void;
  editingGoal?: GoalWithProgressDto | null;
  actorRole: UserRole;
  actorUserId: string;
  assignableUsers: AssignableUserDto[];
  defaultStartDate: string;
  defaultEndDate: string;
  onSaved: () => void;
}

function GoalFormDialogContent({
  onClose,
  editingGoal,
  actorRole,
  actorUserId,
  assignableUsers,
  defaultStartDate,
  defaultEndDate,
  onSaved,
}: Omit<GoalFormDialogProps, 'open'>) {
  const { pushToast } = useToast();

  const allowedScopes: GoalScope[] =
    actorRole === 'ADMIN' ? ['ORGANIZATION', 'TEAM', 'INDIVIDUAL'] : ['TEAM', 'INDIVIDUAL'];

  const managers = assignableUsers.filter((u) => u.role === 'MANAGER' || u.role === 'ADMIN');

  const [scope, setScope] = useState<GoalScope>(editingGoal?.scope ?? allowedScopes[0]!);
  const [userId, setUserId] = useState(
    editingGoal?.userId ?? assignableUsers[0]?.id ?? actorUserId,
  );
  const [managerId, setManagerId] = useState(
    editingGoal?.managerId ?? (actorRole === 'MANAGER' ? actorUserId : (managers[0]?.id ?? '')),
  );
  const [periodStart, setPeriodStart] = useState(editingGoal?.startDate ?? defaultStartDate);
  const [periodEnd, setPeriodEnd] = useState(editingGoal?.endDate ?? defaultEndDate);
  const [targetInput, setTargetInput] = useState(
    editingGoal ? (editingGoal.targetCents / 100).toFixed(2).replace('.', ',') : '',
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMsg(null);

    let targetCents: number;
    try {
      targetCents = parseBRLToCents(targetInput);
    } catch {
      setErrorMsg('Informe um valor valido maior que zero (ex.: 15.000,00).');
      return;
    }

    if (targetCents <= 0) {
      setErrorMsg('O valor da meta deve ser maior que zero.');
      return;
    }

    if (!periodStart || !periodEnd || periodEnd < periodStart) {
      setErrorMsg('A data final deve ser igual ou posterior a data inicial.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingGoal) {
        await apiRequest(`/goals/${editingGoal.id}`, {
          method: 'PATCH',
          body: {
            periodStart,
            periodEnd,
            targetCents,
          },
        });
      } else {
        await apiRequest('/goals', {
          method: 'POST',
          body: {
            scope,
            userId: scope === 'INDIVIDUAL' ? userId : null,
            managerId: scope === 'TEAM' ? (actorRole === 'MANAGER' ? actorUserId : managerId) : null,
            periodStart,
            periodEnd,
            targetCents,
          },
        });
      }

      pushToast({
        variant: 'success',
        title: editingGoal ? 'Meta atualizada' : 'Meta cadastrada',
        description: 'Os percentuais e projecoes ja refletem o novo valor.',
      });
      onSaved();
      onClose();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMsg(err.details?.[0]?.message ?? err.message);
      } else {
        setErrorMsg('Nao foi possivel salvar a meta.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={editingGoal ? 'Editar meta comercial' : 'Nova meta comercial'}
      description={
        editingGoal
          ? 'Ajuste o valor alvo ou a janela de datas desta meta.'
          : 'Defina metas individuais, de equipe ou da organizacao por periodo.'
      }
      maxWidthClass="max-w-md"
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

        {!editingGoal ? (
          <div>
            <Label htmlFor="goal-scope">Escopo da meta</Label>
            <Select
              id="goal-scope"
              value={scope}
              onChange={(e) => setScope(e.target.value as GoalScope)}
            >
              {allowedScopes.map((s) => (
                <option key={s} value={s}>
                  {GOAL_SCOPE_LABELS[s]}
                </option>
              ))}
            </Select>
          </div>
        ) : null}

        {!editingGoal && scope === 'INDIVIDUAL' ? (
          <div>
            <Label htmlFor="goal-user">Responsavel (Individual)</Label>
            <Select
              id="goal-user"
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
            >
              {assignableUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.email})
                </option>
              ))}
            </Select>
          </div>
        ) : null}

        {!editingGoal && scope === 'TEAM' ? (
          <div>
            <Label htmlFor="goal-manager">Gerente da equipe</Label>
            <Select
              id="goal-manager"
              value={actorRole === 'MANAGER' ? actorUserId : managerId}
              disabled={actorRole === 'MANAGER'}
              onChange={(e) => setManagerId(e.target.value)}
            >
              {managers.map((m) => (
                <option key={m.id} value={m.id}>
                  Equipe {m.name}
                </option>
              ))}
            </Select>
          </div>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="goal-start">Inicio do periodo *</Label>
            <Input
              id="goal-start"
              type="date"
              value={periodStart}
              onChange={(e) => setPeriodStart(e.target.value)}
              required
            />
          </div>
          <div>
            <Label htmlFor="goal-end">Fim do periodo *</Label>
            <Input
              id="goal-end"
              type="date"
              value={periodEnd}
              onChange={(e) => setPeriodEnd(e.target.value)}
              required
            />
          </div>
        </div>

        <div>
          <Label htmlFor="goal-target">Valor da meta (R$) *</Label>
          <Input
            id="goal-target"
            placeholder="20.000,00"
            value={targetInput}
            onChange={(e) => setTargetInput(e.target.value)}
            required
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            Cancelar
          </Button>
          <Button type="submit" isLoading={submitting}>
            {editingGoal ? 'Salvar alteracoes' : 'Cadastrar meta'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function GoalFormDialog({ open, ...props }: GoalFormDialogProps) {
  if (!open) return null;
  return <GoalFormDialogContent key={props.editingGoal?.id ?? 'new'} {...props} />;
}
