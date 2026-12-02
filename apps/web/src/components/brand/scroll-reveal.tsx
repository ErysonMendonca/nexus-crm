import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface ScrollRevealProps {
  children: ReactNode;
  delayMs?: number;
  direction?: 'up' | 'left' | 'right' | 'none';
  className?: string;
}

function supportsScrollObserver(): boolean {
  if (typeof window === 'undefined') return false;
  if (navigator.userAgent.toLowerCase().includes('jsdom')) return false;
  if (typeof IntersectionObserver === 'undefined') return false;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
  return true;
}

export function ScrollReveal({
  children,
  delayMs = 0,
  direction = 'up',
  className,
}: ScrollRevealProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState<boolean>(() => !supportsScrollObserver());

  useEffect(() => {
    if (visible) return;
    const node = ref.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [visible]);

  const hiddenTransform =
    direction === 'up'
      ? 'translate-y-7'
      : direction === 'left'
        ? '-translate-x-7'
        : direction === 'right'
          ? 'translate-x-7'
          : 'translate-y-0';

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delayMs}ms` }}
      className={cn(
        'transition-[opacity,transform,filter] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform',
        visible ? 'translate-x-0 translate-y-0 opacity-100 blur-0' : `${hiddenTransform} opacity-0 blur-[2px]`,
        className,
      )}
    >
      {children}
    </div>
  );
}
