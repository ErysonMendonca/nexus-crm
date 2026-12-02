import { useId } from 'react';
import { cn } from '@/lib/cn';

export interface NexusLogoMarkProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  animated?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<NexusLogoMarkProps['size']>, string> = {
  sm: 'h-8 w-8',
  md: 'h-10 w-10',
  lg: 'h-16 w-16',
  xl: 'h-24 w-24',
};

export function NexusLogoMark({
  size = 'md',
  animated = false,
  className,
}: NexusLogoMarkProps) {
  const uid = useId().replace(/:/g, '');
  const bgGradId = `nexus-bg-${uid}`;
  const strokeGradId = `nexus-stroke-${uid}`;
  const beamGradId = `nexus-beam-${uid}`;

  return (
    <div
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center',
        SIZE_CLASSES[size],
        animated && 'nexus-logo-float',
        className,
      )}
    >
      {animated ? (
        <>
          <span
            aria-hidden="true"
            className="nexus-logo-aura pointer-events-none absolute -inset-3 rounded-3xl bg-gradient-to-tr from-brand/35 via-accent/25 to-success/20 blur-xl"
          />
          <svg
            aria-hidden="true"
            viewBox="0 0 100 100"
            className="nexus-logo-orbit pointer-events-none absolute -inset-2.5 h-[calc(100%+1.25rem)] w-[calc(100%+1.25rem)]"
          >
            <circle
              cx="50"
              cy="50"
              r="46"
              fill="none"
              strokeWidth="1.25"
              strokeDasharray="6 8"
              strokeLinecap="round"
              className="stroke-brand/45"
            />
            <circle cx="50" cy="4" r="2.8" className="fill-accent" />
            <circle cx="96" cy="50" r="2.2" className="fill-brand" />
          </svg>
        </>
      ) : null}

      <svg
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label="Logo Nexus CRM"
        className="relative z-10 h-full w-full drop-shadow-md"
      >
        <defs>
          <linearGradient id={bgGradId} x1="6" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1E1B4B" />
            <stop offset="55%" stopColor="#111827" />
            <stop offset="100%" stopColor="#0B1120" />
          </linearGradient>
          <linearGradient id={strokeGradId} x1="14" y1="50" x2="50" y2="14" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#8B5CF6" />
            <stop offset="50%" stopColor="#6366F1" />
            <stop offset="100%" stopColor="#06B6D4" />
          </linearGradient>
          <linearGradient id={beamGradId} x1="18" y1="18" x2="46" y2="46" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#C4B5FD" />
            <stop offset="50%" stopColor="#22D3EE" />
            <stop offset="100%" stopColor="#4ADE80" />
          </linearGradient>
        </defs>

        {/* Base emblem */}
        <rect
          x="2"
          y="2"
          width="60"
          height="60"
          rx="16"
          fill={`url(#${bgGradId})`}
          stroke={`url(#${strokeGradId})`}
          strokeWidth="2.4"
        />

        {/* Subtle geometric hex frame */}
        <path
          d="M32 9L52 20.5V43.5L32 55L12 43.5V20.5L32 9Z"
          stroke={`url(#${strokeGradId})`}
          strokeOpacity="0.22"
          strokeWidth="1.2"
        />

        {/* Interlocking Nexus N pipeline path */}
        <path
          d="M18 46V21.5C18 19.6 20.3 18.6 21.7 19.9L42.3 44.1C43.7 45.4 46 44.4 46 42.5V18"
          stroke={`url(#${strokeGradId})`}
          strokeWidth="5.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={animated ? 'nexus-logo-draw' : undefined}
        />

        {/* Animated light beam pulse along the N */}
        {animated ? (
          <path
            d="M18 46V21.5C18 19.6 20.3 18.6 21.7 19.9L42.3 44.1C43.7 45.4 46 44.4 46 42.5V18"
            stroke={`url(#${beamGradId})`}
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="nexus-logo-beam"
          />
        ) : null}

        {/* 3 commercial pipeline nodes: Lead -> Proposta -> Ganho */}
        <circle
          cx="18"
          cy="46"
          r="4.2"
          fill="#8B5CF6"
          className={animated ? 'nexus-node nexus-node-1' : undefined}
        />
        <circle
          cx="32"
          cy="32"
          r="3.5"
          fill="#06B6D4"
          className={animated ? 'nexus-node nexus-node-2' : undefined}
        />
        <circle
          cx="46"
          cy="18"
          r="4.2"
          fill="#22C55E"
          className={animated ? 'nexus-node nexus-node-3' : undefined}
        />
      </svg>
    </div>
  );
}

export function NexusBrand({
  subtitle,
  size = 'sm',
  animated = false,
  className,
}: {
  subtitle?: string;
  size?: 'sm' | 'md';
  animated?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('inline-flex items-center gap-2.5', className)}>
      <NexusLogoMark size={size} animated={animated} />
      <div className="min-w-0 leading-tight">
        <p className="truncate text-sm font-bold tracking-tight text-ink">
          Nexus{' '}
          <span className="bg-gradient-to-r from-brand to-accent bg-clip-text text-transparent">
            CRM
          </span>
        </p>
        {subtitle ? <p className="truncate text-xs text-muted">{subtitle}</p> : null}
      </div>
    </div>
  );
}
