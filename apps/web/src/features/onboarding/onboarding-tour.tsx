import { useEffect } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Compass,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { USER_ROLE_LABELS } from '@nexus/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/features/auth/auth-context';
import { cn } from '@/lib/cn';
import { useOnboarding } from './onboarding-context';

export function OnboardingTour() {
  const { session } = useAuth();
  const {
    isOpen,
    steps,
    currentStepIndex,
    currentStep,
    completedStepIds,
    closeTour,
    completeTour,
    goToStep,
    nextStep,
    prevStep,
  } = useOnboarding();

  useEffect(() => {
    if (!isOpen) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeTour();
        return;
      }

      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }

      if (event.key === 'ArrowRight') {
        event.preventDefault();
        nextStep();
      } else if (event.key === 'ArrowLeft' && currentStepIndex > 0) {
        event.preventDefault();
        prevStep();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [closeTour, currentStepIndex, isOpen, nextStep, prevStep]);

  if (!isOpen || !session || !currentStep) return null;

  const Icon = currentStep.icon;
  const isFirst = currentStepIndex === 0;
  const isLast = currentStepIndex === steps.length - 1;
  const progressPercent = Math.round(((currentStepIndex + 1) / steps.length) * 100);

  const cardBody = (
    <div className="flex max-h-[84vh] flex-col overflow-hidden rounded-2xl border border-brand/40 bg-surface shadow-2xl">
      {/* Topo com progresso */}
      <div className="border-b border-border-subtle bg-elevated/50 px-5 py-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand/15 text-brand">
              <Icon className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant="primary">{currentStep.badge}</Badge>
                <Badge variant="outline">{USER_ROLE_LABELS[session.user.role]}</Badge>
              </div>
              <p className="mt-1 text-xs font-medium text-muted tabular-nums">
                Passo {currentStepIndex + 1} de {steps.length} • Tela: {currentStep.routeLabel}
              </p>
            </div>
          </div>

          <Button
            variant="ghost"
            size="icon"
            onClick={closeTour}
            aria-label="Fechar tutorial"
            title="Pausar e fechar tutorial (Esc)"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        {/* Barra de progresso continua + seletores de passo */}
        <div className="mt-3 space-y-2">
          <div
            className="h-1.5 w-full overflow-hidden rounded-full bg-canvas"
            role="progressbar"
            aria-label="Progresso do tutorial"
            aria-valuenow={progressPercent}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="h-full rounded-full bg-brand transition-all duration-200"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          <div
            className="flex flex-wrap items-center gap-1.5"
            role="tablist"
            aria-label="Etapas do tutorial"
          >
            {steps.map((step, index) => {
              const active = index === currentStepIndex;
              const visited = completedStepIds.includes(step.id) && !active;
              return (
                <button
                  key={step.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={`Ir para passo ${index + 1}: ${step.routeLabel}`}
                  title={`${index + 1}. ${step.routeLabel}`}
                  onClick={() => goToStep(index)}
                  className={cn(
                    'flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold transition-colors cursor-pointer tabular-nums',
                    active
                      ? 'bg-brand text-white'
                      : visited
                        ? 'bg-success/15 text-success hover:bg-success/25'
                        : 'bg-canvas text-muted hover:bg-elevated hover:text-ink',
                  )}
                >
                  {visited ? <Check className="h-3 w-3" aria-hidden="true" /> : index + 1}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Conteudo */}
      <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
        <div>
          <h2 id="nexus-onboarding-title" className="text-lg font-bold tracking-tight text-ink">
            {currentStep.title}
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-muted">{currentStep.description}</p>
        </div>

        <div className="rounded-xl border border-border-subtle bg-canvas/60 p-3.5">
          <p className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink">
            <Compass className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
            Passo a passo nesta tela
          </p>
          <ul className="space-y-2">
            {currentStep.checklist.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2.5 text-xs leading-relaxed text-ink">
                <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-brand/15 text-[10px] font-bold text-brand tabular-nums">
                  {idx + 1}
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex items-start gap-2.5 rounded-xl border border-brand/25 bg-brand/5 px-3.5 py-2.5 text-xs leading-relaxed text-muted">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
          <p>{currentStep.roleHint}</p>
        </div>
      </div>

      {/* Rodape de acoes */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle bg-elevated/30 px-5 py-3.5">
        <div>
          {!isLast ? (
            <Button variant="ghost" size="sm" onClick={closeTour}>
              Pular por agora
            </Button>
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={() => completeTour('/clientes')}
            >
              <Sparkles className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
              Ir para Clientes
            </Button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {!isFirst ? (
            <Button variant="outline" size="sm" onClick={prevStep}>
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Anterior
            </Button>
          ) : null}

          {isLast ? (
            <Button size="sm" onClick={() => completeTour()}>
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Concluir tutorial
            </Button>
          ) : (
            <Button size="sm" onClick={nextStep}>
              {isFirst ? 'Iniciar tour guiado' : 'Proximo passo'}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );

  if (currentStep.layout === 'modal') {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="nexus-onboarding-title"
      >
        <div
          className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs"
          onClick={closeTour}
          aria-hidden="true"
        />
        <div className="relative z-10 w-full max-w-lg">{cardBody}</div>
      </div>
    );
  }

  return (
    <aside
      className="fixed bottom-4 right-4 z-40 w-[calc(100vw-2rem)] max-w-md"
      role="region"
      aria-label="Tutorial interativo passo a passo"
      aria-labelledby="nexus-onboarding-title"
    >
      {cardBody}
    </aside>
  );
}
