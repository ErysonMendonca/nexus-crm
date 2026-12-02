import { forwardRef, type InputHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, hasError, ...props },
  ref,
) {
  return (
    <input
      ref={ref}
      aria-invalid={hasError ? 'true' : undefined}
      className={cn(
        'flex h-10 w-full rounded-lg border bg-canvas px-3 py-2 text-sm text-ink placeholder:text-muted/70 transition-colors disabled:cursor-not-allowed disabled:opacity-50',
        hasError
          ? 'border-danger focus-visible:outline-danger'
          : 'border-border-subtle hover:border-muted/50',
        className,
      )}
      {...props}
    />
  );
});
