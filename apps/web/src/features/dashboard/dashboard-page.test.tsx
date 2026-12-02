import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { AuthProvider } from '@/features/auth/auth-context';
import { ThemeProvider } from '@/hooks/use-theme';
import { AppRoutes } from '@/routes/app-routes';

const mockMe = {
  data: {
    user: {
      id: 'usr_admin',
      organizationId: 'org_1',
      managerId: null,
      name: 'Marina Vasconcelos',
      email: 'admin@horizonte.demo',
      role: 'ADMIN',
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
};

function renderDashboard(initialUrl = '/dashboard') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={[initialUrl]}>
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
});

describe('DashboardPage (T03.2)', () => {
  it('renderiza KPIs reais em BRL, selo Estimativa na projecao e atualiza filtro de periodo', async () => {
    const requestedUrls: string[] = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/auth/me')) {
        return new Response(JSON.stringify(mockMe), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (url.includes('/users/assignable')) {
        return new Response(
          JSON.stringify({
            data: [
              { id: 'usr_admin', name: 'Marina Vasconcelos', email: 'admin@horizonte.demo', role: 'ADMIN' },
              { id: 'usr_cons1', name: 'Camila Silva', email: 'camila@horizonte.demo', role: 'CONSULTANT' },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (url.includes('/dashboard')) {
        requestedUrls.push(url);
        return new Response(
          JSON.stringify({
            data: {
              period: {
                preset: url.includes('preset=7d') ? '7d' : 'current_month',
                startDate: '2026-12-01',
                endDate: '2026-12-31',
                startUtc: '2026-12-01T03:00:00.000Z',
                endUtc: '2027-01-01T02:59:59.999Z',
                timezone: 'America/Recife',
              },
              kpis: {
                wonRevenueCents: 120000,
                wonCount: 1,
                lostCount: 1,
                conversionRate: 50,
                openPipelineCents: 350000,
                openDealsCount: 2,
                activeCustomersCount: 6,
              },
              goalProgress: {
                goalId: 'gol_1',
                scope: 'ORGANIZATION',
                targetCents: 240000,
                achievedCents: 120000,
                percentage: 50,
                remainingCents: 120000,
                surplusCents: 0,
                projectedCents: 360000,
                isEstimate: true,
                elapsedDays: 10,
                totalDays: 30,
              },
              revenueSeries: [
                { bucketKey: '2026-12-01', label: '01/12', wonRevenueCents: 120000, wonCount: 1, lostCount: 1 },
              ],
              funnelBreakdown: [
                { stageId: 's1', stageName: 'Proposta', stageColor: '#8B5CF6', stageType: 'OPEN', dealsCount: 2, totalAmountCents: 350000 },
                { stageId: 's2', stageName: 'Ganho', stageColor: '#22C55E', stageType: 'WON', dealsCount: 1, totalAmountCents: 120000 },
              ],
              upcomingTasks: [],
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({ data: [] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });

    const user = userEvent.setup();
    renderDashboard();

    expect(await screen.findByText(/^R\$\s*1\.200,00$/, {}, { timeout: 6000 })).toBeInTheDocument();
    expect(screen.getByText(/^R\$\s*3\.500,00$/)).toBeInTheDocument();
    expect(screen.getByText('Estimativa')).toBeInTheDocument();

    // Alterar filtro para Ultimos 7 dias dispara nova consulta com preset=7d
    await user.click(screen.getByRole('button', { name: /ultimos 7 dias/i }));

    await waitFor(() => {
      expect(requestedUrls.some((u) => u.includes('preset=7d'))).toBe(true);
    });
  });

  it('exibe estado vazio quando nao ha fechamentos nem oportunidades no periodo', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/auth/me')) {
        return new Response(JSON.stringify(mockMe), {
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
      return new Response(JSON.stringify({ data: [] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });

    renderDashboard();

    expect(await screen.findByText(/sem fechamentos no periodo/i)).toBeInTheDocument();
    expect(screen.getByText(/sem meta/i)).toBeInTheDocument();
  });
});
