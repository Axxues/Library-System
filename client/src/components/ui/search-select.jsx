import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { cn } from "../../lib/cn.js";

/**
 * Single-select dropdown with a search box.
 * options: [{ value, label, hint? }]. `value` of "" means "all" (the allLabel row).
 */
export function SearchSelect({
  value,
  onChange,
  options,
  allLabel = "All",
  ariaLabel,
  searchPlaceholder = "Search…",
  emptyText = "No matches",
  className,
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const rootRef = useRef(null);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  const items = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const all = [{ value: "", label: allLabel }, ...options];
    if (!needle) return all;
    return all.filter((o) => o.value !== "" && o.label.toLowerCase().includes(needle));
  }, [options, query, allLabel]);

  const selected = options.find((o) => o.value === value);

  const close = () => {
    setOpen(false);
    setQuery("");
  };

  const choose = (v) => {
    onChange(v);
    close();
  };

  useEffect(() => {
    if (!open) return undefined;
    inputRef.current?.focus();
    const onDown = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) {
        setOpen(false);
        setQuery("");
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  useEffect(() => {
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  const onKeyDown = (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(items.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (items[active]) choose(items[active].value);
    }
  };

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          setActive(0);
          setOpen((o) => !o);
        }}
        className={cn(
          "flex h-9 min-w-[8.5rem] items-center justify-between gap-2 whitespace-nowrap rounded-lg border border-line bg-surface pl-3 pr-3 text-xs font-medium text-ink shadow-xs outline-none transition-colors hover:bg-surface-subtle focus-visible:border-accent focus-visible:ring-[3px] focus-visible:ring-accent/25",
          open && "border-accent"
        )}
      >
        <span className="truncate">{selected ? selected.label : allLabel}</span>
        <ChevronDown className="size-4 shrink-0 text-ink-muted" aria-hidden="true" />
      </button>

      {open && (
        <div className="absolute left-0 top-full z-50 mt-1.5 w-64 overflow-hidden rounded-lg border border-line bg-surface text-ink shadow-elevated animate-fade-in">
          <div className="relative border-b border-line p-2">
            <Search
              className="pointer-events-none absolute left-4 top-1/2 size-3.5 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={onKeyDown}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              autoComplete="off"
              className="h-8 w-full rounded-md border border-line bg-surface-subtle/60 pl-8 pr-2 text-xs text-ink outline-none placeholder:text-ink-muted/75 focus-visible:border-accent focus-visible:ring-[3px] focus-visible:ring-accent/20"
            />
          </div>
          <ul ref={listRef} role="listbox" aria-label={ariaLabel} className="custom-scrollbar max-h-60 overflow-y-auto p-1">
            {items.length === 0 ? (
              <li className="px-3 py-3 text-center text-xs text-ink-muted">{emptyText}</li>
            ) : (
              items.map((o, i) => {
                const isSelected = o.value === value;
                return (
                  <li key={o.value || "__all"} role="option" aria-selected={isSelected}>
                    <button
                      type="button"
                      data-active={i === active}
                      onMouseEnter={() => setActive(i)}
                      onClick={() => choose(o.value)}
                      className={cn(
                        "flex w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left text-xs font-medium outline-none transition-colors",
                        i === active ? "bg-accent-soft text-accent-ink" : "text-ink",
                        isSelected && "font-semibold"
                      )}
                    >
                      <span className="truncate">{o.label}</span>
                      <span className="flex shrink-0 items-center gap-2">
                        {o.hint !== undefined && (
                          <span className="text-[11px] font-normal tabular-nums text-ink-muted">{o.hint}</span>
                        )}
                        {isSelected && <Check className="size-3.5 text-accent-ink" aria-hidden="true" />}
                      </span>
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
