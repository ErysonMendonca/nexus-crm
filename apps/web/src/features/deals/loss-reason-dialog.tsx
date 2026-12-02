import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

interface LossReasonDialogProps {
  open: boolean;
  dealTitle: string;
  stageName: string;
  isLoading?: boolean;
  onClose: () => void;
  onConfirm: (lossReason: string, note: string | null) => void;
}

function LossReasonDialogContent({
  dealTitle,
  stageName,
  isLoading = false,
  onClose,
  onConfirm,
}: Omit<LossReasonDialogProps, 'open'>) {
  const [lossReason, setLossReason] = useState('');
  const [note, setNote] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (lossReason.trim().length < 3) {
      setErrorMsg('Informe o motivo da perda (minimo de 3 caracteres).');
      return;
    }
    onConfirm(lossReason.trim(), note.trim() || null);
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={`Registrar perda — ${stageName}`}
      description={`Informe o motivo da perda para "${dealTitle}". O historico completo sera preservado.`}
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <Label htmlFor="loss-reason-input">Motivo da perda *</Label>
          <Textarea
            id="loss-reason-input"
            placeholder="Ex.: Orcamento adiado, fechou com concorrente, fora de momento..."
            value={lossReason}
            onChange={(e) => {
              setLossReason(e.target.value);
              setErrorMsg(null);
            }}
            hasError={Boolean(errorMsg)}
            required
          />
          {errorMsg ? (
            <p role="alert" className="mt-1 text-xs text-danger">
              {errorMsg}
            </p>
          ) : null}
        </div>

        <div>
          <Label htmlFor="loss-note-input">Observacao adicional (opcional)</Label>
          <Textarea
            id="loss-note-input"
            placeholder="Anotacoes para eventual retomada futura..."
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="min-h-[64px]"
          />
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={isLoading}>
            Cancelar
          </Button>
          <Button type="submit" variant="danger" isLoading={isLoading}>
            Confirmar perda
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function LossReasonDialog({ open, ...props }: LossReasonDialogProps) {
  if (!open) return null;
  return <LossReasonDialogContent key={`${props.dealTitle}-${props.stageName}`} {...props} />;
}
