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
        "flex flex-col items-center justify-center rounded-md border border-dashed border-line bg-surface/50 px-6 py-12 text-center transition-colors",
        className
      )}
    >
      {Icon && (
        <div className="flex h-14 w-14 items-center justify-center rounded-md bg-accent-soft text-accent ring-1 ring-line mb-4 shadow-xs">
          <Icon className="h-7 w-7 stroke-[1.75]" />
        </div>
      )}
      <h3 className="text-base font-semibold text-ink tracking-tight">
        {title}
      </h3>
      {description && (
        <p className="mt-1.5 max-w-sm text-sm text-muted-foreground leading-relaxed">
          {description}
        </p>
      )}
      {actionText && onAction && (
        <div className="mt-5">
          <Button onClick={onAction} size="sm" variant="outline" className="shadow-xs">
            {actionText}
          </Button>
        </div>
      )}
    </div>
  );
}
