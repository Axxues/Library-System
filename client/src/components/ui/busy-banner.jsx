import { AlertCircle, Loader2, RefreshCw } from 'lucide-react';
import { Button } from './button.jsx';

/**
 * Shown while a data request is being retried after a "server busy" answer, and
 * after it finally failed. Never displays zeros as if they were real data.
 * state: null | 'retrying' | 'failed'
 */
export function BusyBanner({ state, onRetry }) {
  if (!state) return null;
  const retrying = state === 'retrying';
  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-2.5 rounded-lg border border-warning/25 bg-warning/[0.12] px-3.5 py-2.5 text-xs font-medium text-warning-ink"
    >
      {retrying ? (
        <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden="true" />
      ) : (
        <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
      )}
      <span className="flex-1">
        {retrying
          ? 'The server is busy. Retrying automatically\u2026'
          : "Could not load this page's data. The server may be busy."}
      </span>
      {!retrying && onRetry && (
        <Button size="sm" variant="outline" onClick={onRetry}>
          <RefreshCw className="size-3.5" aria-hidden="true" />
          Retry
        </Button>
      )}
    </div>
  );
}
