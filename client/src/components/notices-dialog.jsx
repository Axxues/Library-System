import { Bell, ClipboardList, Megaphone, Server, Wrench, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Dialog } from './ui/dialog.jsx';
import { Badge } from './ui/badge.jsx';
import { Button } from './ui/button.jsx';
import { NOTICES } from '../data/notices.js';

const CATEGORY = {
  desk: { label: 'Desk', variant: 'info', Icon: ClipboardList },
  policy: { label: 'Policy', variant: 'warning', Icon: Megaphone },
  system: { label: 'System', variant: 'neutral', Icon: Server },
  maintenance: { label: 'Maintenance', variant: 'destructive', Icon: Wrench },
};

function dayLabel(iso) {
  const then = new Date(iso);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const thatDay = new Date(then.getFullYear(), then.getMonth(), then.getDate());
  const diff = Math.round((today - thatDay) / 86400000);
  if (diff <= 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  if (diff < 7) return `${diff} days ago`;
  return then.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/**
 * Desk notice inbox: announcements, policy reminders, and system status.
 */
export function NoticesDialog({ open, onClose, unreadIds }) {
  return (
    <Dialog open={open} onClose={onClose} className="max-w-xl p-0">
      <div className="flex items-start justify-between gap-4 border-b border-line p-5">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent-ink">
            <Bell className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-base font-semibold leading-tight text-ink">Notices</h2>
            <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
              Desk announcements, policy reminders, and system status.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink"
          aria-label="Close notices"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="custom-scrollbar max-h-[55vh] divide-y divide-line overflow-y-auto">
        {NOTICES.map((notice) => {
          const category = CATEGORY[notice.category] ?? CATEGORY.system;
          const unread = unreadIds ? !unreadIds.has(notice.id) : false;
          return (
            <article key={notice.id} className="flex gap-3 px-5 py-4">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-surface-subtle text-ink-muted">
                <category.Icon className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={category.variant}>{category.label}</Badge>
                  <span className="text-[11px] font-medium text-ink-muted">{dayLabel(notice.date)}</span>
                  {unread && (
                    <>
                      <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
                      <span className="sr-only">Unread</span>
                    </>
                  )}
                </div>
                <h3 className="font-display text-sm font-semibold leading-snug text-ink">{notice.title}</h3>
                <p className="text-xs leading-relaxed text-ink-muted">{notice.body}</p>
              </div>
            </article>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line p-4">
        <Link
          to="/manual"
          onClick={onClose}
          className="text-xs font-semibold text-accent-ink underline-offset-4 hover:underline"
        >
          Open the user manual
        </Link>
        <Button variant="outline" size="sm" onClick={onClose}>
          Close
        </Button>
      </div>
    </Dialog>
  );
}