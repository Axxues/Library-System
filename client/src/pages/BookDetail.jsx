import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, BookOpen, Printer, QrCode, Wrench } from 'lucide-react';
import { api, API_BASE } from '../api.js';
import { cn } from '../lib/cn.js';
import { isAdmin } from '../lib/session.js';
import { Badge } from '../components/ui/badge.jsx';
import { SpineCover } from '../components/ui/book-cover.jsx';
import { Button } from '../components/ui/button.jsx';
import { Dialog } from '../components/ui/dialog.jsx';
import { EmptyState } from '../components/ui/empty-state.jsx';
import { Field } from '../components/ui/field.jsx';
import { Panel, PanelHeader } from '../components/ui/panel.jsx';
import { Skeleton, SkeletonCover } from '../components/ui/skeleton.jsx';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table.jsx';

const CONDITIONS = ['Good', 'Worn', 'Damaged'];
const conditionDot = {
  Good: 'bg-success-ink',
  Worn: 'bg-warning-ink',
  Damaged: 'bg-destructive-ink',
};

const fmtDate = (d) =>
  d
    ? new Date(d).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : '—';

// One page per title family — same name (case-insensitive) shares the detail view.
const pickFamily = (d, id) => {
  if (!Array.isArray(d)) return [];
  const anchor = d.find((r) => String(r.id) === String(id));
  if (!anchor) return [];
  const key = (anchor.title || '').trim().toLowerCase();
  return d.filter((r) => (r.title || '').trim().toLowerCase() === key);
};

function DetailSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading book details">
      <Skeleton className="h-4 w-44 rounded-sm" />
      <Panel className="flex flex-col gap-5 sm:flex-row sm:items-start">
        <SkeletonCover size="lg" />
        <div className="min-w-0 flex-1 space-y-3">
          <Skeleton className="h-3 w-28 rounded-sm" />
          <Skeleton className="h-7 w-72 max-w-full rounded-sm" />
          <Skeleton className="h-4 w-48 rounded-sm" />
          <div className="grid grid-cols-2 gap-3 border-t border-line pt-4 sm:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="space-y-1.5">
                <Skeleton className="h-3 w-16 rounded-sm" />
                <Skeleton className="h-4 w-24 rounded-sm" />
              </div>
            ))}
          </div>
        </div>
      </Panel>
      <Panel padding="none" className="overflow-hidden">
        <div className="border-b border-line p-5">
          <Skeleton className="h-5 w-40 rounded-sm" />
        </div>
        <div className="space-y-3 p-5">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex items-center gap-4 border-b border-line/70 pb-3 last:border-0 last:pb-0">
              <Skeleton className="h-4 w-28 rounded-sm" />
              <Skeleton className="h-5 w-20 rounded-full" />
              <Skeleton className="h-6 w-20 rounded-md" />
              <Skeleton className="h-4 w-32 rounded-sm" />
              <Skeleton className="ml-auto h-8 w-20 rounded-md" />
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}

