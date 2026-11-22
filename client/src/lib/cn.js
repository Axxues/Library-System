import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

/** Join conditional class names and let later Tailwind utilities win on conflicts. */
export function cn(...inputs) { return twMerge(clsx(inputs)); }
