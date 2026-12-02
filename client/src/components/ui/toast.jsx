import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { cn } from "../../lib/cn.js";

const ToastContext = createContext(null);

const TONES = {
  success: {
    icon: CheckCircle2,
    box: "border-success/30 text-success-ink",
  },
  error: {
    icon: AlertCircle,
    box: "border-destructive/30 text-destructive-ink",
  },
  info: {
    icon: Info,
    box: "border-info/30 text-info-ink",
  },
};

const DURATION = { success: 4000, info: 4000, error: 6000 };

function Toast({ toast, onClose }) {
  const tone = TONES[toast.type] || TONES.info;
  const Icon = tone.icon;

  useEffect(() => {
    const t = setTimeout(() => onClose(toast.id), DURATION[toast.type] || 4000);
    return () => clearTimeout(t);
  }, [toast.id, toast.type, onClose]);

  return (
    <div
      role={toast.type === "error" ? "alert" : "status"}
      className={cn(
        "animate-fade-in pointer-events-auto flex w-full items-start gap-2.5 rounded-lg border bg-surface p-3.5 text-sm shadow-elevated",
        tone.box
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <p className="min-w-0 flex-1 break-words font-medium leading-snug text-ink">{toast.message}</p>
      <button
        type="button"
        onClick={() => onClose(toast.id)}
        aria-label="Dismiss notification"
        className="-mr-1 -mt-0.5 rounded-md p-1 text-ink-muted transition-colors hover:text-ink outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25"
      >
        <X className="size-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id) => setToasts((prev) => prev.filter((t) => t.id !== id)), []);

  const push = useCallback((type, message) => {
    if (!message) return;
    const id = nextId.current++;
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
  }, []);

  const api = useMemo(
    () => ({
      success: (message) => push("success", message),
      error: (message) => push("error", message),
      info: (message) => push("info", message),
    }),
    [push]
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      {createPortal(
        <div
          aria-live="polite"
          className="pointer-events-none fixed right-4 top-4 z-[60] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2"
        >
          {toasts.map((t) => (
            <Toast key={t.id} toast={t} onClose={dismiss} />
          ))}
        </div>,
        document.body
      )}
    </ToastContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside <ToastProvider>");
  return ctx;
}