export default function BookDetail() {
  const admin = isAdmin();
  const { id } = useParams();
  const [rows, setRows] = useState(null);
  const [activeLoans, setActiveLoans] = useState({});
  const [qrCopy, setQrCopy] = useState(null);
  const [condOpen, setCondOpen] = useState(false);
  const [condBusy, setCondBusy] = useState(false);
  const [condErr, setCondErr] = useState('');
  const [selectedCopy, setSelectedCopy] = useState(null);
  const [condValue, setCondValue] = useState('Good');
  const [condNote, setCondNote] = useState('');

  const fetchBook = useCallback((isLive = () => true) => {
    return Promise.all([
      api('/api/catalog').catch(() => null),
      api('/api/loans?status=active').catch(() => null),
    ]).then(([cat, loans]) => {
      if (!isLive()) return;
      setRows(cat ? pickFamily(cat, id) : []);
      if (Array.isArray(loans)) {
        setActiveLoans(Object.fromEntries(loans.map((l) => [l.copyCode, l])));
      }
    });
  }, [id]);

  useEffect(() => {
    let live = true;
    fetchBook(() => live);
    return () => {
      live = false;
    };
  }, [fetchBook]);

  const openCond = (c) => {
    setSelectedCopy(c);
    setCondValue(c.condition || 'Good');
    setCondNote(c.conditionNote || '');
    setCondErr('');
    setCondOpen(true);
  };

  const handleSaveCondition = async () => {
    if (!selectedCopy?.copyCode) return;
    const note = condNote.trim();
    if (note.length > 500) {
      setCondErr('Note must be 500 characters or less.');
      return;
    }
    setCondBusy(true);
    setCondErr('');
    try {
      await api(`/api/copies/${selectedCopy.copyCode}/condition`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ condition: condValue, note: note || null }),
      });
      setCondBusy(false);
      setCondOpen(false);
      fetchBook();
    } catch (e) {
      setCondBusy(false);
      setCondErr(
        e.message === 'unreachable'
          ? 'Cannot reach the server at localhost:4000.'
          : e.message || 'Could not save condition.'
      );
    }
  };

  if (rows === null) return <DetailSkeleton />;

  if (rows.length === 0) {
    return (
      <div className="space-y-6 text-ink">
        <nav aria-label="Breadcrumb">
          <Link
            to="/catalog"
            className="inline-flex items-center gap-1.5 rounded-md text-xs font-medium text-ink-muted transition-colors hover:text-ink outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            <span>Back to library catalog</span>
          </Link>
        </nav>
        <Panel padding="sm">
          <EmptyState
            icon={AlertCircle}
            title="Book not found"
            description="This title may have been removed or its catalog identifier is invalid."
          />
        </Panel>
      </div>
    );
  }

  const book = rows[0];
  const copies = rows.filter((r) => r.copyCode);
  const avail = copies.filter((r) => r.status === 'Available').length;
  const now = new Date();

  return (
    <div className="space-y-6 text-ink">
      {/* Breadcrumb back link */}
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
        <Link
          to="/catalog"
          className="inline-flex items-center gap-1.5 rounded-md font-medium text-ink-muted transition-colors hover:text-ink outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          <span>Library catalog</span>
        </Link>
        <span aria-hidden="true">/</span>
        <span className="truncate font-medium text-ink">{book.title}</span>
      </nav>

      {/* Architectural summary panel */}
      <Panel>
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
          <SpineCover title={book.title} genre={book.genre} src={book.cover} size="lg" />

          <div className="min-w-0 flex-1 space-y-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium text-ink-muted">Title record</p>
                <Badge variant={avail > 0 ? 'success' : 'warning'} statusDot>
                  {avail > 0 ? `${avail} of ${copies.length} available` : 'All copies on loan'}
                </Badge>
              </div>
              <h1 className="font-display text-2xl font-semibold leading-tight tracking-tight text-ink sm:text-[1.75rem]">
                {book.title}
              </h1>
              <p className="text-sm text-ink-muted">{book.author}</p>
            </div>

            {/* Bibliographic metadata grid */}
            <dl className="grid grid-cols-2 gap-4 border-t border-line pt-4 sm:grid-cols-4">
              <div>
                <dt className="text-xs font-medium text-ink-muted">Genre</dt>
                <dd className="mt-1">
                  <Badge variant="neutral">{book.genre || 'General'}</Badge>
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-ink-muted">Call number</dt>
                <dd className="mt-1 font-mono text-xs font-semibold text-ink">
                  {book.classification || 'Unclassified'}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-ink-muted">Total copies</dt>
                <dd className="mt-1 text-sm font-semibold tabular-nums text-ink">
                  {copies.length} {copies.length === 1 ? 'copy' : 'copies'}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-ink-muted">Availability</dt>
                <dd className="mt-1 text-sm font-semibold tabular-nums text-ink">
                  {avail} / {copies.length} on shelf
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </Panel>

      {/* Copy-inventory table */}
      <Panel padding="none" className="overflow-hidden">
        <div className="border-b border-line px-5 py-4 sm:px-6">
          <PanelHeader
            icon={BookOpen}
            title="Copy inventory"
            subtitle="Inspect copy availability, physical condition grades, active borrowers, and printable QR labels."
            action={
              <Badge variant="neutral">
                <span className="tabular-nums">{copies.length}</span>{' '}
                {copies.length === 1 ? 'copy' : 'copies'}
              </Badge>
            }
          />
        </div>

        {copies.length > 0 ? (
          <Table className="min-w-[680px]">
            <TableHeader>
              <TableRow>
                <TableHead>Copy code</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Condition</TableHead>
                <TableHead>Borrower / Due</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {copies.map((c) => {
                const loan = c.status !== 'Available' ? activeLoans[c.copyCode] : null;
                const overdue = loan?.dueAt ? new Date(loan.dueAt) < now : false;
                const condLabel = c.condition || 'Good';
                return (
                  <TableRow key={c.copyCode}>
                    <TableCell className="font-mono text-xs font-semibold text-ink">
                      {c.copyCode}
                    </TableCell>
                    <TableCell>
                      <Badge variant={c.status === 'Available' ? 'success' : 'warning'} statusDot>
                        {c.status || 'Available'}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {admin ? (
                        <button
                          type="button"
                          onClick={() => openCond(c)}
                          className="inline-flex items-center gap-1.5 rounded-md border border-line bg-surface-subtle px-2.5 py-1 text-xs font-medium text-ink transition-colors hover:bg-accent-soft outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25"
                          title={
                            c.conditionNote
                              ? `${condLabel} — ${c.conditionNote}`
                              : `Update condition for ${c.copyCode}`
                          }
                        >
                          <span
                            className={cn('size-1.5 rounded-full', conditionDot[condLabel] || conditionDot.Good)}
                            aria-hidden="true"
                          />
                          <span>{condLabel}</span>
                          <Wrench className="size-3 text-ink-muted" aria-hidden="true" />
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-md border border-line bg-surface-subtle px-2.5 py-1 text-xs font-medium text-ink">
                          <span
                            className={cn('size-1.5 rounded-full', conditionDot[condLabel] || conditionDot.Good)}
                            aria-hidden="true"
                          />
                          <span>{condLabel}</span>
                        </span>
                      )}
                      {c.conditionNote && (
                        <p className="mt-1 max-w-[220px] truncate text-xs text-ink-muted" title={c.conditionNote}>
                          {c.conditionNote}
                        </p>
                      )}
                    </TableCell>
                    <TableCell>
                      {loan ? (
                        <div className="space-y-0.5 text-xs">
                          <p className="font-medium text-ink">
                            {loan.patronName || loan.patronCode}
                          </p>
                          <p
                            className={cn(
                              'tabular-nums',
                              overdue ? 'font-medium text-destructive-ink' : 'text-ink-muted'
                            )}
                          >
                            {overdue ? 'Overdue · ' : 'Due '}
                            {fmtDate(loan.dueAt)}
                          </p>
                        </div>
                      ) : (
                        <span className="text-xs text-ink-muted">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="outline" onClick={() => setQrCopy(c)}>
                        <QrCode className="size-3.5 text-accent-ink" aria-hidden="true" />
                        QR label
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        ) : (
          <div className="p-6 text-center text-xs text-ink-muted">
            No physical copies registered yet.
          </div>
        )}
      </Panel>

      {/* Condition editor dialog — Good / Worn / Damaged */}
      <Dialog open={condOpen} onClose={() => setCondOpen(false)}>
        <div className="space-y-4">
          <div className="flex items-start gap-3 border-b border-line pb-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-line bg-warning/10 text-warning-ink">
              <Wrench className="size-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold tracking-tight text-ink">
                Update physical condition
              </h2>
              <p className="truncate font-mono text-xs text-ink-muted">
                {selectedCopy?.copyCode} · {book.title}
              </p>
            </div>
          </div>

          {condErr && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/[0.12] p-3 text-xs text-destructive-ink"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>{condErr}</span>
            </div>
          )}

          <div className="space-y-2">
            <p className="text-xs font-medium text-ink">Physical grading</p>
            <div className="grid grid-cols-3 gap-2">
              {CONDITIONS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCondValue(c)}
                  aria-pressed={condValue === c}
                  className={cn(
                    'flex flex-col items-center justify-center gap-1.5 rounded-lg border p-3 text-xs font-semibold transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25',
                    condValue === c
                      ? 'border-accent bg-accent-soft text-accent-ink'
                      : 'border-line bg-surface-subtle text-ink-muted hover:text-ink'
                  )}
                >
                  <span className={cn('size-2.5 rounded-full', conditionDot[c])} aria-hidden="true" />
                  <span>{c}</span>
                </button>
              ))}
            </div>
          </div>

          <Field
            label="Condition note (optional)"
            htmlFor="condition-note"
            hint={<span className="block text-right tabular-nums">{condNote.length}/500</span>}
          >
            <textarea
              id="condition-note"
              value={condNote}
              onChange={(e) => setCondNote(e.target.value)}
              maxLength={500}
              rows={3}
              placeholder="e.g. torn page 42, loose spine, pen marks on back cover…"
              className="w-full resize-none rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink transition-colors outline-none placeholder:text-ink-muted/75 focus-visible:border-accent focus-visible:ring-[3px] focus-visible:ring-accent/20"
            />
          </Field>

          <div className="flex items-center justify-end gap-2.5 border-t border-line pt-3">
            <Button variant="outline" onClick={() => setCondOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSaveCondition} disabled={condBusy}>
              {condBusy ? 'Updating…' : 'Save condition'}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Printable QR spine label dialog */}
      <Dialog open={!!qrCopy} onClose={() => setQrCopy(null)} className="max-w-md">
        {qrCopy && (
          <div className="space-y-4 text-center">
            <div className="border-b border-line pb-3">
              <p className="text-xs font-medium text-accent-ink">Spine label · ready to print</p>
              <h2 className="mt-1 font-display text-base font-semibold tracking-tight text-ink">
                {book.title}
              </h2>
              <p className="mt-0.5 font-mono text-xs text-ink-muted">{qrCopy.copyCode}</p>
            </div>

            <div className="mx-auto inline-block rounded-lg border border-line bg-white p-4 shadow-xs">
              <img
                src={`${API_BASE}/api/qr/${qrCopy.copyCode}`}
                alt={`QR code for ${qrCopy.copyCode}`}
                className="size-48 object-contain"
              />
              <p className="mt-2 font-mono text-xs font-bold text-slate-900">{qrCopy.copyCode}</p>
            </div>

            <div className="flex items-center justify-center gap-3 border-t border-line pt-3">
              <Button variant="outline" onClick={() => window.print()}>
                <Printer className="size-4" aria-hidden="true" />
                Print label
              </Button>
              <Button onClick={() => setQrCopy(null)}>Done</Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
