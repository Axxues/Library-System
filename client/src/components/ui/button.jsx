import { cva } from "class-variance-authority";
import { cn } from "../../lib/cn.js";

export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-semibold transition-colors duration-150 ease-out active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 shrink-0 outline-none focus-visible:ring-[3px] focus-visible:ring-accent/30",
  {
    variants: {
      variant: {
        default: "bg-accent text-accent-foreground shadow-soft hover:bg-accent/90 hover:shadow-subtle",
        destructive: "bg-destructive text-destructive-foreground shadow-soft hover:bg-destructive/90",
        outline: "border border-line bg-canvas text-ink shadow-xs hover:bg-accent-soft hover:text-ink",
        secondary: "bg-secondary text-secondary-foreground shadow-xs hover:bg-secondary/80",
        ghost: "text-ink hover:bg-accent-soft",
        link: "text-accent underline-offset-4 hover:underline",
        soft: "bg-accent-soft text-accent shadow-none hover:bg-accent-soft/70",
      },
      size: {
        default: "h-9 px-4 py-2",
        sm: "h-8 rounded-sm gap-1.5 px-3 text-xs",
        lg: "h-10 rounded-md px-6 text-base",
        icon: "size-9 rounded-md",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  }
);

export function Button({ className, variant, size, type = "button", ...props }) {
  return <button data-slot="button" type={type} className={cn(buttonVariants({ variant, size, className }))} {...props} />;
}
