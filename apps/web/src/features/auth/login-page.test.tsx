import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { ThemeProvider } from '@/hooks/use-theme';
import { AppRoutes } from '@/routes/app-routes';
import { AuthProvider } from './auth-context';

function renderAppAt(initialPath: string) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={[initialPath]}>
              <AppRoutes />
            </MemoryRouter>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe('LoginPage e protecao de rotas (T01.5)', () => {
  it('redireciona rota protegida para /login quando nao autenticado', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'Autenticacao obrigatoria.' } }),
        { status: 401, headers: { 'content-type': 'application/json' } },
      ),
    );

    renderAppAt('/dashboard');

    expect(await screen.findByRole('heading', { name: /entrar na sua conta/i })).toBeInTheDocument();
  });

  it('valida campos obrigatorios e alterna entre tema escuro e claro', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'Autenticacao obrigatoria.' } }),
        { status: 401, headers: { 'content-type': 'application/json' } },
      ),
    );

    const user = userEvent.setup();
    renderAppAt('/login');

    const submitBtn = await screen.findByRole('button', { name: /^entrar$/i });
    await user.click(submitBtn);

    expect(await screen.findByText(/informe um e-mail valido/i)).toBeInTheDocument();
    expect(await screen.findByText(/informe sua senha/i)).toBeInTheDocument();

    // Alternancia de tema escuro -> claro
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    const themeToggle = screen.getByRole('button', { name: /ativar tema claro/i });
    await user.click(themeToggle);
    expect(document.documentElement.classList.contains('light')).toBe(true);
  });

  it('exibe erro retornado pela API quando credenciais sao invalidas', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/auth/login')) {
        return new Response(
          JSON.stringify({
            error: { code: 'INVALID_CREDENTIALS', message: 'E-mail ou senha invalidos.' },
          }),
          { status: 401, headers: { 'content-type': 'application/json' } },
        );
      }
      return new Response(
        JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'Autenticacao obrigatoria.' } }),
        { status: 401, headers: { 'content-type': 'application/json' } },
      );
    });

    const user = userEvent.setup();
    renderAppAt('/login');

    await user.type(await screen.findByLabelText(/e-mail/i), 'admin@horizonte.demo');
    await user.type(screen.getByLabelText(/^senha$/i), 'SenhaErrada123');
    await user.click(screen.getByRole('button', { name: /^entrar$/i }));

    expect(await screen.findByText(/e-mail ou senha invalidos/i)).toBeInTheDocument();
  });

  it('autentica com sucesso e exibe visao geral da organizacao', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/auth/login')) {
        return new Response(
          JSON.stringify({
            data: {
              user: {
                id: 'usr_1',
                organizationId: 'org_1',
                managerId: null,
                name: 'Marina Vasconcelos',
                email: 'admin@horizonte.demo',
                role: 'ADMIN',
                active: true,
                themePreference: 'dark',
                lastLoginAt: new Date().toISOString(),
              },
              organization: {
                id: 'org_1',
                name: 'Horizonte Solucoes Comerciais Ltda',
                slug: 'horizonte-demo',
                timezone: 'America/Recife',
                currency: 'BRL',
              },
              permissions: {
                canManageOrganization: true,
                canManageUsers: true,
                canViewTeams: true,
                canManagePipelineStages: true,
                canTransferRecords: true,
                canManageOrgGoals: true,
                canManageTeamGoals: true,
                canViewAllAuditLogs: true,
              },
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (url.includes('/dashboard')) {
        return new Response(
          JSON.stringify({
            data: {
              period: {
                preset: 'current_month',
                startDate: '2026-12-01',
                endDate: '2026-12-31',
                startUtc: '2026-12-01T03:00:00.000Z',
                endUtc: '2027-01-01T02:59:59.999Z',
                timezone: 'America/Recife',
              },
              kpis: {
                wonRevenueCents: 0,
                wonCount: 0,
                lostCount: 0,
                conversionRate: 0,
                openPipelineCents: 0,
                openDealsCount: 0,
                activeCustomersCount: 0,
              },
              goalProgress: {
                goalId: null,
                scope: 'ORGANIZATION',
                targetCents: null,
                achievedCents: 0,
                percentage: null,
                remainingCents: null,
                surplusCents: 0,
                projectedCents: null,
                isEstimate: false,
                elapsedDays: 2,
                totalDays: 31,
              },
              revenueSeries: [],
              funnelBreakdown: [],
              upcomingTasks: [],
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (url.includes('/users/assignable')) {
        return new Response(JSON.stringify({ data: [] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      return new Response(
        JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'Autenticacao obrigatoria.' } }),
        { status: 401, headers: { 'content-type': 'application/json' } },
      );
    });

    const user = userEvent.setup();
    renderAppAt('/login');

    await user.type(await screen.findByLabelText(/e-mail/i), 'admin@horizonte.demo');
    await user.type(screen.getByLabelText(/^senha$/i), 'NexusDemo2026!');
    await user.click(screen.getByRole('button', { name: /^entrar$/i }));

    await waitFor(
      () => {
        expect(screen.getByText('Marina Vasconcelos')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: /^dashboard$/i })).toHaveAttribute(
          'aria-current',
          'page',
        );
      },
      { timeout: 6000 },
    );
  });
});
