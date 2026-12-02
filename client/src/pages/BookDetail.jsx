import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertCircle, Archive, ArchiveRestore, ArrowLeft, BookOpen, Minus, MoreVertical, Pencil, Plus, Printer, QrCode, Wrench } from 'lucide-react';
import { api, API_BASE } from '../api.js';
import { cn } from '../lib/cn.js';
import { isAdmin } from '../lib/session.js';
import { Badge } from '../components/ui/badge.jsx';
import { SpineCover } from '../components/ui/book-cover.jsx';
import { Button, buttonVariants } from '../components/ui/button.jsx';
import { Dialog } from '../components/ui/dialog.jsx';
import { EmptyState } from '../components/ui/empty-state.jsx';
import { Field } from '../components/ui/field.jsx';
import { GenreBadges } from '../components/ui/genre-badges.jsx';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../components/ui/dropdown-menu.jsx';
import { Input } from '../components/ui/input.jsx';
import { Panel, PanelHeader } from '../components/ui/panel.jsx';
import { useToast } from '../components/ui/toast.jsx';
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
  const toast = useToast();
  const { id } = useParams();
  const [rows, setRows] = useState(null);
  const [activeLoans, setActiveLoans] = useState({});
  const [qrCopy, setQrCopy] = useState(null);
  const [picked, setPicked] = useState([]);
  const [batchOpen, setBatchOpen] = useState(false);
  const [addBusy, setAddBusy] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [addQty, setAddQty] = useState(1);
  const [copyErr, setCopyErr] = useState('');
  const [archiveTarget, setArchiveTarget] = useState(null);
  const [archiveBusy, setArchiveBusy] = useState(false);
  const [archiveErr, setArchiveErr] = useState('');
  const [archivedCopies, setArchivedCopies] = useState([]);
  const [restoringCode, setRestoringCode] = useState(null);
  const [restoreErr, setRestoreErr] = useState('');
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
      admin ? api(`/api/catalog/${encodeURIComponent(id)}/archived-copies`).catch(() => null) : null,
    ]).then(([cat, loans, archived]) => {
      if (!isLive()) return;
      setRows(cat ? pickFamily(cat, id) : []);
      if (Array.isArray(loans)) {
        setActiveLoans(Object.fromEntries(loans.map((l) => [l.copyCode, l])));
      }
      if (Array.isArray(archived)) setArchivedCopies(archived);
    });
  }, [id, admin]);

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
      toast.success(`Condition of ${selectedCopy.copyCode} updated successfully.`);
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

  const addQtyNum = Math.max(1, Math.min(50, Number(addQty) || 1));

  const handleRestoreCopy = async (code) => {
    setRestoringCode(code);
    setRestoreErr('');
    try {
      await api(`/api/copies/${encodeURIComponent(code)}/unarchive`, { method: 'POST' });
      toast.success(`${code} unarchived successfully.`);
      await fetchBook();
    } catch (e) {
      setRestoreErr(
        e.message === 'unreachable' ? 'Cannot reach the server at localhost:4000.' : e.message || 'Could not restore this copy.'
      );
    } finally {
      setRestoringCode(null);
    }
  };

  const handleArchiveCopy = async () => {
    if (!archiveTarget) return;
    setArchiveBusy(true);
    setArchiveErr('');
    try {
      await api(`/api/copies/${encodeURIComponent(archiveTarget.copyCode)}/archive`, { method: 'POST' });
      toast.success(`${archiveTarget.copyCode} archived successfully.`);
      setArchiveTarget(null);
      await fetchBook();
    } catch (e) {
      setArchiveErr(
        e.message === 'unreachable' ? 'Cannot reach the server at localhost:4000.' : e.message || 'Could not archive this copy.'
      );
    } finally {
      setArchiveBusy(false);
    }
  };

  const handleAddCopy = async () => {
    setAddBusy(true);
    setCopyErr('');
    try {
      await api(`/api/catalog/${encodeURIComponent(id)}/copies`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ count: addQtyNum }),
      });
      setAddOpen(false);
      toast.success(`${addQtyNum} ${addQtyNum === 1 ? 'copy' : 'copies'} added successfully.`);
      await fetchBook();
    } catch (e) {
      setCopyErr(
        e.message === 'unreachable' ? 'Cannot reach the server at localhost:4000.' : e.message || 'Could not add a copy.'
      );
    } finally {
      setAddBusy(false);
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

  const pickedCodes = copies.map((c) => c.copyCode).filter((code) => picked.includes(code));
  const allPicked = copies.length > 0 && pickedCodes.length === copies.length;
  const togglePick = (code) =>
    setPicked((prev) => (prev.includes(code) ? prev.filter((x) => x !== code) : [...prev, code]));
  const toggleAll = () => setPicked(allPicked ? [] : copies.map((c) => c.copyCode));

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
          <SpineCover title={book.title} genre={book.genre} src={book.coverUrl} size="lg" />

          <div className="min-w-0 flex-1 space-y-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium text-ink-muted">Title record</p>
                <Link
                  to={`/catalog/book/${encodeURIComponent(id)}/edit`}
                  className={buttonVariants({ size: 'sm', variant: 'outline' })}
                >
                  <Pencil className="size-3.5 text-accent-ink" aria-hidden="true" />
                  Edit
                </Link>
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
                  <GenreBadges genre={book.genre} />
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-ink-muted">Shelf Location</dt>
                <dd className="mt-1 font-sans text-xs font-semibold text-ink">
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
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setCopyErr('');
                    setAddQty(1);
                    setAddOpen(true);
                  }}
                >
                  <Plus className="size-3.5 text-accent-ink" aria-hidden="true" />
                  Add copy
                </Button>
                {copies.length > 1 && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={pickedCodes.length === 0}
                    onClick={() => setBatchOpen(true)}
                  >
                    <Printer className="size-3.5 text-accent-ink" aria-hidden="true" />
                    Print selected QR{pickedCodes.length > 0 ? ` (${pickedCodes.length})` : ''}
                  </Button>
                )}
                <Badge variant="neutral">
                  <span className="tabular-nums">{copies.length}</span>{' '}
                  {copies.length === 1 ? 'copy' : 'copies'}
                </Badge>
              </div>
            }
          />
        </div>

        {copies.length > 0 ? (
          <Table className="min-w-[680px]">
            <TableHeader>
              <TableRow>
                {copies.length > 1 && (
                  <TableHead className="w-10">
                    <input
                      type="checkbox"
                      checked={allPicked}
                      onChange={toggleAll}
                      aria-label="Select all copies for QR printing"
                      className="size-4 cursor-pointer accent-[hsl(var(--accent))]"
                    />
                  </TableHead>
                )}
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
                    {copies.length > 1 && (
                      <TableCell className="w-10">
                        <input
                          type="checkbox"
                          checked={pickedCodes.includes(c.copyCode)}
                          onChange={() => togglePick(c.copyCode)}
                          aria-label={`Select ${c.copyCode} for QR printing`}
                          className="size-4 cursor-pointer accent-[hsl(var(--accent))]"
                        />
                      </TableCell>
                    )}
                    <TableCell className="font-sans text-xs font-semibold text-ink">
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
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label={`Actions for ${c.copyCode}`}
                            className="size-8 text-ink-muted hover:text-ink"
                          >
                            <MoreVertical className="size-4" aria-hidden="true" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent>
                          <DropdownMenuItem onSelect={() => setQrCopy(c)}>
                            <QrCode className="size-3.5" aria-hidden="true" />
                            QR label
                          </DropdownMenuItem>
                          {admin && (
                            <DropdownMenuItem
                              className="text-destructive-ink data-[highlighted]:text-destructive-ink"
                              onSelect={() => {
                                setArchiveErr('');
                                setArchiveTarget(c);
                              }}
                            >
                              <Archive className="size-3.5" aria-hidden="true" />
                              Archive
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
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

      {/* Archived copies — admins can restore them */}
      {admin && archivedCopies.length > 0 && (
        <Panel padding="none" className="overflow-hidden">
          <div className="border-b border-line px-5 py-4 sm:px-6">
            <PanelHeader
              icon={Archive}
              title="Archived copies"
              subtitle="Hidden from the catalog and unavailable for borrowing. Restore a copy to put it back on the shelf."
              action={
                <Badge variant="neutral">
                  <span className="tabular-nums">{archivedCopies.length}</span>{' '}
                  {archivedCopies.length === 1 ? 'copy' : 'copies'}
                </Badge>
              }
            />
          </div>
          {restoreErr && (
            <p role="alert" className="border-b border-line px-5 py-2.5 text-xs text-destructive-ink sm:px-6">
              {restoreErr}
            </p>
          )}
          <ul className="divide-y divide-line">
            {archivedCopies.map((c) => (
              <li key={c.copyCode} className="flex items-center justify-between gap-3 px-5 py-3 sm:px-6">
                <div className="min-w-0">
                  <p className="font-sans text-xs font-semibold text-ink">{c.copyCode}</p>
                  <p className="text-xs text-ink-muted">
                    Condition: {c.condition || 'Good'}
                    {c.archivedAt ? ` · archived ${fmtDate(c.archivedAt)}` : ''}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={restoringCode === c.copyCode}
                  onClick={() => handleRestoreCopy(c.copyCode)}
                  aria-label={`Unarchive copy ${c.copyCode}`}
                >
                  <ArchiveRestore className="size-3.5 text-accent-ink" aria-hidden="true" />
                  {restoringCode === c.copyCode ? 'Restoring…' : 'Unarchive'}
                </Button>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {/* Add copies dialog — choose how many copies to register */}
      <Dialog open={addOpen} onClose={() => !addBusy && setAddOpen(false)} className="max-w-md">
        <div className="space-y-4">
          <div className="border-b border-line pb-3">
            <h2 className="font-display text-base font-semibold tracking-tight text-ink">Add copies</h2>
            <p className="truncate text-xs text-ink-muted">{book.title}</p>
          </div>

          {copyErr && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/[0.12] p-3 text-xs text-destructive-ink"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>{copyErr}</span>
            </div>
          )}

          <Field label="Quantity (1–50)" htmlFor="add-copy-qty">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => setAddQty((q) => Math.max(1, (Number(q) || 1) - 1))}
                disabled={addBusy || addQtyNum <= 1}
                aria-label="Remove one copy"
              >
                <Minus className="size-4" aria-hidden="true" />
              </Button>
              <Input
                id="add-copy-qty"
                type="number"
                min="1"
                max="50"
                value={addQty}
                onChange={(e) => setAddQty(e.target.value)}
                className="text-center font-sans text-base font-bold tabular-nums"
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => setAddQty((q) => Math.min(50, (Number(q) || 1) + 1))}
                disabled={addBusy || addQtyNum >= 50}
                aria-label="Add one more copy"
              >
                <Plus className="size-4" aria-hidden="true" />
              </Button>
            </div>
          </Field>

          <div className="flex items-center justify-end gap-2.5 border-t border-line pt-3">
            <Button variant="outline" disabled={addBusy} onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button disabled={addBusy} onClick={handleAddCopy}>
              {addBusy ? 'Adding…' : `Add ${addQtyNum} ${addQtyNum === 1 ? 'copy' : 'copies'}`}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Archive copy confirmation */}
      <Dialog open={!!archiveTarget} onClose={() => !archiveBusy && setArchiveTarget(null)} className="max-w-md">
        {archiveTarget && (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <h2 className="font-display text-base font-semibold text-ink">Archive this copy?</h2>
              <p className="text-sm text-ink-muted">
                <span className="font-sans font-semibold text-ink">{archiveTarget.copyCode}</span> will be hidden from
                the catalog and can no longer be borrowed. Its borrowing history is kept.
              </p>
            </div>
            {archiveErr && (
              <p
                role="alert"
                className="rounded-lg border border-destructive/30 bg-destructive/[0.12] p-3 text-xs text-destructive-ink"
              >
                {archiveErr}
              </p>
            )}
            <div className="flex justify-end gap-2.5 border-t border-line pt-4">
              <Button variant="outline" disabled={archiveBusy} onClick={() => setArchiveTarget(null)}>
                Cancel
              </Button>
              <Button variant="destructive" disabled={archiveBusy} onClick={handleArchiveCopy}>
                <Archive className="size-4" aria-hidden="true" />
                {archiveBusy ? 'Archiving…' : 'Archive copy'}
              </Button>
            </div>
          </div>
        )}
      </Dialog>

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
              <p className="truncate font-sans text-xs text-ink-muted">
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

      {/* Printable sheet of several QR spine labels */}
      <Dialog open={batchOpen && pickedCodes.length > 0} onClose={() => setBatchOpen(false)} className="max-w-3xl">
        <div className="space-y-4">
          <div className="border-b border-line pb-3 text-center print:hidden">
            <p className="text-xs font-medium text-accent-ink">Spine labels · ready to print</p>
            <h2 className="mt-1 font-display text-base font-semibold tracking-tight text-ink">{book.title}</h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              {pickedCodes.length} {pickedCodes.length === 1 ? 'label' : 'labels'} selected
            </p>
          </div>

          <div className="print-area custom-scrollbar grid max-h-[55vh] grid-cols-2 gap-3 overflow-y-auto sm:grid-cols-3">
            {pickedCodes.map((code) => (
              <div
                key={code}
                className="break-inside-avoid rounded-lg border border-line bg-white p-3 text-center"
              >
                <img
                  src={`${API_BASE}/api/qr/${code}`}
                  alt={`QR code for ${code}`}
                  className="mx-auto size-36 object-contain"
                />
                <p className="mt-2 font-sans text-xs font-bold text-slate-900">{code}</p>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-center gap-3 border-t border-line pt-3 print:hidden">
            <Button variant="outline" onClick={() => window.print()}>
              <Printer className="size-4" aria-hidden="true" />
              Print labels
            </Button>
            <Button onClick={() => setBatchOpen(false)}>Done</Button>
          </div>
        </div>
      </Dialog>

      {/* Printable QR spine label dialog */}
      <Dialog open={!!qrCopy} onClose={() => setQrCopy(null)} className="max-w-md">
        {qrCopy && (
          <div className="space-y-4 text-center">
            <div className="border-b border-line pb-3 print:hidden">
              <p className="text-xs font-medium text-accent-ink">Spine label · ready to print</p>
              <h2 className="mt-1 font-display text-base font-semibold tracking-tight text-ink">
                {book.title}
              </h2>
              <p className="mt-0.5 font-sans text-xs text-ink-muted">{qrCopy.copyCode}</p>
            </div>

            <div className="print-area mx-auto inline-block rounded-lg border border-line bg-white p-4 shadow-xs">
              <img
                src={`${API_BASE}/api/qr/${qrCopy.copyCode}`}
                alt={`QR code for ${qrCopy.copyCode}`}
                className="size-48 object-contain"
              />
              <p className="mt-2 font-sans text-xs font-bold text-slate-900">{qrCopy.copyCode}</p>
            </div>

            <div className="flex items-center justify-center gap-3 border-t border-line pt-3 print:hidden">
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
