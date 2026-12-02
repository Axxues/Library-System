import { cva } from "class-variance-authority";
import { cn } from "../../lib/cn.js";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors select-none",
  {
    variants: {
      variant: {
        default: "border-transparent bg-accent text-accent-foreground",
        secondary: "border-transparent bg-surface-subtle text-ink",
        success: "border-success/25 bg-success/[0.12] text-success-ink dark:border-success/35 dark:bg-success/15",
        warning: "border-warning/25 bg-warning/[0.12] text-warning-ink dark:border-warning/35 dark:bg-warning/15",
        destructive: "border-destructive/25 bg-destructive/[0.12] text-destructive-ink dark:border-destructive/35 dark:bg-destructive/15",
        info: "border-info/25 bg-info/[0.12] text-info-ink dark:border-info/35 dark:bg-info/15",
        neutral: "border-line bg-surface-subtle text-ink-muted",
        outline: "border-line bg-surface text-ink",
      },
    },
    defaultVariants: { variant: "default" },
  }
);

const dotColors = {
  default: "bg-accent-foreground",
  secondary: "bg-ink",
  success: "bg-success-ink",
  warning: "bg-warning-ink",
  destructive: "bg-destructive-ink",
  info: "bg-info-ink",
  neutral: "bg-ink-muted",
  outline: "bg-ink",
};

export function Badge({ className, variant = "default", statusDot = false, children, ...props }) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props}>
      {statusDot && (
        <span
          className={cn("h-1.5 w-1.5 shrink-0 rounded-full", dotColors[variant] || "bg-current")}
          aria-hidden="true"
        />
      )}
      {children}
    </span>
  );
}
