import { cn } from "../../lib/cn.js";

export function Input({ className, ...props }) {
  return (
    <input
      className={cn(
        "flex h-9 w-full rounded-sm border border-line bg-canvas px-3 py-1 text-sm text-ink shadow-xs outline-none placeholder:text-muted-foreground focus-visible:ring-[3px] focus-visible:ring-accent/25 focus-visible:border-accent",
        className
      )}
      {...props}
    />
  );
}
