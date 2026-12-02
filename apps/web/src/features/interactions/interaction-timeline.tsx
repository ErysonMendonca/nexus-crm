import { useState, type FormEvent } from 'react';
import { Calendar, Mail, MessageSquare, Phone, StickyNote } from 'lucide-react';
import {
  INTERACTION_TYPE_LABELS,
  INTERACTION_TYPES,
  type DataResponse,
  type InteractionDto,
  type InteractionType,
} from '@nexus/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/toast';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import { formatDateTimeInTz } from '@/lib/date';

const TYPE_ICONS: Record<InteractionType, typeof Phone> = {
  CALL: Phone,
  MEETING: Calendar,
  EMAIL: Mail,
  MESSAGE: MessageSquare,
  NOTE: StickyNote,
};

interface DealOption {
  id: string;
  title: string;
}

interface InteractionTimelineProps {
  customerId: string;
  fixedDealId?: string;
  dealOptions?: DealOption[];
  interactions: InteractionDto[];
  timeZone: string;
  onCreated: () => void;
}

export function InteractionTimeline({
  customerId,
  fixedDealId,
  dealOptions = [],
  interactions,
  timeZone,
  onCreated,
}: InteractionTimelineProps) {
  const { pushToast } = useToast();
  const [type, setType] = useState<InteractionType>('CALL');
  const [dealId, setDealId] = useState<string>(fixedDealId ?? '');
  const [content, setContent] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMsg(null);

    if (content.trim().length < 2) {
      setErrorMsg('Descreva o contato ou nota com pelo menos 2 caracteres.');
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest<DataResponse<InteractionDto>>(`/customers/${customerId}/interactions`, {
        method: 'POST',
        body: {
          type,
          dealId: fixedDealId ?? (dealId || null),
          content: content.trim(),
        },
      });
      setContent('');
      pushToast({
        variant: 'success',
        title: 'Interacao registrada',
        description: 'O historico cronologico foi atualizado.',
      });
      onCreated();
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Nao foi possivel registrar.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleSubmit}
        className="space-y-3 rounded-xl border border-border-subtle bg-elevated/40 p-4"
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="interaction-type">Tipo de interacao</Label>
            <Select
              id="interaction-type"
              value={type}
              onChange={(e) => setType(e.target.value as InteractionType)}
            >
              {INTERACTION_TYPES.map((t) => (
                <option key={t} value={t}>
                  {INTERACTION_TYPE_LABELS[t]}
                </option>
              ))}
            </Select>
          </div>

          {!fixedDealId && dealOptions.length > 0 ? (
            <div>
              <Label htmlFor="interaction-deal">Vincular a oportunidade (opcional)</Label>
              <Select
                id="interaction-deal"
                value={dealId}
                onChange={(e) => setDealId(e.target.value)}
              >
                <option value="">Apenas ao cliente</option>
                {dealOptions.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title}
                  </option>
                ))}
              </Select>
            </div>
          ) : null}
        </div>

        <div>
          <Label htmlFor="interaction-content">Resumo do contato / nota</Label>
          <Textarea
            id="interaction-content"
            placeholder="Registre decisoes, proximos passos ou retorno combinado com o cliente..."
            value={content}
            onChange={(e) => setContent(e.target.value)}
            hasError={Boolean(errorMsg)}
          />
          {errorMsg ? (
            <p role="alert" className="mt-1 text-xs text-danger">
              {errorMsg}
            </p>
          ) : null}
        </div>

        <div className="flex justify-end">
          <Button type="submit" size="sm" isLoading={submitting}>
            Registrar interacao
          </Button>
        </div>
      </form>

      {interactions.length === 0 ? (
        <EmptyState
          icon={<MessageSquare className="h-5 w-5" aria-hidden="true" />}
          title="Nenhuma interacao registrada"
          description="Use o formulario acima para documentar ligacoes, reunioes, e-mails ou notas internas."
        />
      ) : (
        <ol className="space-y-3">
          {interactions.map((item) => {
            const Icon = TYPE_ICONS[item.type] ?? StickyNote;
            return (
              <li
                key={item.id}
                className="rounded-xl border border-border-subtle bg-surface p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand/15 text-brand">
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <Badge variant="outline">{INTERACTION_TYPE_LABELS[item.type]}</Badge>
                    {item.dealTitle ? (
                      <Badge variant="secondary">{item.dealTitle}</Badge>
                    ) : null}
                  </div>
                  <span className="text-xs text-muted tabular-nums">
                    {formatDateTimeInTz(item.occurredAt, timeZone)}
                  </span>
                </div>
                <p className="mt-2.5 whitespace-pre-wrap text-sm text-ink">{item.content}</p>
                <p className="mt-2 text-xs text-muted">Registrado por {item.authorName}</p>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
