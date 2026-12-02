import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { cn } from '../../lib/cn.js';

/**
 * Shared civic page header with optional back navigation, context eyebrow,
 * Instrument Sans display heading, status badge, description, and right-aligned actions.
 */
export function PageHeader({
  title,
  description,
  context,
  backTo,
  backState,
  backLabel = 'Back',
  badge,
  actions,
  className,
}) {
  return (
    <header className={cn('space-y-2', className)}>
      {backTo && (
        <div>
          <Link
            to={backTo}
            state={backState}
            className="inline-flex items-center gap-1.5 rounded-md text-xs font-medium text-ink-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{backLabel}</span>
          </Link>
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 space-y-1">
          {context && (
            <p className="text-xs font-medium text-ink-muted">{context}</p>
          )}
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-semibold leading-tight tracking-tight text-ink sm:text-[1.75rem]">
              {title}
            </h1>
            {badge}
          </div>
          {description && (
            <p className="max-w-2xl text-sm leading-relaxed text-ink-muted">
              {description}
            </p>
          )}
        </div>

        {actions && (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {actions}
          </div>
        )}
      </div>
    </header>
  );
}
