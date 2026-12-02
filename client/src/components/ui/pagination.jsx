import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "../../lib/cn.js";
import { Button } from "./button.jsx";

function pageItems(current, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);

  const items = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);

  if (start > 2) items.push("ellipsis-start");
  for (let p = start; p <= end; p += 1) items.push(p);
  if (end < total - 1) items.push("ellipsis-end");
  items.push(total);

  return items;
}

export function Pagination({ page, totalPages, onPageChange, className, ariaLabel = "Pagination" }) {
  if (totalPages < 1) return null;

  return (
    <nav
      aria-label={ariaLabel}
      className={cn("flex flex-wrap items-center justify-between gap-3", className)}
    >
      <p className="text-xs text-ink-muted">
        Page <span className="font-medium tabular-nums text-ink">{page}</span> of{" "}
        <span className="font-medium tabular-nums text-ink">{totalPages}</span>
      </p>

      <div className="flex items-center gap-1">
        <Button
          variant="outline"
          size="sm"
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          aria-label="Previous page"
        >
          <ChevronLeft className="size-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Previous</span>
        </Button>

        {pageItems(page, totalPages).map((item) =>
          typeof item === "number" ? (
            <Button
              key={item}
              variant={item === page ? "default" : "outline"}
              size="sm"
              className="min-w-8 px-2 tabular-nums"
              onClick={() => onPageChange(item)}
              aria-label={`Page ${item}`}
              aria-current={item === page ? "page" : undefined}
            >
              {item}
            </Button>
          ) : (
            <span key={item} className="px-1 text-xs text-ink-muted" aria-hidden="true">
              …
            </span>
          )
        )}

        <Button
          variant="outline"
          size="sm"
          onClick={() => onPageChange(page + 1)}
          disabled={page >= totalPages}
          aria-label="Next page"
        >
          <span className="hidden sm:inline">Next</span>
          <ChevronRight className="size-3.5" aria-hidden="true" />
        </Button>
      </div>
    </nav>
  );
}
