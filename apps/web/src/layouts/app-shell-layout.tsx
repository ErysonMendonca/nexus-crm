import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  Building2,
  CalendarClock,
  Columns3,
  FileBarChart2,
  GraduationCap,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
  Target,
  Users,
  UsersRound,
  X,
} from 'lucide-react';
import { USER_ROLE_LABELS } from '@nexus/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useTheme } from '@/hooks/use-theme';
import { cn } from '@/lib/cn';
import { useAuth } from '@/features/auth/auth-context';
import { useOnboarding } from '@/features/onboarding/onboarding-context';

interface NavItem {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  requiresTeamsAccess?: boolean;
}

const ACTIVE_NAV_ITEMS: NavItem[] = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/crm', label: 'CRM / Kanban', icon: Columns3 },
  { to: '/clientes', label: 'Clientes', icon: Users },
  { to: '/equipes', label: 'Equipes', icon: UsersRound, requiresTeamsAccess: true },
  { to: '/metas', label: 'Metas', icon: Target },
  { to: '/agenda', label: 'Agenda', icon: CalendarClock },
  { to: '/relatorios', label: 'Relatorios', icon: FileBarChart2 },
  { to: '/auditoria', label: 'Auditoria', icon: History },
  { to: '/configuracoes', label: 'Configuracoes', icon: Settings },
];

export function AppShellLayout({ children }: { children: ReactNode }) {
  const { session, logout, updatePreferences } = useAuth();
  const { openTour, status: onboardingStatus } = useOnboarding();
  const { resolvedTheme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  if (!session) return null;

  const handleToggleTheme = async () => {
    const next = toggleTheme();
    try {
      await updatePreferences({ themePreference: next });
    } catch {
      // Mantem alternancia visual local mesmo se rede falhar
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      navigate('/login', { replace: true });
    } finally {
      setLoggingOut(false);
    }
  };

  const visibleNavItems = ACTIVE_NAV_ITEMS.filter(
    (item) => !item.requiresTeamsAccess || session.permissions.canViewTeams,
  );

  const renderNavLinks = (onSelect?: () => void) => (
    <nav aria-label="Navegacao principal" className="space-y-1">
      {visibleNavItems.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            onClick={onSelect}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-brand/15 text-brand'
                  : 'text-muted hover:bg-elevated hover:text-ink',
              )
            }
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{item.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );

  return (
    <div className="relative flex min-h-screen w-full max-w-full overflow-x-clip bg-canvas text-ink">
      {/* Sidebar Desktop */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-border-subtle bg-surface lg:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-border-subtle px-5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand/15 text-brand">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold tracking-tight text-ink">Nexus CRM</p>
            <p className="truncate text-xs text-muted">Gestao Comercial</p>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4">{renderNavLinks()}</div>

        <div className="border-t border-border-subtle p-4">
          <div className="mb-3 rounded-lg bg-elevated/70 p-3">
            <div className="flex items-center gap-2 text-xs text-muted">
              <Building2 className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
              <span className="truncate">{session.organization.name}</span>
            </div>
            <p className="mt-1 truncate text-sm font-medium text-ink">{session.user.name}</p>
            <Badge variant="primary" className="mt-1.5">
              {USER_ROLE_LABELS[session.user.role]}
            </Badge>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="w-full"
            onClick={handleLogout}
            isLoading={loggingOut}
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Sair
          </Button>
        </div>
      </aside>

      {/* Drawer Mobile */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-40 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-50 flex w-72 max-w-[85vw] flex-col bg-surface shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-border-subtle px-4">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-brand" aria-hidden="true" />
                <span className="font-bold text-ink">Nexus CRM</span>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setMobileOpen(false)}
                aria-label="Fechar menu"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </Button>
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              {renderNavLinks(() => setMobileOpen(false))}
            </div>
            <div className="space-y-2 border-t border-border-subtle p-4">
              <Button
                variant="outline"
                className="w-full"
                onClick={() => {
                  setMobileOpen(false);
                  openTour();
                }}
              >
                <GraduationCap className="h-4 w-4 text-brand" aria-hidden="true" />
                Tutorial passo a passo
              </Button>
              <Button
                variant="outline"
                className="w-full"
                onClick={handleLogout}
                isLoading={loggingOut}
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Sair
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Conteudo Principal */}
      <div className="flex min-w-0 flex-1 flex-col overflow-x-clip">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border-subtle bg-surface/90 px-4 backdrop-blur-sm lg:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="shrink-0 lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Abrir menu de navegacao"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </Button>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink">{session.organization.name}</p>
              <p className="truncate text-xs text-muted">Fuso: {session.organization.timezone}</p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="relative h-9 px-2.5 sm:px-3"
              onClick={() => openTour()}
              aria-label="Abrir tutorial passo a passo"
              title="Tutorial passo a passo do Nexus CRM"
            >
              <GraduationCap className="h-4 w-4 text-brand" aria-hidden="true" />
              <span className="hidden sm:inline">Tutorial</span>
              {onboardingStatus !== 'completed' ? (
                <span
                  aria-hidden="true"
                  className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-surface bg-brand"
                />
              ) : null}
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={handleToggleTheme}
              aria-label={resolvedTheme === 'dark' ? 'Ativar tema claro' : 'Ativar tema escuro'}
              title={resolvedTheme === 'dark' ? 'Ativar tema claro' : 'Ativar tema escuro'}
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="h-4 w-4 text-warning" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4 text-brand" aria-hidden="true" />
              )}
            </Button>
            <Badge variant="outline" className="hidden sm:inline-flex">
              {session.user.email}
            </Badge>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl min-w-0 flex-1 p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
}
