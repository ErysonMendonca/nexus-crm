import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Moon,
  Sparkles,
  Sun,
} from 'lucide-react';
import { loginSchema, type LoginInput } from '@nexus/shared';
import { NexusLogoMark } from '@/components/brand/nexus-logo';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useTheme } from '@/hooks/use-theme';
import { ApiClientError } from '@/lib/api-client';
import { useAuth } from './auth-context';

const DEMO_ACCOUNTS: Record<string, { label: string; email: string; password: string }> = {
  admin: {
    label: 'Administrador',
    email: 'admin@horizonte.demo',
    password: 'NexusDemo2026!',
  },
  manager: {
    label: 'Gerente',
    email: 'gerente.norte@horizonte.demo',
    password: 'NexusDemo2026!',
  },
  consultant: {
    label: 'Consultor',
    email: 'camila.silva@horizonte.demo',
    password: 'NexusDemo2026!',
  },
};

const PLAN_LABELS: Record<string, string> = {
  essencial: 'Essencial',
  profissional: 'Profissional',
  enterprise: 'Enterprise',
};

export function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { login } = useAuth();
  const { resolvedTheme, toggleTheme } = useTheme();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const demoParam = searchParams.get('demo') ?? '';
  const planParam = searchParams.get('plan') ?? '';
  const preselectedDemo = DEMO_ACCOUNTS[demoParam];
  const selectedPlanLabel = PLAN_LABELS[planParam] ?? null;

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: preselectedDemo?.email ?? '',
      password: preselectedDemo?.password ?? '',
    },
  });

  const fillDemoAccount = (key: keyof typeof DEMO_ACCOUNTS) => {
    const account = DEMO_ACCOUNTS[key];
    if (!account) return;
    setServerError(null);
    setValue('email', account.email, { shouldValidate: true });
    setValue('password', account.password, { shouldValidate: true });
  };

  const onSubmit = async (values: LoginInput) => {
    setServerError(null);
    try {
      await login(values);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      if (err instanceof ApiClientError) {
        setServerError(err.message);
      } else {
        setServerError('Nao foi possivel conectar ao servidor. Verifique se a API esta ativa.');
      }
    }
  };

  return (
    <div className="relative flex min-h-screen w-full max-w-full flex-col items-center justify-center overflow-x-clip bg-canvas px-4 py-12">
      {/* Brilho ambiente sutil atras da logo */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-[radial-gradient(ellipse_at_top,rgba(139,92,246,0.16),rgba(6,182,212,0.06)_48%,transparent_72%)]"
      />

      {/* Barra superior (voltar para welcome + alternador de tema) */}
      <div className="absolute inset-x-4 top-4 z-10 flex items-center justify-between">
        <Link
          to="/welcome"
          className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-surface/85 px-3 py-1.5 text-xs font-medium text-muted backdrop-blur-xs transition-colors hover:bg-elevated hover:text-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Apresentação e planos
        </Link>

        <Button
          variant="outline"
          size="icon"
          onClick={toggleTheme}
          aria-label={resolvedTheme === 'dark' ? 'Ativar tema claro' : 'Ativar tema escuro'}
          title={resolvedTheme === 'dark' ? 'Ativar tema claro' : 'Ativar tema escuro'}
        >
          {resolvedTheme === 'dark' ? (
            <Sun className="h-4 w-4 text-warning" aria-hidden="true" />
          ) : (
            <Moon className="h-4 w-4 text-brand" aria-hidden="true" />
          )}
        </Button>
      </div>

      <div className="relative z-10 w-full max-w-md space-y-6 pt-6">
        <div className="flex flex-col items-center text-center">
          <NexusLogoMark size="xl" animated className="mb-5" />
          <h1 className="text-2xl font-bold tracking-tight text-ink">
            Nexus{' '}
            <span className="bg-gradient-to-r from-brand to-accent bg-clip-text text-transparent">
              CRM
            </span>
          </h1>
          <p className="mt-1 text-sm text-muted">
            Gestão comercial segura para pequenas empresas e equipes de vendas
          </p>
          {selectedPlanLabel ? (
            <Badge variant="primary" className="mt-2.5">
              <Sparkles className="mr-1 h-3 w-3" aria-hidden="true" />
              Demonstração do plano {selectedPlanLabel}
            </Badge>
          ) : null}
        </div>

        <Card className="border-border-subtle/90 shadow-xl">
          <CardHeader>
            <CardTitle>Entrar na sua conta</CardTitle>
            <CardDescription>
              Informe seu e-mail corporativo e senha para acessar sua organização.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
              {serverError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-lg border border-danger/40 bg-danger/10 px-3.5 py-2.5 text-sm text-danger"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{serverError}</span>
                </div>
              ) : null}

              <div>
                <Label htmlFor="login-email">E-mail</Label>
                <div className="relative">
                  <Mail
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
                    aria-hidden="true"
                  />
                  <Input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    placeholder="voce@empresa.demo"
                    hasError={Boolean(errors.email)}
                    className="pl-9"
                    {...register('email')}
                  />
                </div>
                {errors.email ? (
                  <p role="alert" className="mt-1 text-xs text-danger">
                    {errors.email.message}
                  </p>
                ) : null}
              </div>

              <div>
                <Label htmlFor="login-password">Senha</Label>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
                    aria-hidden="true"
                  />
                  <Input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Sua senha"
                    hasError={Boolean(errors.password)}
                    className="pl-9 pr-10"
                    {...register('password')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:text-ink cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
                {errors.password ? (
                  <p role="alert" className="mt-1 text-xs text-danger">
                    {errors.password.message}
                  </p>
                ) : null}
              </div>

              <Button type="submit" className="w-full" isLoading={isSubmitting}>
                Entrar
              </Button>
            </form>

            {/* Atalho de preenchimento rapido para contas ficticias de demonstracao */}
            <div className="border-t border-border-subtle pt-4">
              <p className="mb-2 text-center text-xs text-muted">
                Acesso rápido para demonstração (dados fictícios):
              </p>
              <div className="grid grid-cols-3 gap-2">
                {Object.entries(DEMO_ACCOUNTS).map(([key, acc]) => (
                  <Button
                    key={key}
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => fillDemoAccount(key)}
                    className="text-xs"
                  >
                    {acc.label}
                  </Button>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        <p className="text-center text-xs text-muted">
          Sessões protegidas por cookies HttpOnly, CSRF e isolamento por organização.
        </p>
      </div>
    </div>
  );
}
