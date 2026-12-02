import { useState, type FormEvent } from 'react';
import {
  CUSTOMER_CLASSIFICATION_LABELS,
  CUSTOMER_CLASSIFICATIONS,
  type AssignableUserDto,
  type CustomerClassification,
  type CustomerDto,
  type CustomerMutationResponseDto,
} from '@nexus/shared';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/toast';
import { apiRequest, ApiClientError } from '@/lib/api-client';

interface CustomerFormDialogProps {
  open: boolean;
  onClose: () => void;
  editingCustomer?: CustomerDto | null;
  assignableUsers: AssignableUserDto[];
  canChooseOwner: boolean;
  currentUserId: string;
  onSaved: (customer: CustomerDto) => void;
}

function CustomerFormDialogContent({
  onClose,
  editingCustomer,
  assignableUsers,
  canChooseOwner,
  currentUserId,
  onSaved,
}: Omit<CustomerFormDialogProps, 'open'>) {
  const { pushToast } = useToast();
  const [name, setName] = useState(editingCustomer?.name ?? '');
  const [companyName, setCompanyName] = useState(editingCustomer?.companyName ?? '');
  const [email, setEmail] = useState(editingCustomer?.email ?? '');
  const [phone, setPhone] = useState(editingCustomer?.phone ?? '');
  const [classification, setClassification] = useState<CustomerClassification>(
    editingCustomer?.classification ?? 'LEAD',
  );
  const [ownerId, setOwnerId] = useState(editingCustomer?.ownerId ?? currentUserId);
  const [notes, setNotes] = useState(editingCustomer?.notes ?? '');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMsg(null);

    if (name.trim().length < 2) {
      setErrorMsg('Informe o nome do cliente (minimo de 2 caracteres).');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        companyName: companyName.trim() || null,
        email: email.trim() || null,
        phone: phone.trim() || null,
        classification,
        notes: notes.trim() || null,
        ...(!editingCustomer && canChooseOwner ? { ownerId } : {}),
      };

      const res = editingCustomer
        ? await apiRequest<CustomerMutationResponseDto>(`/customers/${editingCustomer.id}`, {
            method: 'PATCH',
            body: payload,
          })
        : await apiRequest<CustomerMutationResponseDto>('/customers', {
            method: 'POST',
            body: payload,
          });

      pushToast({
        variant: 'success',
        title: editingCustomer ? 'Cliente atualizado' : 'Cliente cadastrado',
        description: res.warnings?.[0] ?? `${res.data.name} salvo com sucesso.`,
      });

      onSaved(res.data);
      onClose();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMsg(err.details?.[0]?.message ?? err.message);
      } else {
        setErrorMsg('Nao foi possivel salvar o cliente.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={editingCustomer ? 'Editar cliente' : 'Novo cliente'}
      description={
        editingCustomer
          ? 'Atualize os dados de contato, classificacao e observacoes.'
          : 'Cadastre um novo lead ou cliente ficticio na sua carteira.'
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

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="cust-name">Nome do contato *</Label>
            <Input
              id="cust-name"
              placeholder="Ex.: Beatriz Nogueira"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <div>
            <Label htmlFor="cust-company">Empresa</Label>
            <Input
              id="cust-company"
              placeholder="Ex.: Comercio Ficticio Ltda"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="cust-email">E-mail</Label>
            <Input
              id="cust-email"
              type="email"
              placeholder="contato@empresa.exemplo"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="cust-phone">Telefone</Label>
            <Input
              id="cust-phone"
              placeholder="(81) 99999-0000"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="cust-classification">Classificacao</Label>
            <Select
              id="cust-classification"
              value={classification}
              onChange={(e) => setClassification(e.target.value as CustomerClassification)}
            >
              {CUSTOMER_CLASSIFICATIONS.map((c) => (
                <option key={c} value={c}>
                  {CUSTOMER_CLASSIFICATION_LABELS[c]}
                </option>
              ))}
            </Select>
          </div>

          {!editingCustomer && canChooseOwner && assignableUsers.length > 1 ? (
            <div>
              <Label htmlFor="cust-owner">Responsavel</Label>
              <Select
                id="cust-owner"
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
        </div>

        <div>
          <Label htmlFor="cust-notes">Observacoes</Label>
          <Textarea
            id="cust-notes"
            placeholder="Contexto comercial, preferencias de contato ou observacoes relevantes..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            Cancelar
          </Button>
          <Button type="submit" isLoading={submitting}>
            {editingCustomer ? 'Salvar alteracoes' : 'Cadastrar cliente'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function CustomerFormDialog({ open, ...props }: CustomerFormDialogProps) {
  if (!open) return null;
  return <CustomerFormDialogContent key={props.editingCustomer?.id ?? 'new'} {...props} />;
}
