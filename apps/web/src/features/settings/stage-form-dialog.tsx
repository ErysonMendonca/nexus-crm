import { useState, type FormEvent } from 'react';
import {
  STAGE_TYPE_LABELS,
  STAGE_TYPES,
  type PipelineStageWithCountDto,
  type StageType,
} from '@nexus/shared';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { useToast } from '@/components/ui/toast';
import { apiRequest, ApiClientError } from '@/lib/api-client';

interface StageFormDialogProps {
  open: boolean;
  onClose: () => void;
  editingStage?: PipelineStageWithCountDto | null;
  onSaved: () => void;
}

const PRESET_COLORS = ['#8B5CF6', '#06B6D4', '#3B82F6', '#F59E0B', '#EC4899', '#22C55E', '#EF4444'];

function StageFormDialogContent({
  onClose,
  editingStage,
  onSaved,
}: Omit<StageFormDialogProps, 'open'>) {
  const { pushToast } = useToast();
  const [name, setName] = useState(editingStage?.name ?? '');
  const [color, setColor] = useState(editingStage?.color ?? '#8B5CF6');
  const [type, setType] = useState<StageType>(editingStage?.type ?? 'OPEN');
  const [isDefault, setIsDefault] = useState(editingStage?.isDefault ?? false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMsg(null);
    if (name.trim().length < 2) {
      setErrorMsg('Informe o nome da etapa (minimo 2 caracteres).');
      return;
    }

    setSubmitting(true);
    try {
      if (editingStage) {
        await apiRequest(`/pipeline/stages/${editingStage.id}`, {
          method: 'PATCH',
          body: { name: name.trim(), color, type, isDefault },
        });
      } else {
        await apiRequest('/pipeline/stages', {
          method: 'POST',
          body: { name: name.trim(), color, type, isDefault },
        });
      }

      pushToast({
        variant: 'success',
        title: editingStage ? 'Etapa atualizada' : 'Etapa criada',
        description: `${name.trim()} disponivel no funil Kanban.`,
      });
      onSaved();
      onClose();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMsg(err.details?.[0]?.message ?? err.message);
      } else {
        setErrorMsg('Nao foi possivel salvar a etapa.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={editingStage ? 'Editar etapa do funil' : 'Nova etapa do funil'}
      description="Defina nome, cor visual e classificacao (Em aberto, Ganho ou Perdido)."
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

        <div>
          <Label htmlFor="stage-name">Nome da etapa *</Label>
          <Input
            id="stage-name"
            placeholder="Ex.: Demonstracao tecnica"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </div>

        <div>
          <Label htmlFor="stage-type">Classificacao no funil</Label>
          <Select
            id="stage-type"
            value={type}
            onChange={(e) => setType(e.target.value as StageType)}
          >
            {STAGE_TYPES.map((st) => (
              <option key={st} value={st}>
                {STAGE_TYPE_LABELS[st]}
              </option>
            ))}
          </Select>
        </div>

        <div>
          <Label htmlFor="stage-color">Cor da coluna</Label>
          <div className="flex flex-wrap items-center gap-2">
            {PRESET_COLORS.map((hex) => (
              <button
                key={hex}
                type="button"
                aria-label={`Selecionar cor ${hex}`}
                onClick={() => setColor(hex)}
                className={`h-7 w-7 rounded-full cursor-pointer transition-transform ${
                  color.toLowerCase() === hex.toLowerCase()
                    ? 'scale-110 ring-2 ring-ink ring-offset-2 ring-offset-surface'
                    : ''
                }`}
                style={{ backgroundColor: hex }}
              />
            ))}
            <Input
              id="stage-color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="w-28 font-mono text-xs"
            />
          </div>
        </div>

        {type === 'OPEN' ? (
          <label className="flex items-center gap-2 text-sm text-ink cursor-pointer">
            <input
              type="checkbox"
              checked={isDefault}
              onChange={(e) => setIsDefault(e.target.checked)}
              className="h-4 w-4 accent-brand"
            />
            Definir como etapa padrao para novas oportunidades
          </label>
        ) : null}

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            Cancelar
          </Button>
          <Button type="submit" isLoading={submitting}>
            {editingStage ? 'Salvar alteracoes' : 'Criar etapa'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function StageFormDialog({ open, ...props }: StageFormDialogProps) {
  if (!open) return null;
  return <StageFormDialogContent key={props.editingStage?.id ?? 'new'} {...props} />;
}
