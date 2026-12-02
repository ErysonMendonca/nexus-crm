import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { AuthProvider } from '@/features/auth/auth-context';
import { ThemeProvider } from '@/hooks/use-theme';
import { AppRoutes } from '@/routes/app-routes';

function buildMePayload(role: 'ADMIN' | 'CONSULTANT', userId: string, name: string) {
  const isAdmin = role === 'ADMIN';
  return {
    data: {
      user: {
        id: userId,
        organizationId: 'org_1',
        managerId: null,
        name,
        email: isAdmin ? 'admin@horizonte.demo' : 'camila.silva@horizonte.demo',
        role,
        active: true,
        themePreference: 'dark',
        lastLoginAt: null,
      },
      organization: {
        id: 'org_1',
        name: 'Horizonte Solucoes Comerciais Ltda',
        slug: 'horizonte-demo',
        timezone: 'America/Recife',
        currency: 'BRL',
      },
      permissions: {
        canManageOrganization: isAdmin,
        canManageUsers: isAdmin,
        canViewTeams: isAdmin,
        canManagePipelineStages: isAdmin,
        canTransferRecords: isAdmin,
        canManageOrgGoals: isAdmin,
        canManageTeamGoals: isAdmin,
        canViewAllAuditLogs: isAdmin,
      },
    },
  };
}

function mockApiFetch(mePayload: ReturnType<typeof buildMePayload>) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = typeof input === 'string' ? input : input.toString();
    if (url.includes('/auth/me')) {
      return new Response(JSON.stringify(mePayload), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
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
    if (url.includes('/customers')) {
      return new Response(
        JSON.stringify({ data: [], meta: { page: 1, pageSize: 20, total: 0, totalPages: 0 } }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }
    return new Response(JSON.stringify({ data: [] }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  });
}

function renderApp(initialPath = '/dashboard') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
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

describe('OnboardingTour — Tutorial passo a passo para novos usuarios', () => {
  it('abre automaticamente para novo Admin, navega entre telas, conclui e permite reabrir', async () => {
    mockApiFetch(buildMePayload('ADMIN', 'usr_admin_tour', 'Marina Vasconcelos'));
    const user = userEvent.setup();
    renderApp('/dashboard');

    expect(
      await screen.findByRole('heading', { name: /olá, marina! bem-vindo ao nexus crm/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/passo 1 de 11/i)).toBeInTheDocument();

    // Avanca para o passo 2 (Dashboard flutuante) e passo 3 (navega para /clientes)
    await user.click(screen.getByRole('button', { name: /iniciar tour guiado/i }));
    expect(await screen.findByText(/passo 2 de 11/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /proximo passo/i }));
    expect(await screen.findByText(/passo 3 de 11/i)).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole('link', { name: /^clientes$/i })).toHaveAttribute(
        'aria-current',
        'page',
      );
    });

    // Pula direto para o passo final e conclui
    await user.click(screen.getByRole('tab', { name: /ir para passo 11: conclusão/i }));
    expect(await screen.findByRole('heading', { name: /tudo pronto para começar/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /concluir tutorial/i }));
    expect(screen.queryByRole('heading', { name: /tudo pronto para começar/i })).not.toBeInTheDocument();

    const saved = window.localStorage.getItem('nexus_crm_onboarding_v1:usr_admin_tour');
    expect(saved).toBeTruthy();
    expect(JSON.parse(saved!).status).toBe('completed');

    // Reabre manualmente pelo botao Tutorial no cabecalho
    await user.click(screen.getByRole('button', { name: /abrir tutorial passo a passo/i }));
    expect(
      await screen.findByRole('heading', { name: /olá, marina! bem-vindo ao nexus crm/i }),
    ).toBeInTheDocument();
  });

  it('adapta etapas para Consultor (sem Equipes), isola estado por usuario e respeita Pular', async () => {
    // Outro usuario ja concluiu o tutorial neste navegador
    window.localStorage.setItem(
      'nexus_crm_onboarding_v1:usr_admin_tour',
      JSON.stringify({
        status: 'completed',
        lastStepIndex: 10,
        completedStepIds: ['welcome'],
        updatedAt: new Date().toISOString(),
      }),
    );

    mockApiFetch(buildMePayload('CONSULTANT', 'usr_cons_new', 'Camila Silva'));
    const user = userEvent.setup();
    const { unmount } = renderApp('/dashboard');

    // Ainda abre automaticamente para a nova Consultora e exibe 10 passos (sem Equipes)
    expect(
      await screen.findByRole('heading', { name: /olá, camila! bem-vindo ao nexus crm/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/passo 1 de 10/i)).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /equipes/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /pular por agora/i }));
    expect(
      screen.queryByRole('heading', { name: /olá, camila! bem-vindo ao nexus crm/i }),
    ).not.toBeInTheDocument();

    unmount();

    // Ao recarregar para o mesmo usuario que pulou, nao abre sozinho novamente
    renderApp('/dashboard');
    expect(await screen.findByRole('heading', { name: /^dashboard$/i })).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: /olá, camila! bem-vindo ao nexus crm/i }),
    ).not.toBeInTheDocument();
  });
});
