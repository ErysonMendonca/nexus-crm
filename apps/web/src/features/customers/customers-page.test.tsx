import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { AuthProvider } from '@/features/auth/auth-context';
import { ThemeProvider } from '@/hooks/use-theme';
import { AppRoutes } from '@/routes/app-routes';

const mockAdminMe = {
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
      name: 'Horizonte Demo',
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

function renderCustomers() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={['/clientes']}>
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

describe('CustomersPage (T02.2)', () => {
  it('exibe estado vazio e permite cadastrar novo cliente validando campos obrigatorios', async () => {
    const createdPayloads: Array<Record<string, unknown>> = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/auth/me')) {
        return new Response(JSON.stringify(mockAdminMe), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (url.includes('/users/assignable')) {
        return new Response(
          JSON.stringify({
            data: [{ id: 'usr_admin', name: 'Marina Vasconcelos', email: 'admin@horizonte.demo', role: 'ADMIN' }],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (url.includes('/customers') && init?.method === 'POST') {
        const body = JSON.parse(String(init.body)) as Record<string, unknown>;
        createdPayloads.push(body);
        return new Response(
          JSON.stringify({
            data: {
              id: 'cus_new',
              organizationId: 'org_1',
              ownerId: 'usr_admin',
              owner: { id: 'usr_admin', name: 'Marina Vasconcelos', email: 'admin@horizonte.demo' },
              name: body.name,
              companyName: body.companyName ?? null,
              email: body.email ?? null,
              phone: body.phone ?? null,
              classification: body.classification ?? 'LEAD',
              notes: null,
              archivedAt: null,
              dealsCount: 0,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
          }),
          { status: 201, headers: { 'content-type': 'application/json' } },
        );
      }
      return new Response(
        JSON.stringify({ data: [], meta: { page: 1, pageSize: 20, total: 0, totalPages: 0 } }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    });

    const user = userEvent.setup();
    renderCustomers();

    expect(await screen.findByText(/nenhum cliente encontrado/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /novo cliente/i }));
    await user.type(await screen.findByLabelText(/nome do contato/i), 'Lucas Ficticio');
    await user.type(screen.getByLabelText(/e-mail/i), 'lucas@ficticio.demo');
    await user.click(screen.getByRole('button', { name: /cadastrar cliente/i }));

    await waitFor(() => {
      expect(createdPayloads.length).toBe(1);
    });
    expect(createdPayloads[0]).toMatchObject({
      name: 'Lucas Ficticio',
      email: 'lucas@ficticio.demo',
      classification: 'LEAD',
    });
  });
});
