import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/features/auth/auth-context';
import { buildOnboardingSteps, type OnboardingStep } from './onboarding-steps';

export type OnboardingStatus = 'pending' | 'dismissed' | 'completed';

interface StoredOnboardingState {
  status: OnboardingStatus;
  lastStepIndex: number;
  completedStepIds: string[];
  updatedAt: string;
}

interface OnboardingContextValue {
  isOpen: boolean;
  status: OnboardingStatus;
  steps: OnboardingStep[];
  currentStepIndex: number;
  currentStep: OnboardingStep;
  completedStepIds: string[];
  openTour: (startIndex?: number) => void;
  closeTour: () => void;
  completeTour: (redirectTo?: string) => void;
  resetTour: () => void;
  goToStep: (index: number) => void;
  nextStep: () => void;
  prevStep: () => void;
}

const OnboardingContext = createContext<OnboardingContextValue | null>(null);

function storageKeyForUser(userId: string): string {
  return `nexus_crm_onboarding_v1:${userId}`;
}

function loadStoredState(userId: string): StoredOnboardingState | null {
  try {
    const raw = window.localStorage.getItem(storageKeyForUser(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredOnboardingState>;
    if (
      parsed.status !== 'pending' &&
      parsed.status !== 'dismissed' &&
      parsed.status !== 'completed'
    ) {
      return null;
    }
    return {
      status: parsed.status,
      lastStepIndex: typeof parsed.lastStepIndex === 'number' ? parsed.lastStepIndex : 0,
      completedStepIds: Array.isArray(parsed.completedStepIds)
        ? parsed.completedStepIds.filter((item): item is string => typeof item === 'string')
        : [],
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

function saveStoredState(userId: string, state: StoredOnboardingState): void {
  try {
    window.localStorage.setItem(storageKeyForUser(userId), JSON.stringify(state));
  } catch {
    // Ignora falha de storage em navegacao privada restrita
  }
}

interface InnerProps {
  userId: string;
  steps: OnboardingStep[];
  initialPath: string;
  children: ReactNode;
}

function OnboardingProviderInner({ userId, steps, initialPath, children }: InnerProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { pushToast } = useToast();

  const [stored] = useState<StoredOnboardingState | null>(() => loadStoredState(userId));
  const [status, setStatus] = useState<OnboardingStatus>(() => stored?.status ?? 'pending');
  const [currentStepIndex, setCurrentStepIndex] = useState<number>(() => {
    const savedIndex = stored?.lastStepIndex ?? 0;
    return Math.min(Math.max(savedIndex, 0), Math.max(steps.length - 1, 0));
  });
  const [completedStepIds, setCompletedStepIds] = useState<string[]>(
    () => stored?.completedStepIds ?? [],
  );
  // Abre automaticamente para todo novo usuario ao entrar no Dashboard pela primeira vez
  const [isOpen, setIsOpen] = useState<boolean>(
    () => stored === null && initialPath === '/dashboard',
  );

  const persist = useCallback(
    (nextStatus: OnboardingStatus, nextIndex: number, nextCompleted: string[]) => {
      saveStoredState(userId, {
        status: nextStatus,
        lastStepIndex: nextIndex,
        completedStepIds: nextCompleted,
        updatedAt: new Date().toISOString(),
      });
    },
    [userId],
  );

  const navigateIfNeeded = useCallback(
    (targetRoute: string) => {
      if (location.pathname !== targetRoute) {
        navigate(targetRoute);
      }
    },
    [location.pathname, navigate],
  );

  const markVisited = useCallback(
    (stepId: string, list: string[]): string[] =>
      list.includes(stepId) ? list : [...list, stepId],
    [],
  );

  const goToStep = useCallback(
    (index: number) => {
      const clamped = Math.min(Math.max(index, 0), steps.length - 1);
      const target = steps[clamped];
      if (!target) return;

      const currentId = steps[currentStepIndex]?.id;
      let nextCompleted = completedStepIds;
      if (currentId) {
        nextCompleted = markVisited(currentId, nextCompleted);
      }
      nextCompleted = markVisited(target.id, nextCompleted);

      setCurrentStepIndex(clamped);
      setCompletedStepIds(nextCompleted);
      persist(status, clamped, nextCompleted);
      navigateIfNeeded(target.route);
    },
    [completedStepIds, currentStepIndex, markVisited, navigateIfNeeded, persist, status, steps],
  );

  const openTour = useCallback(
    (startIndex?: number) => {
      const targetIndex =
        typeof startIndex === 'number'
          ? Math.min(Math.max(startIndex, 0), steps.length - 1)
          : status === 'completed'
            ? 0
            : currentStepIndex;
      const target = steps[targetIndex];
      setCurrentStepIndex(targetIndex);
      setIsOpen(true);
      if (target) {
        const nextCompleted = markVisited(target.id, completedStepIds);
        setCompletedStepIds(nextCompleted);
        persist(status, targetIndex, nextCompleted);
        navigateIfNeeded(target.route);
      }
    },
    [completedStepIds, currentStepIndex, markVisited, navigateIfNeeded, persist, status, steps],
  );

  const closeTour = useCallback(() => {
    setIsOpen(false);
    const nextStatus: OnboardingStatus = status === 'completed' ? 'completed' : 'dismissed';
    setStatus(nextStatus);
    persist(nextStatus, currentStepIndex, completedStepIds);
  }, [completedStepIds, currentStepIndex, persist, status]);

  const completeTour = useCallback(
    (redirectTo?: string) => {
      const allIds = steps.map((s) => s.id);
      setIsOpen(false);
      setStatus('completed');
      setCurrentStepIndex(steps.length - 1);
      setCompletedStepIds(allIds);
      persist('completed', steps.length - 1, allIds);
      if (redirectTo) {
        navigateIfNeeded(redirectTo);
      }
      pushToast({
        variant: 'success',
        title: 'Tutorial concluido!',
        description: 'Voce pode reabrir o guia passo a passo quando quiser pelo botao Tutorial no topo.',
      });
    },
    [navigateIfNeeded, persist, pushToast, steps],
  );

  const resetTour = useCallback(() => {
    const first = steps[0];
    setStatus('pending');
    setCurrentStepIndex(0);
    setCompletedStepIds(first ? [first.id] : []);
    setIsOpen(true);
    persist('pending', 0, first ? [first.id] : []);
    if (first) {
      navigateIfNeeded(first.route);
    }
  }, [navigateIfNeeded, persist, steps]);

  const nextStep = useCallback(() => {
    if (currentStepIndex >= steps.length - 1) {
      completeTour();
      return;
    }
    goToStep(currentStepIndex + 1);
  }, [completeTour, currentStepIndex, goToStep, steps.length]);

  const prevStep = useCallback(() => {
    if (currentStepIndex <= 0) return;
    goToStep(currentStepIndex - 1);
  }, [currentStepIndex, goToStep]);

  const currentStep = steps[currentStepIndex] ?? steps[0]!;

  const value = useMemo<OnboardingContextValue>(
    () => ({
      isOpen,
      status,
      steps,
      currentStepIndex,
      currentStep,
      completedStepIds,
      openTour,
      closeTour,
      completeTour,
      resetTour,
      goToStep,
      nextStep,
      prevStep,
    }),
    [
      closeTour,
      completeTour,
      completedStepIds,
      currentStep,
      currentStepIndex,
      goToStep,
      isOpen,
      nextStep,
      openTour,
      prevStep,
      resetTour,
      status,
      steps,
    ],
  );

  return <OnboardingContext.Provider value={value}>{children}</OnboardingContext.Provider>;
}

export function OnboardingProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const location = useLocation();

  const steps = useMemo(() => {
    if (!session) return [];
    const firstName = session.user.name.trim().split(/\s+/)[0] || session.user.name;
    return buildOnboardingSteps({
      role: session.user.role,
      permissions: session.permissions,
      firstName,
      organizationName: session.organization.name,
    });
  }, [session]);

  if (!session || steps.length === 0) {
    return <>{children}</>;
  }

  return (
    <OnboardingProviderInner
      key={session.user.id}
      userId={session.user.id}
      steps={steps}
      initialPath={location.pathname}
    >
      {children}
    </OnboardingProviderInner>
  );
}

export function useOnboarding(): OnboardingContextValue {
  const ctx = useContext(OnboardingContext);
  if (!ctx) {
    throw new Error('useOnboarding deve ser usado dentro de OnboardingProvider.');
  }
  return ctx;
}
