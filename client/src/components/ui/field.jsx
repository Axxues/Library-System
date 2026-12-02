import { cn } from '../../lib/cn.js';

/**
 * Accessible form field wrapper linking a sentence-case label, control, hint, and error.
 */
export function Field({
  label,
  htmlFor,
  required = false,
  hint,
  error,
  children,
  className,
}) {
  return (
    <div className={cn('space-y-1.5', className)}>
      {label && (
        <label
          htmlFor={htmlFor}
          className="block text-xs font-medium text-ink"
        >
          {label}
          {required && (
            <span className="ml-0.5 text-destructive-ink" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}
      {children}
      {hint && !error && (
        <p className="text-xs leading-relaxed text-ink-muted">{hint}</p>
      )}
      {error && (
        <p role="alert" className="text-xs font-medium text-destructive-ink">
          {error}
        </p>
      )}
    </div>
  );
}
