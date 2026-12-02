import { useState, type FormEvent } from 'react';
import {
  DEAL_PRIORITIES,
  DEAL_PRIORITY_LABELS,
  TASK_TYPE_LABELS,
  TASK_TYPES,
  type AssignableUserDto,
  type CustomerDto,
  type DataResponse,
  type DealDto,
  type TaskDto,
  type TaskPriority,
  type TaskType,
} from '@nexus/shared';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/toast';
import { apiRequest, ApiClientError } from '@/lib/api-client';

interface TaskFormDialogProps {
  open: boolean;
  onClose: () => void;
  editingTask?: TaskDto | null;
  assignableUsers: AssignableUserDto[];
  customers: CustomerDto[];
  deals: DealDto[];
  canChooseAssignee: boolean;
  currentUserId: string;
  onSaved: () => void;
}

function toLocalDateTimeValue(iso: string | undefined): string {
  const date = iso ? new Date(iso) : new Date(Date.now() + 3600_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function TaskFormDialogContent({
  onClose,
  editingTask,
  assignableUsers,
  customers,
  deals,
  canChooseAssignee,
  currentUserId,
  onSaved,
}: Omit<TaskFormDialogProps, 'open'>) {
  const { pushToast } = useToast();
  const [title, setTitle] = useState(editingTask?.title ?? '');
  const [description, setDescription] = useState(editingTask?.description ?? '');
  const [type, setType] = useState<TaskType>(editingTask?.type ?? 'FOLLOW_UP');
  const [priority, setPriority] = useState<TaskPriority>(editingTask?.priority ?? 'MEDIUM');
  const [dueAtLocal, setDueAtLocal] = useState(toLocalDateTimeValue(editingTask?.dueAt));
  const [assigneeId, setAssigneeId] = useState(editingTask?.assigneeId ?? currentUserId);
  const [customerId, setCustomerId] = useState(editingTask?.customerId ?? '');
  const [dealId, setDealId] = useState(editingTask?.dealId ?? '');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const filteredDeals = customerId ? deals.filter((d) => d.customerId === customerId) : deals;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMsg(null);

    if (title.trim().length < 2) {
      setErrorMsg('Informe o titulo da tarefa (minimo de 2 caracteres).');
      return;
    }

    const dueDate = new Date(dueAtLocal);
    if (Number.isNaN(dueDate.getTime())) {
      setErrorMsg('Informe uma data e horario validos.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        title: title.trim(),
        description: description.trim() || null,
        type,
        priority,
        dueAt: dueDate.toISOString(),
        ...(canChooseAssignee ? { assigneeId } : {}),
        customerId: customerId || null,
        dealId: dealId || null,
      };

      if (editingTask) {
        await apiRequest<DataResponse<TaskDto>>(`/tasks/${editingTask.id}`, {
          method: 'PATCH',
          body: payload,
        });
      } else {
        await apiRequest<DataResponse<TaskDto>>('/tasks', {
          method: 'POST',
          body: payload,
        });
      }

      pushToast({
        variant: 'success',
        title: editingTask ? 'Tarefa atualizada' : 'Tarefa criada',
        description: title.trim(),
      });
      onSaved();
      onClose();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMsg(err.details?.[0]?.message ?? err.message);
      } else {
        setErrorMsg('Nao foi possivel salvar a tarefa.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={editingTask ? 'Editar atividade' : 'Nova atividade na agenda'}
      description="Agende tarefas, follow-ups, reunioes ou lembretes internos."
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
          <Label htmlFor="task-title">Titulo *</Label>
          <Input
            id="task-title"
            placeholder="Ex.: Retornar proposta comercial"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <Label htmlFor="task-type">Tipo</Label>
            <Select
              id="task-type"
              value={type}
              onChange={(e) => setType(e.target.value as TaskType)}
            >
              {TASK_TYPES.map((t) => (
                <option key={t} value={t}>
                  {TASK_TYPE_LABELS[t]}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <Label htmlFor="task-priority">Prioridade</Label>
            <Select
              id="task-priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value as TaskPriority)}
            >
              {DEAL_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {DEAL_PRIORITY_LABELS[p]}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <Label htmlFor="task-due">Prazo *</Label>
            <Input
              id="task-due"
              type="datetime-local"
              value={dueAtLocal}
              onChange={(e) => setDueAtLocal(e.target.value)}
              required
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="task-customer">Cliente (opcional)</Label>
            <Select
              id="task-customer"
              value={customerId}
              onChange={(e) => {
                setCustomerId(e.target.value);
                setDealId('');
              }}
            >
              <option value="">Sem cliente vinculado</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <Label htmlFor="task-deal">Oportunidade (opcional)</Label>
            <Select
              id="task-deal"
              value={dealId}
              onChange={(e) => setDealId(e.target.value)}
            >
              <option value="">Sem oportunidade vinculada</option>
              {filteredDeals.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {canChooseAssignee && assignableUsers.length > 1 ? (
          <div>
            <Label htmlFor="task-assignee">Responsavel</Label>
            <Select
              id="task-assignee"
              value={assigneeId}
              onChange={(e) => setAssigneeId(e.target.value)}
            >
              {assignableUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </Select>
          </div>
        ) : null}

        <div>
          <Label htmlFor="task-desc">Detalhes (opcional)</Label>
          <Textarea
            id="task-desc"
            placeholder="Pauta, contexto ou checklist da atividade..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            Cancelar
          </Button>
          <Button type="submit" isLoading={submitting}>
            {editingTask ? 'Salvar alteracoes' : 'Agendar atividade'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function TaskFormDialog({ open, ...props }: TaskFormDialogProps) {
  if (!open) return null;
  return <TaskFormDialogContent key={props.editingTask?.id ?? 'new'} {...props} />;
}
