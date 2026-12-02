import { cn } from "../../lib/cn.js";

const iconBgVariants = {
  blue: "bg-info/[0.12] text-info-ink",
  emerald: "bg-success/[0.12] text-success-ink",
  amber: "bg-warning/[0.12] text-warning-ink",
  rose: "bg-destructive/[0.12] text-destructive-ink",
  purple: "bg-accent-soft text-accent-ink",
  primary: "bg-accent-soft text-accent-ink",
};

export function MetricCard({
  title,
  value,
  icon: Icon,
  iconColor = "primary",
  subtitle,
  progress = null,
  trend = null,
  variant = "card",
  className,
  onClick,
}) {
  const isStrip = variant === "strip";

  const handleKeyDown = onClick
    ? (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onClick(e);
        }
      }
    : undefined;

  return (
    <div
      onClick={onClick}
      onKeyDown={handleKeyDown}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      className={cn(
        "group relative overflow-hidden p-5 transition-colors duration-150 ease-out",
        isStrip
          ? "hover:bg-surface-subtle/60"
          : "rounded-xl border border-line bg-surface hover:border-accent/45",
        onClick && "cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/35",
        onClick && !isStrip && "active:scale-[0.99]",
        className
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <p className="text-xs font-medium text-ink-muted">
            {title}
          </p>
          <div className="flex flex-wrap items-baseline gap-2 pt-0.5">
            <span className="font-display text-2xl font-semibold tracking-tight text-ink tabular-nums sm:text-3xl">
              {value}
            </span>
            {trend && (
              <span
                className={cn(
                  "inline-flex items-center text-xs font-medium",
                  trend.positive ? "text-success-ink" : "text-destructive-ink"
                )}
              >
                {trend.text}
              </span>
            )}
          </div>
        </div>
        {Icon && (
          <div
            className={cn(
              "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg",
              iconBgVariants[iconColor] || iconBgVariants.primary
            )}
          >
            <Icon className="h-5 w-5" aria-hidden="true" />
          </div>
        )}
      </div>

      {(subtitle || progress !== null) && (
        <div className="mt-4 space-y-2 border-t border-line/70 pt-3 text-xs text-ink-muted">
          {subtitle && <p className="truncate leading-relaxed">{subtitle}</p>}
          {progress !== null && (
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] font-medium text-ink-muted">
                <span>{progress.label || "Capacity"}</span>
                <span className="font-mono tabular-nums">
                  {Math.round(progress.percent || 0)}%
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle">
                <div
                  className={cn(
                    "h-full rounded-full transition-all duration-500",
                    progress.colorClass || "bg-accent"
                  )}
                  style={{
                    width: `${Math.min(100, Math.max(0, progress.percent || 0))}%`,
                  }}
                />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
