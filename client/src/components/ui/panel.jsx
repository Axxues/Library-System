import { isValidElement } from 'react';
import { cn } from '../../lib/cn.js';

const PADDING = {
  none: 'p-0',
  sm: 'p-4',
  md: 'p-5 sm:p-6',
  lg: 'p-6 sm:p-7',
};

/**
 * Flat 1px-bordered civic surface container.
 */
export function Panel({ className, padding = 'md', children, ...props }) {
  return (
    <section
      className={cn(
        'min-w-0 rounded-xl border border-line bg-surface text-ink',
        PADDING[padding] ?? PADDING.md,
        className
      )}
      {...props}
    >
      {children}
    </section>
  );
}

/**
 * Standard section heading row inside a Panel.
 */
export function PanelHeader({ icon: Icon, title, subtitle, action, className }) {
  const renderedIcon = isValidElement(Icon)
    ? Icon
    : Icon && <Icon className="mt-0.5 h-4 w-4 shrink-0 text-accent-ink" aria-hidden="true" />;

  return (
    <div
      className={cn(
        'flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between',
        className
      )}
    >
      <div className="flex min-w-0 items-start gap-2.5">
        {renderedIcon}
        <div className="min-w-0">
          <h2 className="font-display text-base font-semibold leading-snug tracking-tight text-ink sm:text-lg">
            {title}
          </h2>
          {subtitle && (
            <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      {action && (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {action}
        </div>
      )}
    </div>
  );
}
