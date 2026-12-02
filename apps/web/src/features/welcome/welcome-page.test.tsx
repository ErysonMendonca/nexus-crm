import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { AuthProvider } from '@/features/auth/auth-context';
import { ThemeProvider } from '@/hooks/use-theme';
import { AppRoutes } from '@/routes/app-routes';

function renderPublicApp(initialPath = '/') {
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

describe('WelcomePage — Recepcao editorial, Beneficios, Planos e Logo Fluida', () => {
  it('exibe logo fluida, beneficios e planos sem badges genericos, alterna mensal/anual e navega ao login demo', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'Autenticacao obrigatoria.' } }),
        { status: 401, headers: { 'content-type': 'application/json' } },
      ),
    );

    const user = userEvent.setup();
    renderPublicApp('/');

    expect(
      await screen.findByRole('heading', {
        name: /controle real do funil comercial, do primeiro contato ao fechamento/i,
      }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('img', { name: /logo nexus crm/i }).length).toBeGreaterThan(0);

    // Beneficios e planos visiveis (padrao: anual com -20%)
    expect(screen.getByText(/funil kanban com controle total/i)).toBeInTheDocument();
    expect(screen.getByText('R$ 159')).toBeInTheDocument();

    // Alternar para cobranca mensal atualiza precos
    await user.click(screen.getByRole('button', { name: /cobrança mensal/i }));
    expect(screen.getByText('R$ 199')).toBeInTheDocument();

    // Abrir modal do plano Profissional e ir para demonstracao no Login
    await user.click(screen.getByRole('button', { name: /começar no profissional/i }));
    expect(
      await screen.findByRole('heading', { name: /plano profissional — nexus crm/i }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /acessar demonstração agora/i }));

    expect(await screen.findByRole('heading', { name: /entrar na sua conta/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/e-mail/i)).toHaveValue('admin@horizonte.demo');
    expect(screen.getByText(/demonstração do plano/i)).toBeInTheDocument();
  });
});
