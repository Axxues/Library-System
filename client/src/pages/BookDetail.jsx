import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Printer, QrCode, Wrench } from 'lucide-react';
import { api, API_BASE } from '../api.js';
import { cn } from '../lib/cn.js';
import { Cover, hue, initials } from '../cover.jsx';
import { Badge } from '../components/ui/badge.jsx';
import { Button } from '../components/ui/button.jsx';
import { Dialog } from '../components/ui/dialog.jsx';
import { Skeleton, SkeletonCover } from '../components/ui/skeleton.jsx';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../components/ui/table.jsx';

const CONDITIONS = ['Good', 'Worn', 'Damaged'];
const conditionDot = { Good: 'bg-success', Worn: 'bg-warning', Damaged: 'bg-destructive' };

function SpineCover({ title, genre, src, size = 'md' }) {
  if (src) return <Cover title={title} size={size} src={src} />;
  const h = hue(genre || title);
  const dims = { sm: 'h-11 w-8 text-[10px]', md: 'h-20 w-14 text-sm', lg: 'h-32 w-24 text-xl' }[size] || 'h-20 w-14 text-sm';
  return (
    <span
      aria-hidden="true"
      className={cn('inline-flex shrink-0 overflow-hidden rounded-sm border border-line shadow-xs', dims)}
      style={{ backgroundColor: `hsl(${h} 32% 30%)`, color: `hsl(${h} 55% 92%)` }}
    >
      <span className="w-1.5 shrink-0" style={{ backgroundColor: `hsl(${h} 58% 48%)` }} />
      <span className="flex flex-1 items-center justify-center font-semibold">{initials(title)}</span>
    </span>
  );
}

function Panel({ className, children }) {
  return (
    <section className={cn('min-w-0 rounded-md border border-line bg-surface p-5 shadow-card sm:p-6', className)}>
      {children}
    </section>
  );
}

// ponytail: one page per title family — same name (case-insensitive) shares the page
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
      <Skeleton className="h-4 w-48" />
      <Panel className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <SkeletonCover size="lg" />
        <div className="space-y-2">
          <Skeleton className="h-7 w-64 rounded-sm" />
          <Skeleton className="h-3 w-48 rounded-sm" />
          <Skeleton className="h-5 w-32 rounded-full" />
        </div>
      </Panel>
      <Panel className="space-y-3 p-4 sm:p-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="flex items-center gap-4 border-b border-line/70 pb-3 last:border-0 last:pb-0">
            <Skeleton className="h-4 w-28 rounded-sm" />
            <Skeleton className="h-5 w-16 rounded-full" />
            <Skeleton className="h-6 w-20 rounded-sm" />
            <Skeleton className="ml-auto h-7 w-14 rounded-sm" />
          </div>
        ))}
      </Panel>
    </div>
  );
}

