import { useEffect, useRef } from 'react';
import { NexusLogoMark } from './nexus-logo';

interface Waypoint {
  t: number;
  xVw: number; // deslocamento horizontal relativo a largura (0..100vw)
  yVh: number; // altura relativa na viewport (0..100vh)
  rotate: number;
  scale: number;
  opacity: number;
}

// Trajetoria fluida da logo Nexus acompanhando as secoes durante o scroll
const WAYPOINTS: Waypoint[] = [
  { t: 0.0, xVw: 90, yVh: 22, rotate: 0, scale: 1.08, opacity: 0.92 },
  { t: 0.28, xVw: 8, yVh: 42, rotate: -11, scale: 0.94, opacity: 0.72 },
  { t: 0.56, xVw: 91, yVh: 54, rotate: 11, scale: 0.96, opacity: 0.72 },
  { t: 0.82, xVw: 10, yVh: 64, rotate: -8, scale: 0.9, opacity: 0.68 },
  { t: 1.0, xVw: 86, yVh: 78, rotate: 4, scale: 0.86, opacity: 0.58 },
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function sampleWaypoints(progress: number): Waypoint {
  const clamped = Math.min(Math.max(progress, 0), 1);
  for (let i = 0; i < WAYPOINTS.length - 1; i++) {
    const start = WAYPOINTS[i]!;
    const end = WAYPOINTS[i + 1]!;
    if (clamped >= start.t && clamped <= end.t) {
      const localT = (clamped - start.t) / Math.max(end.t - start.t, 0.0001);
      // Smoothstep para aceleracao/desaceleracao organica
      const smooth = localT * localT * (3 - 2 * localT);
      return {
        t: clamped,
        xVw: lerp(start.xVw, end.xVw, smooth),
        yVh: lerp(start.yVh, end.yVh, smooth),
        rotate: lerp(start.rotate, end.rotate, smooth),
        scale: lerp(start.scale, end.scale, smooth),
        opacity: lerp(start.opacity, end.opacity, smooth),
      };
    }
  }
  return WAYPOINTS[WAYPOINTS.length - 1]!;
}

/**
 * Logo viva e continua do Nexus CRM que desliza fluidamente pela pagina
 * acompanhando o ritmo de leitura e o progresso do scroll.
 */
export function NexusFlowCompanion() {
  const carrierRef = useRef<HTMLDivElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (navigator.userAgent.toLowerCase().includes('jsdom')) return;

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let targetProgress = 0;
    let currentProgress = 0;
    let startTime = performance.now();

    const updateTarget = () => {
      const scrollable = Math.max(
        document.documentElement.scrollHeight - window.innerHeight,
        1,
      );
      targetProgress = Math.min(Math.max(window.scrollY / scrollable, 0), 1);
    };

    const renderFrame = (now: number) => {
      const elapsedSec = (now - startTime) / 1000;
      currentProgress = reducedMotion
        ? targetProgress
        : lerp(currentProgress, targetProgress, 0.09);

      const sample = sampleWaypoints(currentProgress);
      const isCompact = window.innerWidth < 1024;

      // Oscilacao organica continua para que a logo nunca fique estatica
      const driftX = reducedMotion ? 0 : Math.sin(elapsedSec * 0.9) * (isCompact ? 6 : 12);
      const driftY = reducedMotion ? 0 : Math.cos(elapsedSec * 1.15) * (isCompact ? 8 : 14);
      const driftRot = reducedMotion ? 0 : Math.sin(elapsedSec * 0.65) * 3.5;

      const xPx = isCompact
        ? window.innerWidth * 0.84 + driftX
        : (sample.xVw / 100) * window.innerWidth + driftX;
      const yPx = (sample.yVh / 100) * window.innerHeight + driftY;
      const finalOpacity = isCompact ? Math.min(sample.opacity, 0.22) : sample.opacity;
      const finalScale = isCompact ? sample.scale * 0.72 : sample.scale;

      if (carrierRef.current) {
        carrierRef.current.style.transform = `translate3d(${xPx.toFixed(1)}px, ${yPx.toFixed(1)}px, 0) translate(-50%, -50%) rotate(${(sample.rotate + driftRot).toFixed(2)}deg) scale(${finalScale.toFixed(3)})`;
        carrierRef.current.style.opacity = finalOpacity.toFixed(3);
      }

      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleY(${Math.max(currentProgress, 0.04).toFixed(4)})`;
      }

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    updateTarget();
    startTime = performance.now();
    renderFrame(startTime);

    const onScrollOrResize = () => {
      updateTarget();
      if (reducedMotion) {
        renderFrame(performance.now());
      }
    };

    window.addEventListener('scroll', onScrollOrResize, { passive: true });
    window.addEventListener('resize', onScrollOrResize, { passive: true });

    return () => {
      window.removeEventListener('scroll', onScrollOrResize);
      window.removeEventListener('resize', onScrollOrResize);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-10 overflow-hidden"
    >
      {/* Linha lateral de progresso sincronizada com a descida da logo */}
      <div className="fixed right-3 top-24 hidden h-[calc(100vh-12rem)] w-[2px] rounded-full bg-border-subtle/50 lg:block">
        <div
          ref={progressBarRef}
          className="h-full w-full origin-top rounded-full bg-gradient-to-b from-brand via-accent to-success"
          style={{ transform: 'scaleY(0.04)' }}
        />
      </div>

      {/* Emblema Nexus em movimento continuo pela pagina */}
      <div
        ref={carrierRef}
        className="fixed left-0 top-0 will-change-transform"
        style={{
          transform: 'translate3d(78vw, 22vh, 0) translate(-50%, -50%)',
          opacity: 0.9,
        }}
      >
        <div className="relative">
          <div className="nexus-flow-trail pointer-events-none absolute -inset-8 rounded-full bg-gradient-to-tr from-brand/25 via-accent/15 to-transparent blur-2xl" />
          <NexusLogoMark size="xl" animated />
        </div>
      </div>
    </div>
  );
}
