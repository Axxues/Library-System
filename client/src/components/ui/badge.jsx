import { cva } from "class-variance-authority";
import { cn } from "../../lib/cn.js";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors select-none",
  {
    variants: {
      variant: {
        default: "border-transparent bg-accent text-accent-foreground shadow-xs",
        secondary: "border-transparent bg-secondary text-secondary-foreground",
        success: "border-success/25 bg-success/10 text-success dark:border-success/40 dark:bg-success/20 dark:text-success",
        warning: "border-warning/25 bg-warning/10 text-warning dark:border-warning/40 dark:bg-warning/20 dark:text-warning",
        destructive: "border-destructive/25 bg-destructive/10 text-destructive dark:border-destructive/40 dark:bg-destructive/20 dark:text-destructive",
        info: "border-info/25 bg-info/10 text-info dark:border-info/40 dark:bg-info/20 dark:text-info",
        neutral: "border-line bg-muted/60 text-muted-foreground",
        outline: "border-line text-ink",
      },
    },
    defaultVariants: { variant: "default" },
  }
);

const dotColors = {
  default: "bg-accent-foreground",
  secondary: "bg-secondary-foreground",
  success: "bg-success",
  warning: "bg-warning",
  destructive: "bg-destructive",
  info: "bg-info",
  neutral: "bg-muted-foreground",
  outline: "bg-ink",
};

export function Badge({ className, variant = "default", statusDot = false, children, ...props }) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props}>
      {statusDot && (
        <span
          className={cn("h-1.5 w-1.5 rounded-full shrink-0", dotColors[variant] || "bg-current")}
          aria-hidden="true"
        />
      )}
      {children}
    </span>
  );
}
