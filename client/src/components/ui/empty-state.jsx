import { Button } from "./button.jsx";
import { cn } from "../../lib/cn.js";

export function EmptyState({
  icon: Icon,
  title = "No items found",
  description = "There are no records to display at this time.",
  actionText,
  onAction,
  className,
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-xl border border-dashed border-line bg-surface/60 px-6 py-12 text-center transition-colors",
        className
      )}
    >
      {Icon && (
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-accent-soft text-accent-ink">
          <Icon className="h-6 w-6 stroke-[1.75]" aria-hidden="true" />
        </div>
      )}
      <h3 className="font-display text-base font-semibold tracking-tight text-ink">
        {title}
      </h3>
      {description && (
        <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-ink-muted">
          {description}
        </p>
      )}
      {actionText && onAction && (
        <div className="mt-5">
          <Button onClick={onAction} size="sm" variant="outline">
            {actionText}
          </Button>
        </div>
      )}
    </div>
  );
}
