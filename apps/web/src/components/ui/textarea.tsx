import { forwardRef, type TextareaHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  hasError?: boolean;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { className, hasError, ...props },
  ref,
) {
  return (
    <textarea
      ref={ref}
      aria-invalid={hasError ? 'true' : undefined}
      className={cn(
        'flex min-h-[88px] w-full rounded-lg border bg-canvas px-3 py-2 text-sm text-ink placeholder:text-muted/70 transition-colors disabled:cursor-not-allowed disabled:opacity-50',
        hasError
          ? 'border-danger focus-visible:outline-danger'
          : 'border-border-subtle hover:border-muted/50',
        className,
      )}
      {...props}
    />
  );
});
