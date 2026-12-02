import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Eye, EyeOff, Lock, Mail, Moon, Sun } from 'lucide-react';
import { loginSchema, type LoginInput } from '@nexus/shared';
import { NexusLoadingScreen } from '@/components/brand/nexus-loading-screen';
import { NexusBrand, NexusLogoMark } from '@/components/brand/nexus-logo';
import { Button } from '@/components/ui/button';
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

const BRAND_PILLARS = [
  { code: '01', text: 'Pipeline Kanban e histórico imutável em tempo real' },
  { code: '02', text: 'Metas por equipe, ranking comercial e relatórios conciliados' },
  { code: '03', text: 'Sessões HttpOnly, CSRF e isolamento estrito por organização' },
] as const;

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
    <div className="relative min-h-screen w-full max-w-full overflow-x-clip bg-canvas text-ink lg:grid lg:grid-cols-12">
      {/* Tela de abertura leve com logo Nexus */}
      <NexusLoadingScreen durationMs={700} caption="Autenticação segura" />

      {/* Painel esquerdo arquitetonico com logo em movimento continuo (desktop) */}
      <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-border-subtle bg-surface/65 p-10 lg:col-span-6 lg:flex xl:p-14">
        <div
          aria-hidden="true"
          className="nexus-grid-bg pointer-events-none absolute inset-0 opacity-45"
        />

        <div className="relative z-10 flex items-center justify-between">
          <Link to="/welcome">
            <NexusBrand subtitle="Gestão Comercial" size="sm" />
          </Link>
          <Link
            to="/welcome"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted transition-colors hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Voltar à apresentação
          </Link>
        </div>

        {/* Emblema Nexus em fluxo continuo (figura-8) */}
        <div className="relative z-10 my-12 flex flex-col items-center justify-center">
          <div className="nexus-login-drift">
            <NexusLogoMark size="xl" animated />
          </div>
          <p className="mt-10 max-w-md text-center text-2xl font-semibold tracking-[-0.02em] text-ink">
            Sua operação comercial organizada em um só fluxo.
          </p>
          <p className="mt-2.5 max-w-sm text-center text-sm leading-relaxed text-muted">
            Do primeiro contato ao fechamento, com dados reais e histórico preservado.
          </p>
        </div>

        <div className="relative z-10 space-y-3 border-t border-border-subtle pt-6">
          {BRAND_PILLARS.map((pillar) => (
            <div key={pillar.code} className="flex items-center gap-3 text-xs text-muted">
              <span className="font-mono text-[11px] text-brand">{pillar.code}</span>
              <span>{pillar.text}</span>
            </div>
          ))}
        </div>
      </aside>

      {/* Painel direito — Formulario de autenticacao */}
      <main className="relative flex min-h-screen flex-col justify-between px-4 py-6 sm:px-8 lg:col-span-6 lg:px-14">
        <div className="flex items-center justify-between">
          <Link
            to="/welcome"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted transition-colors hover:text-ink lg:invisible"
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

        <div className="mx-auto my-8 w-full max-w-sm space-y-7">
          {/* Logo animada tambem no mobile */}
          <div className="flex flex-col items-center text-center lg:hidden">
            <div className="nexus-login-drift mb-4">
              <NexusLogoMark size="lg" animated />
            </div>
            <p className="text-lg font-semibold tracking-tight text-ink">Nexus CRM</p>
          </div>

          <div>
            <h1 className="text-2xl font-semibold tracking-[-0.02em] text-ink">
              Entrar na sua conta
            </h1>
            <p className="mt-1.5 text-sm text-muted">
              Informe seu e-mail corporativo e senha para acessar sua organização.
            </p>
            {selectedPlanLabel ? (
              <p className="mt-2 border-l-2 border-brand pl-3 text-xs text-muted">
                Demonstração do plano <strong className="text-ink">{selectedPlanLabel}</strong> —
                credenciais fictícias preenchidas abaixo.
              </p>
            ) : null}
          </div>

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

          {/* Preenchimento rapido para testes de perfil */}
          <div className="border-t border-border-subtle pt-5">
            <p className="mb-2.5 text-xs text-muted">
              Preencher acesso demonstrativo por perfil:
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
        </div>

        <p className="text-center text-xs text-muted lg:text-left">
          Sessões protegidas por cookies HttpOnly, CSRF e isolamento por organização.
        </p>
      </main>
    </div>
  );
}
