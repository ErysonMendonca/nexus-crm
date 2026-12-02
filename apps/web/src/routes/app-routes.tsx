import { lazy, Suspense } from 'react';
import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/features/auth/auth-context';
import { LoginPage } from '@/features/auth/login-page';
import { OnboardingProvider } from '@/features/onboarding/onboarding-context';
import { AppShellLayout } from '@/layouts/app-shell-layout';

const OnboardingTour = lazy(() =>
  import('@/features/onboarding/onboarding-tour').then((m) => ({ default: m.OnboardingTour })),
);
const WelcomePage = lazy(() =>
  import('@/features/welcome/welcome-page').then((m) => ({ default: m.WelcomePage })),
);

const DashboardPage = lazy(() =>
  import('@/features/dashboard/dashboard-page').then((m) => ({ default: m.DashboardPage })),
);
const CrmPage = lazy(() =>
  import('@/features/deals/crm-page').then((m) => ({ default: m.CrmPage })),
);
const DealDetailPage = lazy(() =>
  import('@/features/deals/deal-detail-page').then((m) => ({ default: m.DealDetailPage })),
);
const CustomersPage = lazy(() =>
  import('@/features/customers/customers-page').then((m) => ({ default: m.CustomersPage })),
);
const CustomerDetailPage = lazy(() =>
  import('@/features/customers/customer-detail-page').then((m) => ({
    default: m.CustomerDetailPage,
  })),
);
const TeamsPage = lazy(() =>
  import('@/features/teams/teams-page').then((m) => ({ default: m.TeamsPage })),
);
const GoalsPage = lazy(() =>
  import('@/features/goals/goals-page').then((m) => ({ default: m.GoalsPage })),
);
const AgendaPage = lazy(() =>
  import('@/features/tasks/agenda-page').then((m) => ({ default: m.AgendaPage })),
);
const ReportsPage = lazy(() =>
  import('@/features/reports/reports-page').then((m) => ({ default: m.ReportsPage })),
);
const AuditPage = lazy(() =>
  import('@/features/audit/audit-page').then((m) => ({ default: m.AuditPage })),
);
const SettingsPage = lazy(() =>
  import('@/features/settings/settings-page').then((m) => ({ default: m.SettingsPage })),
);

function RouteLoadingFallback() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-9 w-52" />
      <Skeleton className="h-36 w-full" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

function ProtectedRoute() {
  const { session, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas p-6">
        <div className="w-full max-w-md space-y-3">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-24 w-full" />
        </div>
      </div>
    );
  }

  if (!session) {
    return <Navigate to="/login" replace />;
  }

  return (
    <OnboardingProvider>
      <AppShellLayout>
        <Suspense fallback={<RouteLoadingFallback />}>
          <Outlet />
        </Suspense>
      </AppShellLayout>
      <Suspense fallback={null}>
        <OnboardingTour />
      </Suspense>
    </OnboardingProvider>
  );
}

function PublicOnlyRoute() {
  const { session, isLoading } = useAuth();

  if (isLoading) {
    return null;
  }

  if (session) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
}

function HomeRoute() {
  const { session, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas p-6">
        <div className="w-full max-w-md space-y-3">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-24 w-full" />
        </div>
      </div>
    );
  }

  if (session) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <Suspense fallback={<RouteLoadingFallback />}>
      <WelcomePage />
    </Suspense>
  );
}

function TeamsGuard() {
  const { session } = useAuth();
  if (!session?.permissions.canViewTeams) {
    return <Navigate to="/dashboard" replace />;
  }
  return <Outlet />;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<HomeRoute />} />
      <Route
        path="/welcome"
        element={
          <Suspense fallback={<RouteLoadingFallback />}>
            <WelcomePage />
          </Suspense>
        }
      />
      <Route
        path="/boas-vindas"
        element={
          <Suspense fallback={<RouteLoadingFallback />}>
            <WelcomePage />
          </Suspense>
        }
      />

      <Route element={<PublicOnlyRoute />}>
        <Route path="/login" element={<LoginPage />} />
      </Route>

      <Route element={<ProtectedRoute />}>
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/crm" element={<CrmPage />} />
        <Route path="/crm/negocios/:id" element={<DealDetailPage />} />
        <Route path="/clientes" element={<CustomersPage />} />
        <Route path="/clientes/:id" element={<CustomerDetailPage />} />
        <Route element={<TeamsGuard />}>
          <Route path="/equipes" element={<TeamsPage />} />
        </Route>
        <Route path="/metas" element={<GoalsPage />} />
        <Route path="/agenda" element={<AgendaPage />} />
        <Route path="/relatorios" element={<ReportsPage />} />
        <Route path="/auditoria" element={<AuditPage />} />
        <Route path="/configuracoes" element={<SettingsPage />} />
        <Route path="/perfil" element={<Navigate to="/configuracoes" replace />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
