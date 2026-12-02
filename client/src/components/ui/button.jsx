import { cva } from "class-variance-authority";
import { cn } from "../../lib/cn.js";

export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-colors duration-150 ease-out active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 shrink-0 outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25",
  {
    variants: {
      variant: {
        default: "bg-accent text-accent-foreground shadow-xs hover:bg-accent/90",
        destructive: "bg-destructive text-destructive-foreground shadow-xs hover:bg-destructive/90",
        outline: "border border-line bg-surface text-ink shadow-xs hover:bg-surface-subtle hover:text-ink",
        secondary: "bg-surface-subtle text-ink hover:bg-surface-subtle/80",
        ghost: "text-ink hover:bg-surface-subtle",
        link: "text-accent-ink underline-offset-4 hover:underline",
        soft: "bg-accent-soft text-accent-ink hover:bg-accent-soft/80",
      },
      size: {
        default: "h-9 px-4 py-2",
        sm: "h-8 rounded-md gap-1.5 px-3 text-xs",
        lg: "h-10 rounded-lg px-5 text-sm",
        icon: "size-9 rounded-lg",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  }
);

export function Button({ className, variant, size, type = "button", ...props }) {
  return (
    <button
      data-slot="button"
      type={type}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}
