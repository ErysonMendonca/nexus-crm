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
      id: 'usr_1',
      organizationId: 'org_1',
      managerId: null,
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
};

function renderAgenda() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={['/agenda']}>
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

describe('AgendaPage (T05.1)', () => {
  it('destaca tarefa vencida, permite concluir e alterna para visualizacao em calendario', async () => {
    let completedCalled = false;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/auth/me')) {
        return new Response(JSON.stringify(mockMe), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (url.includes('/tasks/tsk_1/complete') && init?.method === 'POST') {
        completedCalled = true;
        return new Response(JSON.stringify({ data: { id: 'tsk_1', status: 'COMPLETED' } }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (url.includes('/tasks')) {
        return new Response(
          JSON.stringify({
            data: [
              {
                id: 'tsk_1',
                organizationId: 'org_1',
                assigneeId: 'usr_1',
                assigneeName: 'Camila Silva',
                createdById: 'usr_1',
                createdByName: 'Camila Silva',
                customerId: null,
                customerName: null,
                dealId: null,
                dealTitle: null,
                title: 'Retorno atrasado proposta',
                description: null,
                type: 'FOLLOW_UP',
                dueAt: '2026-12-01T12:00:00.000Z',
                priority: 'URGENT',
                status: 'PENDING',
                isOverdue: true,
                completedAt: null,
                createdAt: '2026-11-30T12:00:00.000Z',
                updatedAt: '2026-11-30T12:00:00.000Z',
              },
            ],
            meta: { page: 1, pageSize: 200, total: 1, totalPages: 1 },
            summary: { pendingCount: 1, overdueCount: 1, completedCount: 0 },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      return new Response(
        JSON.stringify({ data: [], meta: { page: 1, pageSize: 100, total: 0, totalPages: 0 } }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    });

    const user = userEvent.setup();
    renderAgenda();

    expect(
      await screen.findByText('Retorno atrasado proposta', {}, { timeout: 6000 }),
    ).toBeInTheDocument();
    expect(screen.getByText('Vencida')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /concluir/i }));
    await waitFor(() => {
      expect(completedCalled).toBe(true);
    });

    // Alterna para Calendario Mensal
    await user.click(screen.getByRole('button', { name: /calendario/i }));
    expect(await screen.findByText('Dom')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /mes anterior/i })).toBeInTheDocument();
  });
});
