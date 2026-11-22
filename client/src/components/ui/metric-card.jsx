import { cn } from "../../lib/cn.js";

const iconBgVariants = {
  blue: "bg-info/10 text-info ring-1 ring-info/20",
  emerald: "bg-success/10 text-success ring-1 ring-success/20",
  amber: "bg-warning/10 text-warning ring-1 ring-warning/20",
  rose: "bg-destructive/10 text-destructive ring-1 ring-destructive/20",
  purple: "bg-accent-soft text-accent ring-1 ring-accent/20",
  primary: "bg-accent-soft text-accent ring-1 ring-accent/20",
};

export function MetricCard({
  title,
  value,
  icon: Icon,
  iconColor = "primary",
  subtitle,
  progress = null,
  trend = null,
  className,
  onClick,
}) {
  return (
    <div
      onClick={onClick}
      className={cn(
        "group relative overflow-hidden rounded-md border border-line bg-surface p-5 shadow-card transition-colors duration-200 ease-out hover:border-accent/50",
        onClick && "cursor-pointer active:scale-[0.99]",
        className
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {title}
          </p>
          <div className="flex items-baseline gap-2 pt-1">
            <span className="text-2xl font-bold tracking-tight text-ink tabular-nums sm:text-3xl">
              {value}
            </span>
            {trend && (
              <span
                className={cn(
                  "inline-flex items-center text-xs font-medium",
                  trend.positive ? "text-success" : "text-destructive"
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
              "flex h-11 w-11 shrink-0 items-center justify-center rounded-md shadow-xs",
              iconBgVariants[iconColor] || iconBgVariants.primary
            )}
          >
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>

      {(subtitle || progress !== null) && (
        <div className="mt-4 pt-3 border-t border-line/70 text-xs text-muted-foreground space-y-2">
          {subtitle && <p className="leading-relaxed truncate">{subtitle}</p>}
          {progress !== null && (
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] font-medium text-muted-foreground">
                <span>{progress.label || "Capacity"}</span>
                <span className="font-mono">{Math.round(progress.percent || 0)}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className={cn(
                    "h-full rounded-full transition-all duration-500",
                    progress.colorClass || "bg-accent"
                  )}
                  style={{ width: `${Math.min(100, Math.max(0, progress.percent || 0))}%` }}
                />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
