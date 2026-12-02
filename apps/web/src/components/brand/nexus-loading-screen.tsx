import { useEffect, useState } from 'react';
import { cn } from '@/lib/cn';
import { NexusLogoMark } from './nexus-logo';

interface NexusLoadingScreenProps {
  /** Modo persistente usado durante carregamento real de sessao/rota */
  persistent?: boolean;
  /** Duracao em ms da abertura coreografada de pagina (padrao 950ms) */
  durationMs?: number;
  /** Texto discreto abaixo da marca */
  caption?: string;
}

function shouldSkipIntro(): boolean {
  if (typeof window === 'undefined') return true;
  if (navigator.userAgent.toLowerCase().includes('jsdom')) return true;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return true;
  return false;
}

export function NexusLoadingScreen({
  persistent = false,
  durationMs = 950,
  caption = 'Preparando ambiente comercial',
}: NexusLoadingScreenProps) {
  const [phase, setPhase] = useState<'visible' | 'exiting' | 'done'>(() => {
    if (persistent) return 'visible';
    return shouldSkipIntro() ? 'done' : 'visible';
  });

  useEffect(() => {
    if (persistent || phase !== 'visible') return;

    const exitTimer = window.setTimeout(() => {
      setPhase('exiting');
    }, durationMs);

    const doneTimer = window.setTimeout(() => {
      setPhase('done');
    }, durationMs + 480);

    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
    };
  }, [durationMs, persistent, phase]);

  if (phase === 'done') return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Carregando Nexus CRM"
      className={cn(
        'fixed inset-0 z-50 flex flex-col items-center justify-center bg-canvas transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]',
        phase === 'exiting' ? 'pointer-events-none opacity-0 scale-[1.03]' : 'opacity-100 scale-100',
      )}
    >
      {/* Grade arquitetonica bem sutil no fundo */}
      <div
        aria-hidden="true"
        className="nexus-grid-bg pointer-events-none absolute inset-0 opacity-40"
      />

      <div className="relative z-10 flex flex-col items-center">
        <div className="nexus-loader-emblem">
          <NexusLogoMark size="xl" animated />
        </div>

        <div className="mt-7 flex flex-col items-center gap-2.5">
          <p className="text-xs font-semibold uppercase tracking-[0.34em] text-ink">
            Nexus CRM
          </p>
          <div className="h-[2px] w-40 overflow-hidden rounded-full bg-border-subtle">
            <div
              className={cn(
                'h-full rounded-full bg-gradient-to-r from-brand via-indigo-400 to-accent',
                persistent ? 'nexus-loader-bar-loop' : 'nexus-loader-bar-once',
              )}
            />
          </div>
          <p className="text-[11px] tracking-wide text-muted">{caption}</p>
        </div>
      </div>
    </div>
  );
}
