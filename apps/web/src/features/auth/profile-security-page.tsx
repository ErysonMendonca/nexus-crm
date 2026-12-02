import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { GraduationCap, KeyRound, Moon, RotateCcw, Sun, User } from 'lucide-react';
import {
  changePasswordSchema,
  updatePreferencesSchema,
  USER_ROLE_LABELS,
  type ChangePasswordInput,
  type ThemePreference,
  type UpdatePreferencesInput,
} from '@nexus/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/toast';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import { useOnboarding } from '@/features/onboarding/onboarding-context';
import { useAuth } from './auth-context';

export function ProfileSecurityPage() {
  const { session, updatePreferences } = useAuth();
  const {
    status: onboardingStatus,
    steps: onboardingSteps,
    completedStepIds,
    openTour,
    resetTour,
  } = useOnboarding();
  const { pushToast } = useToast();
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const profileForm = useForm<UpdatePreferencesInput>({
    resolver: zodResolver(updatePreferencesSchema),
    defaultValues: {
      name: session?.user.name ?? '',
      themePreference: session?.user.themePreference ?? 'dark',
    },
  });

  const passwordForm = useForm<ChangePasswordInput>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      currentPassword: '',
      newPassword: '',
    },
  });

  const selectedTheme = useWatch({
    control: profileForm.control,
    name: 'themePreference',
  });

  if (!session) return null;

  const onSaveProfile = async (values: UpdatePreferencesInput) => {
    try {
      await updatePreferences(values);
      pushToast({
        variant: 'success',
        title: 'Preferencias atualizadas',
        description: 'Seu nome e tema preferido foram salvos no servidor.',
      });
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Erro ao salvar perfil',
        description: err instanceof ApiClientError ? err.message : 'Tente novamente.',
      });
    }
  };

  const onChangePassword = async (values: ChangePasswordInput) => {
    setPasswordError(null);
    try {
      await apiRequest('/auth/change-password', {
        method: 'POST',
        body: values,
      });
      passwordForm.reset();
      pushToast({
        variant: 'success',
        title: 'Senha alterada com sucesso',
        description: 'Todas as outras sessoes ativas foram encerradas por seguranca.',
      });
    } catch (err) {
      if (err instanceof ApiClientError) {
        setPasswordError(err.message);
      } else {
        setPasswordError('Nao foi possivel alterar a senha.');
      }
    }
  };

  const selectThemeOption = (theme: ThemePreference) => {
    profileForm.setValue('themePreference', theme, { shouldDirty: true, shouldValidate: true });
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold tracking-tight text-ink">Perfil e Seguranca</h2>
        <p className="text-sm text-muted">
          Gerencie seus dados de exibicao, tema da interface e senha de acesso.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <User className="h-4 w-4 text-brand" aria-hidden="true" />
                <CardTitle>Dados do Perfil</CardTitle>
              </div>
              <Badge variant="primary">{USER_ROLE_LABELS[session.user.role]}</Badge>
            </div>
            <CardDescription>
              Organizacao: <strong className="text-ink">{session.organization.name}</strong> (
              {session.organization.timezone})
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={profileForm.handleSubmit(onSaveProfile)} className="space-y-4">
              <div>
                <Label htmlFor="profile-email">E-mail</Label>
                <Input id="profile-email" value={session.user.email} disabled />
              </div>

              <div>
                <Label htmlFor="profile-name">Nome de exibicao</Label>
                <Input
                  id="profile-name"
                  hasError={Boolean(profileForm.formState.errors.name)}
                  {...profileForm.register('name')}
                />
                {profileForm.formState.errors.name ? (
                  <p role="alert" className="mt-1 text-xs text-danger">
                    {profileForm.formState.errors.name.message}
                  </p>
                ) : null}
              </div>

              <div>
                <Label>Tema da interface</Label>
                <div className="grid grid-cols-2 gap-3">
                  <Button
                    type="button"
                    variant={selectedTheme === 'dark' ? 'primary' : 'outline'}
                    onClick={() => selectThemeOption('dark')}
                  >
                    <Moon className="h-4 w-4" aria-hidden="true" />
                    Escuro
                  </Button>
                  <Button
                    type="button"
                    variant={selectedTheme === 'light' ? 'primary' : 'outline'}
                    onClick={() => selectThemeOption('light')}
                  >
                    <Sun className="h-4 w-4" aria-hidden="true" />
                    Claro
                  </Button>
                </div>
              </div>

              <Button type="submit" isLoading={profileForm.formState.isSubmitting}>
                Salvar preferencias
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-accent" aria-hidden="true" />
              <CardTitle>Alterar Senha</CardTitle>
            </div>
            <CardDescription>
              Minimo de 8 caracteres contendo letras e numeros. Outras sessoes serao revogadas.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={passwordForm.handleSubmit(onChangePassword)} className="space-y-4">
              {passwordError ? (
                <div
                  role="alert"
                  className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger"
                >
                  {passwordError}
                </div>
              ) : null}

              <div>
                <Label htmlFor="current-password">Senha atual</Label>
                <Input
                  id="current-password"
                  type="password"
                  autoComplete="current-password"
                  hasError={Boolean(passwordForm.formState.errors.currentPassword)}
                  {...passwordForm.register('currentPassword')}
                />
                {passwordForm.formState.errors.currentPassword ? (
                  <p role="alert" className="mt-1 text-xs text-danger">
                    {passwordForm.formState.errors.currentPassword.message}
                  </p>
                ) : null}
              </div>

              <div>
                <Label htmlFor="new-password">Nova senha</Label>
                <Input
                  id="new-password"
                  type="password"
                  autoComplete="new-password"
                  hasError={Boolean(passwordForm.formState.errors.newPassword)}
                  {...passwordForm.register('newPassword')}
                />
                {passwordForm.formState.errors.newPassword ? (
                  <p role="alert" className="mt-1 text-xs text-danger">
                    {passwordForm.formState.errors.newPassword.message}
                  </p>
                ) : null}
              </div>

              <Button type="submit" isLoading={passwordForm.formState.isSubmitting}>
                Atualizar senha
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Tutorial de Primeiros Passos */}
      <Card>
        <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand/15 text-brand">
              <GraduationCap className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-semibold text-ink">Tutorial de Primeiros Passos</h3>
                <Badge
                  variant={
                    onboardingStatus === 'completed'
                      ? 'success'
                      : onboardingStatus === 'dismissed'
                        ? 'warning'
                        : 'primary'
                  }
                >
                  {onboardingStatus === 'completed'
                    ? 'Concluido'
                    : onboardingStatus === 'dismissed'
                      ? 'Em andamento'
                      : 'Pendente'}
                </Badge>
              </div>
              <p className="mt-1 text-sm text-muted">
                Tour guiado passo a passo adaptado ao seu perfil ({USER_ROLE_LABELS[session.user.role]}
                ) — {completedStepIds.length} de {onboardingSteps.length} etapa(s) visitada(s).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={resetTour}>
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Reiniciar do zero
            </Button>
            <Button size="sm" onClick={() => openTour()}>
              <GraduationCap className="h-4 w-4" aria-hidden="true" />
              {onboardingStatus === 'completed' ? 'Rever tutorial' : 'Abrir tutorial'}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
