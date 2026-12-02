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

function renderAt(path: string) {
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

describe('CRM Kanban acessivel e motivo obrigatorio de perda (T02.5)', () => {
  it('renderiza colunas com totais BRL, move etapa sem arrastar e exige motivo ao mover para Perdido', async () => {
    const moveCalls: Array<{ url: string; body: Record<string, unknown> }> = [];

    const stages = [
      { id: 'stg_open', organizationId: 'org_1', name: 'Proposta', position: 0, color: '#F59E0B', type: 'OPEN', isDefault: true },
      { id: 'stg_won', organizationId: 'org_1', name: 'Ganho', position: 1, color: '#22C55E', type: 'WON', isDefault: false },
      { id: 'stg_lost', organizationId: 'org_1', name: 'Perdido', position: 2, color: '#EF4444', type: 'LOST', isDefault: false },
    ];

    const deal = {
      id: 'dl_1',
      organizationId: 'org_1',
      customerId: 'cus_1',
      customerName: 'Cliente Ficticio',
      customerCompanyName: 'Empresa Demo',
      ownerId: 'usr_1',
      ownerName: 'Camila Silva',
      stageId: 'stg_open',
      stageName: 'Proposta',
      stageColor: '#F59E0B',
      stageType: 'OPEN',
      title: 'Implantacao R$ 1.200',
      amountCents: 120000,
      priority: 'HIGH',
      expectedCloseAt: null,
      closedAt: null,
      lossReason: null,
      archivedAt: null,
      createdAt: '2026-12-01T12:00:00.000Z',
      updatedAt: '2026-12-01T12:00:00.000Z',
    };

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/auth/me')) {
        return new Response(JSON.stringify(mockMe), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (url.includes('/pipeline/stages')) {
        return new Response(JSON.stringify({ data: stages }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (url.includes('/users/assignable')) {
        return new Response(
          JSON.stringify({ data: [{ id: 'usr_1', name: 'Camila Silva', email: 'camila@horizonte.demo', role: 'CONSULTANT' }] }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (url.includes('/customers')) {
        return new Response(
          JSON.stringify({ data: [], meta: { page: 1, pageSize: 100, total: 0, totalPages: 0 } }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (url.includes('/deals/dl_1/move') && init?.method === 'POST') {
        const parsed = JSON.parse(String(init.body)) as Record<string, unknown>;
        moveCalls.push({ url, body: parsed });
        return new Response(JSON.stringify({ data: { ...deal, stageId: parsed.toStageId } }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (url.includes('/deals?view=kanban')) {
        return new Response(
          JSON.stringify({
            data: {
              totalDeals: 1,
              totalOpenAmountCents: 120000,
              columns: [
                { stage: stages[0], count: 1, totalAmountCents: 120000, deals: [deal] },
                { stage: stages[1], count: 0, totalAmountCents: 0, deals: [] },
                { stage: stages[2], count: 0, totalAmountCents: 0, deals: [] },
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

    const user = userEvent.setup();
    renderAt('/crm');

    expect(await screen.findByText('Implantacao R$ 1.200')).toBeInTheDocument();

    // Seleciona etapa Perdido no seletor acessivel sem arrastar -> deve abrir modal de motivo obrigatorio
    const stageSelect = screen.getByLabelText(/mover implantacao r\$ 1\.200 para etapa/i);
    await user.selectOptions(stageSelect, 'stg_lost');

    expect(await screen.findByRole('heading', { name: /registrar perda/i })).toBeInTheDocument();
    expect(moveCalls.length).toBe(0);

    // Preenche motivo e confirma
    await user.type(screen.getByLabelText(/motivo da perda/i), 'Orcamento adiado para proximo mes');
    await user.click(screen.getByRole('button', { name: /confirmar perda/i }));

    await waitFor(() => {
      expect(moveCalls.length).toBe(1);
    });
    expect(moveCalls[0]!.body).toMatchObject({
      toStageId: 'stg_lost',
      lossReason: 'Orcamento adiado para proximo mes',
    });
  });
});