export default function BookDetail() {
  const { id } = useParams();
  const [rows, setRows] = useState(null);
  const [qrCopy, setQrCopy] = useState(null);
  const [condOpen, setCondOpen] = useState(false);
  const [condBusy, setCondBusy] = useState(false);
  const [condErr, setCondErr] = useState('');
  const [selectedCopy, setSelectedCopy] = useState(null);
  const [condValue, setCondValue] = useState('Good');
  const [condNote, setCondNote] = useState('');

  const fetchBook = () => {
    api('/api/catalog')
      .then((d) => setRows(pickFamily(d, id)))
      .catch(() => setRows([]));
  };

  useEffect(() => {
    let live = true;
    api('/api/catalog')
      .then((d) => { if (live) setRows(pickFamily(d, id)); })
      .catch(() => { if (live) setRows([]); });
    return () => { live = false; };
  }, [id]);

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
    if (note.length > 500) { setCondErr('Note must be 500 characters or less.'); return; }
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
      setCondErr(e.message === 'unreachable' ? 'Cannot reach the server at localhost:4000.' : e.message || 'Could not save condition.');
    }
  };

  if (rows === null) return <DetailSkeleton />;
  if (rows.length === 0) return (
    <Panel className="text-center">
      <AlertCircle className="mx-auto size-8 text-muted-foreground" />
      <p className="mt-3 font-semibold text-ink">Book not found.</p>
      <p className="mt-1 text-xs text-muted-foreground">It may have been removed from the catalog.</p>
      <Link to="/catalog" className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-accent underline underline-offset-2 hover:text-ink">
        <ArrowLeft className="size-3.5" /> Back to library catalog
      </Link>
    </Panel>
  );

  const book = rows[0];
  const copies = rows.filter((r) => r.copyCode);
  const avail = copies.filter((r) => r.status === 'Available').length;

  return (
    <div className="space-y-6 text-ink">
      <Link to="/catalog" className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-accent">
        <ArrowLeft className="size-3.5" /> Back to library catalog
      </Link>

      {/* Masthead — the page's single serif moment. */}
      <header className="flex flex-col gap-5 rounded-md border border-line bg-surface p-5 shadow-card sm:flex-row sm:items-center sm:p-6">
        <SpineCover title={book.title} genre={book.genre} src={book.cover} size="lg" />
        <div className="min-w-0 flex-1 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-accent">Title record · physical copies</p>
          <h1 className="font-serif text-3xl font-semibold leading-tight tracking-tight text-ink sm:text-[2rem]">{book.title}</h1>
          <p className="text-xs text-muted-foreground">{book.author}{book.classification ? ` · ${book.classification}` : ''}</p>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="neutral">{book.genre || 'General'}</Badge>
            <Badge variant={avail > 0 ? 'success' : 'warning'} statusDot>
              {avail > 0 ? `${avail} of ${copies.length} available` : 'All copies on loan'}
            </Badge>
          </div>
        </div>
      </header>

      <Panel className="space-y-4 p-4 sm:p-4">
        <div className="flex items-center justify-between border-b border-line pb-3">
          <div>
            <h2 className="text-sm font-bold text-ink">Copy register</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">Update a copy's physical condition or print its QR spine label.</p>
          </div>
          <Badge variant="neutral">{copies.length} {copies.length === 1 ? 'copy' : 'copies'}</Badge>
        </div>

        {copies.length > 0 ? (
          <div className="overflow-hidden rounded-sm border border-line">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Copy code</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Condition</TableHead>
                  <TableHead className="text-right">QR label</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {copies.map((c) => (
                  <TableRow key={c.copyCode}>
                    <TableCell className="font-mono text-xs font-semibold">{c.copyCode}</TableCell>
                    <TableCell>
                      <Badge variant={c.status === 'Available' ? 'success' : 'warning'} statusDot>{c.status || 'Available'}</Badge>
                    </TableCell>
                    <TableCell>
                      <button
                        type="button"
                        onClick={() => openCond(c)}
                        className="inline-flex items-center gap-1.5 rounded-sm border border-line bg-canvas px-2 py-1 text-xs font-medium text-ink transition-colors hover:bg-accent-soft"
                        title={c.conditionNote ? `${c.condition || 'Good'} — ${c.conditionNote}` : `Update condition for ${c.copyCode}`}
                      >
                        <span className={cn('size-1.5 rounded-full', conditionDot[c.condition] || conditionDot.Good)} />
                        {c.condition || 'Good'}
                        <Wrench className="size-3 text-muted-foreground" />
                      </button>
                      {c.conditionNote && (
                        <p className="mt-1 max-w-[220px] truncate text-xs text-muted-foreground" title={c.conditionNote}>{c.conditionNote}</p>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="outline" onClick={() => setQrCopy(c)}>
                        <QrCode className="size-3.5 text-accent" /> QR
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <p className="py-8 text-center text-xs text-muted-foreground">No physical copies registered yet.</p>
        )}
      </Panel>

      {/* Condition dialog — Good / Worn / Damaged */}
      <Dialog open={condOpen} onClose={() => setCondOpen(false)}>
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 border-b border-line pb-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-sm border border-line bg-warning/10 text-warning">
              <Wrench className="size-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-ink">Update physical condition</h2>
              <p className="font-mono text-xs text-muted-foreground">{selectedCopy?.copyCode} · {book.title}</p>
            </div>
          </div>

          {condErr && (
            <div role="alert" className="flex items-start gap-2 rounded-sm border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>{condErr}</span>
            </div>
          )}

          <div className="space-y-2">
            <p className="text-xs font-semibold text-ink">Physical grading</p>
            <div className="grid grid-cols-3 gap-2">
              {CONDITIONS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCondValue(c)}
                  className={cn(
                    'flex flex-col items-center justify-center gap-1.5 rounded-sm border p-3 text-xs font-semibold transition-colors',
                    condValue === c ? 'border-accent bg-accent-soft/60 text-accent' : 'border-line bg-canvas text-muted-foreground hover:bg-accent-soft/40'
                  )}
                >
                  <span className={cn('size-2.5 rounded-full', conditionDot[c])} />
                  {c}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="condition-note" className="text-xs font-semibold text-ink">Condition note (optional)</label>
            <textarea
              id="condition-note"
              value={condNote}
              onChange={(e) => setCondNote(e.target.value)}
              maxLength={500}
              rows={3}
              placeholder="e.g. torn page 42, loose spine, pen marks on back cover…"
              className="w-full resize-none rounded-sm border border-line bg-canvas px-3 py-2 text-sm text-ink shadow-xs outline-none placeholder:text-muted-foreground focus-visible:ring-[3px] focus-visible:ring-accent/25"
            />
            <p className="text-right text-[11px] text-muted-foreground">{condNote.length}/500</p>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-line pt-3">
            <Button variant="outline" onClick={() => setCondOpen(false)}>Cancel</Button>
            <Button onClick={handleSaveCondition} disabled={condBusy}>
              {condBusy ? 'Updating…' : 'Save condition'}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* QR label dialog — Escape and backdrop close via the Dialog primitive. */}
      <Dialog open={!!qrCopy} onClose={() => setQrCopy(null)}>
        {qrCopy && (
          <div className="space-y-4 text-center">
            <div className="border-b border-line pb-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-accent">Spine label · ready to print</p>
              <h2 className="mt-1 text-sm font-bold text-ink">{book.title}</h2>
              <p className="mt-0.5 font-mono text-xs text-muted-foreground">{qrCopy.copyCode}</p>
            </div>
            <div className="mx-auto inline-block rounded-sm border border-line bg-white p-4 shadow-xs">
              <img
                src={`${API_BASE}/api/qr/${qrCopy.copyCode}`}
                alt={`QR code for ${qrCopy.copyCode}`}
                className="size-48 object-contain"
              />
              <p className="mt-2 font-mono text-xs font-bold text-slate-800">{qrCopy.copyCode}</p>
            </div>
            <div className="flex items-center justify-center gap-3 border-t border-line pt-3">
              <Button variant="outline" onClick={() => window.print()}>
                <Printer className="size-4" /> Print label
              </Button>
              <Button onClick={() => setQrCopy(null)}>Done</Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
