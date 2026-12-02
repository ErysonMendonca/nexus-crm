import { useState, type FormEvent } from 'react';
import {
  USER_ROLE_LABELS,
  USER_ROLES,
  type DataResponse,
  type UserListItemDto,
  type UserRole,
} from '@nexus/shared';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { useToast } from '@/components/ui/toast';
import { apiRequest, ApiClientError } from '@/lib/api-client';

interface UserFormDialogProps {
  open: boolean;
  onClose: () => void;
  editingUser?: UserListItemDto | null;
  managers: UserListItemDto[];
  onSaved: () => void;
}

function UserFormDialogContent({
  onClose,
  editingUser,
  managers,
  onSaved,
}: Omit<UserFormDialogProps, 'open'>) {
  const { pushToast } = useToast();
  const [name, setName] = useState(editingUser?.name ?? '');
  const [email, setEmail] = useState(editingUser?.email ?? '');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>(editingUser?.role ?? 'CONSULTANT');
  const [managerId, setManagerId] = useState(editingUser?.managerId ?? '');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const eligibleManagers = managers.filter(
    (m) => m.active && (m.role === 'MANAGER' || m.role === 'ADMIN') && m.id !== editingUser?.id,
  );

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMsg(null);

    if (name.trim().length < 2) {
      setErrorMsg('Informe o nome completo (minimo de 2 caracteres).');
      return;
    }

    if (!editingUser && password.length < 8) {
      setErrorMsg('A senha inicial deve ter no minimo 8 caracteres com letras e numeros.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingUser) {
        await apiRequest<DataResponse<UserListItemDto>>(`/users/${editingUser.id}`, {
          method: 'PATCH',
          body: {
            name: name.trim(),
            role,
            managerId: role === 'CONSULTANT' ? managerId || null : null,
          },
        });
      } else {
        await apiRequest<DataResponse<UserListItemDto>>('/users', {
          method: 'POST',
          body: {
            name: name.trim(),
            email: email.trim().toLowerCase(),
            password,
            role,
            managerId: role === 'CONSULTANT' ? managerId || null : null,
          },
        });
      }

      pushToast({
        variant: 'success',
        title: editingUser ? 'Usuario atualizado' : 'Usuario criado',
        description: `${name.trim()} salvo com sucesso.`,
      });
      onSaved();
      onClose();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMsg(err.details?.[0]?.message ?? err.message);
      } else {
        setErrorMsg('Nao foi possivel salvar o usuario.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={editingUser ? 'Editar usuario' : 'Novo usuario'}
      description={
        editingUser
          ? 'Atualize nome, perfil ou vinculacao a gerente dentro da organizacao.'
          : 'Cadastre um novo membro da equipe na sua organizacao.'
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

        <div>
          <Label htmlFor="usr-name">Nome completo *</Label>
          <Input
            id="usr-name"
            placeholder="Ex.: Mariana Souza"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </div>

        <div>
          <Label htmlFor="usr-email">E-mail corporativo *</Label>
          <Input
            id="usr-email"
            type="email"
            placeholder="usuario@empresa.demo"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={Boolean(editingUser)}
            required
          />
        </div>

        {!editingUser ? (
          <div>
            <Label htmlFor="usr-password">Senha inicial *</Label>
            <Input
              id="usr-password"
              type="password"
              placeholder="Minimo 8 caracteres (letras e numeros)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
        ) : null}

        <div>
          <Label htmlFor="usr-role">Perfil de acesso</Label>
          <Select
            id="usr-role"
            value={role}
            onChange={(e) => setRole(e.target.value as UserRole)}
          >
            {USER_ROLES.map((r) => (
              <option key={r} value={r}>
                {USER_ROLE_LABELS[r]}
              </option>
            ))}
          </Select>
        </div>

        {role === 'CONSULTANT' ? (
          <div>
            <Label htmlFor="usr-manager">Gerente supervisor (opcional)</Label>
            <Select
              id="usr-manager"
              value={managerId}
              onChange={(e) => setManagerId(e.target.value)}
            >
              <option value="">Sem gerente vinculado</option>
              {eligibleManagers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({USER_ROLE_LABELS[m.role]})
                </option>
              ))}
            </Select>
          </div>
        ) : null}

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            Cancelar
          </Button>
          <Button type="submit" isLoading={submitting}>
            {editingUser ? 'Salvar alteracoes' : 'Criar usuario'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function UserFormDialog({ open, ...props }: UserFormDialogProps) {
  if (!open) return null;
  return <UserFormDialogContent key={props.editingUser?.id ?? 'new'} {...props} />;
}
