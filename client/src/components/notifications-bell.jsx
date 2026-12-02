import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  BookMarked,
  CheckCircle2,
  Clock,
  ShieldAlert,
  Undo2,
  UserRound,
  Wrench,
} from 'lucide-react';
import { api } from '../api.js';
import { cn } from '../lib/cn.js';
import { buttonVariants } from './ui/button.jsx';
import { allIds, markRead, readIds } from '../lib/notifications.js';

const ACTION_ICON = {
  overdue: AlertTriangle,
  'due-today': Clock,
  damaged: Wrench,
  'two-factor': ShieldAlert,
  profile: UserRound,
};

const TONE = {
  accent: { circle: 'bg-accent-soft text-accent-ink', Icon: BookMarked },
  success: { circle: 'bg-success/12 text-success-ink', Icon: Undo2 },
  neutral: { circle: 'bg-surface-subtle text-ink-muted', Icon: CheckCircle2 },
};

/** Compact relative time: "just now", "12m", "3h", "Yesterday", "4 Dec". */
function shortTime(iso) {
  if (!iso) return '';
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return '';
  const mins = Math.round((Date.now() - then.getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  return then.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function NotificationsBell() {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState({ needsAction: [], groups: [], total: 0 });
  const [seen, setSeen] = useState(() => readIds());
  const [loading, setLoading] = useState(true);
  const wrapRef = useRef(null);

  const load = useCallback(() => {
    api('/api/notifications', { redirectOn401: false })
      .then((payload) => setData(payload || { needsAction: [], groups: [], total: 0 }))
      .catch(() => {
        // Signed out or offline: the bell simply shows nothing rather than an error.
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Refresh when the panel opens, so a desk that has been idle all morning is current.
  useEffect(() => {
    if (open) load();
  }, [open, load]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const ids = allIds(data);
  const unread = ids.filter((id) => !seen.has(id)).length;

  const markAll = () => setSeen(markRead(ids));

  const { needsAction, groups } = data;
  const hasAny = needsAction.length > 0 || groups.length > 0;

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'relative flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-surface text-ink transition-colors hover:bg-surface-subtle',
          open && 'bg-surface-subtle'
        )}
        aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-semibold leading-none text-accent-foreground">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="custom-scrollbar absolute right-0 top-full z-50 mt-2 max-h-[min(70vh,560px)] w-[min(92vw,380px)] overflow-y-auto rounded-xl border border-line bg-surface text-ink shadow-elevated animate-fade-in"
        >
          {/* Needs your action — separated from the feed because these are decisions, not history. */}
          {needsAction.length > 0 && (
            <div className="space-y-2 p-3">
              <p className="px-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                Needs your action
              </p>
              {needsAction.map((a) => {
                const Icon = ACTION_ICON[a.id] || AlertTriangle;
                return (
                  <div
                    key={a.id}
                    className="rounded-lg border border-warning/30 bg-warning/[0.07] p-3"
                  >
                    <div className="flex items-start gap-2.5">
                      <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-warning/15 text-warning-ink">
                        <Icon className="size-3.5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold leading-snug text-ink">{a.title}</p>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-ink-muted">{a.body}</p>
                      </div>
                    </div>
                    <Link
                      to={a.to}
                      onClick={() => {
                        setSeen(markRead([a.id]));
                        setOpen(false);
                      }}
                      className={cn(buttonVariants({ size: 'sm' }), 'mt-2.5 w-full')}
                    >
                      {a.label}
                      <ArrowRight className="size-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                );
              })}
            </div>
          )}

          {/* Feed */}
          <div className="border-t border-line">
            <div className="flex items-center justify-between px-4 pb-1 pt-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                Notifications
              </p>
              {unread > 0 && (
                <button
                  type="button"
                  onClick={markAll}
                  className="text-[11px] font-semibold text-accent-ink underline-offset-4 hover:underline"
                >
                  Mark all read
                </button>
              )}
            </div>

            {loading && !hasAny ? (
              <p className="px-4 py-6 text-center text-xs text-ink-muted">Loading…</p>
            ) : !hasAny ? (
              <p className="px-4 py-8 text-center text-xs leading-relaxed text-ink-muted">
                Nothing needs your attention.
                <br />
                Circulation activity will appear here.
              </p>
            ) : (
              groups.map((g) => (
                <div key={g.label} className="px-4 pb-1">
                  <p className="pb-0.5 pt-2 text-[10px] font-medium uppercase tracking-[0.1em] text-ink-muted/80">
                    {g.label}
                  </p>
                  <ul className="divide-y divide-line/70">
                    {g.items.map((item) => {
                      const tone = TONE[item.tone] || TONE.neutral;
                      const isUnread = !seen.has(item.id);
                      return (
                        <li key={item.id} className="flex gap-2.5 py-2">
                          <span
                            className={cn(
                              'mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full',
                              tone.circle
                            )}
                          >
                            <tone.Icon className="size-3" aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-[11px] leading-snug">
                              <span className="font-semibold text-ink">{item.title}</span>
                              {item.body ? (
                                <span className="text-ink-muted"> {item.body}</span>
                              ) : null}
                            </p>
                            <p className="mt-0.5 flex items-center gap-1.5 text-[10px] text-ink-muted">
                              {isUnread && (
                                <span className="size-1.5 rounded-full bg-accent" aria-hidden="true" />
                              )}
                              {shortTime(item.at) || 'Recently'}
                            </p>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))
            )}
          </div>

          {unread > 0 && hasAny && (
            <div className="border-t border-line p-2">
              <button
                type="button"
                onClick={markAll}
                className="w-full rounded-md py-1.5 text-[11px] font-semibold text-accent-ink transition-colors hover:bg-surface-subtle"
              >
                Mark all as read
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
