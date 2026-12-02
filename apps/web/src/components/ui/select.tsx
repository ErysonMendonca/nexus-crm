import { forwardRef, type SelectHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  hasError?: boolean;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { className, hasError, children, ...props },
  ref,
) {
  return (
    <select
      ref={ref}
      aria-invalid={hasError ? 'true' : undefined}
      className={cn(
        'h-10 w-full min-w-0 rounded-lg border bg-canvas px-3 text-sm text-ink disabled:cursor-not-allowed disabled:opacity-50',
        hasError
          ? 'border-danger focus-visible:outline-danger'
          : 'border-border-subtle hover:border-muted/50',
        className,
      )}
      {...props}
    >
      {children}
    </select>
  );
});
