import { cn } from "../../lib/cn.js";
import { AuthImage } from "./auth-image.jsx";

function initialsOf(name) {
  const parts = String(name || "?").trim().split(/\s+/).filter(Boolean);
  if (parts.length > 1) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  return (parts[0] || "?")[0].toUpperCase();
}

/** Uploaded photo when there is one, otherwise the person's initials. Size and colour come from className. */
export function Avatar({ src, name, label, className }) {
  return (
    <span aria-hidden="true" className={cn("flex shrink-0 items-center justify-center overflow-hidden", className)}>
      <AuthImage src={src} alt="" className="size-full object-cover" fallback={label ?? initialsOf(name)} />
    </span>
  );
}
