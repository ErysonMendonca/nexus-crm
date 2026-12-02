import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { AuthProvider } from '@/features/auth/auth-context';
import { ThemeProvider } from '@/hooks/use-theme';
import { AppRoutes } from '@/routes/app-routes';

function renderGoals(path = '/metas') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={[path]}>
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

describe('GoalsPage e permissoes de Metas/Equipes (T04.2)', () => {
  it('exibe metas com selo Estimativa e ranking ordenado; oculta acoes administrativas para Consultor', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/auth/me')) {
        return new Response(
          JSON.stringify({
            data: {
              user: {
                id: 'usr_c1',
                organizationId: 'org_1',
                managerId: 'usr_m1',
                name: 'Camila Silva',
                email: 'camila@horizonte.demo',
                role: 'CONSULTANT',
                active: true,
                themePreference: 'dark',
                lastLoginAt: null,
              },
              organization: {
                id: 'org_1',
                name: 'Horizonte Demo',
                slug: 'horizonte-demo',
                timezone: 'America/Recife',
                currency: 'BRL',
              },
              permissions: {
                canManageOrganization: false,
                canManageUsers: false,
                canViewTeams: false,
                canManagePipelineStages: false,
                canTransferRecords: false,
                canManageOrgGoals: false,
                canManageTeamGoals: false,
                canViewAllAuditLogs: false,
              },
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (url.includes('/goals')) {
        return new Response(
          JSON.stringify({
            data: {
              period: { startDate: '2026-12-01', endDate: '2026-12-31', timezone: 'America/Recife' },
              goals: [
                {
                  id: 'g1',
                  organizationId: 'org_1',
                  scope: 'INDIVIDUAL',
                  userId: 'usr_c1',
                  userName: 'Camila Silva',
                  managerId: null,
                  managerName: null,
                  periodStart: '2026-12-01T03:00:00.000Z',
                  periodEnd: '2027-01-01T02:59:59.999Z',
                  startDate: '2026-12-01',
                  endDate: '2026-12-31',
                  targetCents: 600000,
                  achievedCents: 300000,
                  percentage: 50,
                  remainingCents: 300000,
                  surplusCents: 0,
                  projectedCents: 900000,
                  isEstimate: true,
                  elapsedDays: 10,
                  totalDays: 30,
                  archivedAt: null,
                },
              ],
              ranking: [
                {
                  rank: 1,
                  userId: 'usr_c1',
                  name: 'Camila Silva',
                  email: 'camila@horizonte.demo',
                  role: 'CONSULTANT',
                  managerName: 'Carlos Rocha',
                  wonRevenueCents: 300000,
                  wonCount: 2,
                  lostCount: 0,
                  conversionRate: 100,
                  openPipelineCents: 150000,
                  targetCents: 600000,
                  goalPercentage: 50,
                },
              ],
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

    renderGoals('/metas');

    expect(await screen.findByText('Estimativa', {}, { timeout: 6000 })).toBeInTheDocument();
    expect(screen.getByText('#1')).toBeInTheDocument();
    // Consultor NAO deve ver botao "Nova meta" nem link "Equipes" na sidebar
    expect(screen.queryByRole('button', { name: /nova meta/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^equipes$/i })).not.toBeInTheDocument();
  });

  it('permite que Gerente cadastre meta de equipe validando campos', async () => {
    const createdGoals: Array<Record<string, unknown>> = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/auth/me')) {
        return new Response(
          JSON.stringify({
            data: {
              user: {
                id: 'usr_m1',
                organizationId: 'org_1',
                managerId: null,
                name: 'Carlos Rocha',
                email: 'gerente@horizonte.demo',
                role: 'MANAGER',
                active: true,
                themePreference: 'dark',
                lastLoginAt: null,
              },
              organization: {
                id: 'org_1',
                name: 'Horizonte Demo',
                slug: 'horizonte-demo',
                timezone: 'America/Recife',
                currency: 'BRL',
              },
              permissions: {
                canManageOrganization: false,
                canManageUsers: false,
                canViewTeams: true,
                canManagePipelineStages: false,
                canTransferRecords: true,
                canManageOrgGoals: false,
                canManageTeamGoals: true,
                canViewAllAuditLogs: false,
              },
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (url.includes('/users/assignable')) {
        return new Response(
          JSON.stringify({
            data: [
              { id: 'usr_m1', name: 'Carlos Rocha', email: 'gerente@horizonte.demo', role: 'MANAGER' },
              { id: 'usr_c1', name: 'Camila Silva', email: 'camila@horizonte.demo', role: 'CONSULTANT' },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (url.includes('/goals') && init?.method === 'POST') {
        createdGoals.push(JSON.parse(String(init.body)) as Record<string, unknown>);
        return new Response(JSON.stringify({ data: { id: 'g_new' } }), {
          status: 201,
          headers: { 'content-type': 'application/json' },
        });
      }
      return new Response(
        JSON.stringify({
          data: {
            period: { startDate: '2026-12-01', endDate: '2026-12-31', timezone: 'America/Recife' },
            goals: [],
            ranking: [],
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    });

    const user = userEvent.setup();
    renderGoals('/metas');

    const newBtn = await screen.findByRole('button', { name: /nova meta/i }, { timeout: 6000 });
    await user.click(newBtn);

    await user.type(await screen.findByLabelText(/valor da meta/i), '12.500,00');
    await user.click(screen.getByRole('button', { name: /cadastrar meta/i }));

    await waitFor(() => {
      expect(createdGoals.length).toBe(1);
    });
    expect(createdGoals[0]).toMatchObject({
      scope: 'TEAM',
      managerId: 'usr_m1',
      targetCents: 1250000,
    });
  });
});
