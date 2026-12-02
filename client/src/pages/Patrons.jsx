import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  LayoutGrid,
  List,
  MoreVertical,
  Pencil,
  Printer,
  QrCode,
  Search,
  User,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  X,
} from 'lucide-react';
import { api, API_BASE } from '../api.js';
import { mediaUrl } from '../lib/media-url.js';
import policy from '../../../shared/policy.json';
import { cn } from '../lib/cn.js';
import { BrandLogo } from '../components/brand-logo.jsx';
import { AuthImage } from '../components/ui/auth-image.jsx';
import { Badge } from '../components/ui/badge.jsx';
import { Button } from '../components/ui/button.jsx';
import { ConfirmDialog } from '../components/ui/confirm-dialog.jsx';
import { Dialog } from '../components/ui/dialog.jsx';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../components/ui/dropdown-menu.jsx';
import { EmptyState } from '../components/ui/empty-state.jsx';
import { Input } from '../components/ui/input.jsx';
import { PageHeader } from '../components/ui/page-header.jsx';
import { Pagination } from '../components/ui/pagination.jsx';
import { Panel } from '../components/ui/panel.jsx';
import { Skeleton, SkeletonCircle } from '../components/ui/skeleton.jsx';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table.jsx';

const BORROW_LIMIT = policy.borrowLimit;
const BORROW_LIMIT_ENABLED = policy.borrowLimitEnabled;
const isActive = (p) => Number(p.active) !== 0;
const CARDS_PAGE_SIZE = 12;
const TABLE_PAGE_SIZE = 10;

function avatarInitials(name) {
  const parts = String(name || 'P').trim().split(/\s+/).filter(Boolean);
  const letter = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0] || 'P')[0];
  return letter.toUpperCase();
}

function Avatar({ patron, size = 'md' }) {
  const box = size === 'lg' ? 'size-14 text-lg' : size === 'sm' ? 'size-8 text-xs' : 'size-10 text-sm';
  return (
    <AuthImage
      src={mediaUrl(patron.avatarUrl)}
      alt={`${patron.name} photo`}
      className={cn(box, 'shrink-0 rounded-lg border border-line object-cover')}
      fallback={
        <span
          aria-hidden="true"
          className={cn(
            box,
            'flex shrink-0 items-center justify-center rounded-lg border border-accent/20 bg-accent-soft font-display font-semibold text-accent-ink'
          )}
        >
          {avatarInitials(patron.name)}
        </span>
      }
    />
  );
}

function BorrowingMeter({ count }) {
  if (!BORROW_LIMIT_ENABLED) return null;
  const used = Math.min(count, BORROW_LIMIT);
  const atLimit = used >= BORROW_LIMIT;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-medium text-ink-muted">Borrowing</span>
        <span className={cn('font-semibold tabular-nums', atLimit ? 'text-warning-ink' : 'text-accent-ink')}>
          {count} / {BORROW_LIMIT} titles
        </span>
      </div>
      <div
        role="progressbar"
        aria-label="Borrowing limit used"
        aria-valuenow={used}
        aria-valuemin={0}
        aria-valuemax={BORROW_LIMIT}
        className="h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle"
      >
        <div
          className={cn('h-full rounded-full transition-all duration-300', atLimit ? 'bg-warning' : 'bg-accent')}
          style={{ width: `${(used / BORROW_LIMIT) * 100}%` }}
        />
      </div>
    </div>
  );
}

function PatronsCardSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-label="Loading membership cards">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="space-y-4 rounded-xl border border-line bg-surface p-5">
          <div className="flex items-start justify-between gap-3">
            <SkeletonCircle size="xl" className="rounded-lg" />
            <Skeleton className="h-5 w-16 rounded-full" />
          </div>
          <div className="space-y-2">
            <Skeleton className="h-4 w-4/5 rounded-sm" />
            <Skeleton className="h-5 w-28 rounded-md" />
          </div>
          <Skeleton className="h-6 w-full rounded-sm" />
          <Skeleton className="h-4 w-3/4 rounded-sm" />
          <div className="flex justify-between gap-2 border-t border-line pt-3">
            <Skeleton className="h-8 flex-1 rounded-md" />
            <Skeleton className="h-8 flex-1 rounded-md" />
          </div>
        </div>
      ))}
    </div>
  );
}

function PatronsTableSkeleton() {
  return (
    <div className="animate-fade-in overflow-hidden rounded-xl border border-line bg-surface" aria-busy="true" aria-label="Loading patron directory">
      <Table className="min-w-[820px]">
        <TableHeader>
          <TableRow>
            <TableHead className="w-10" />
            <TableHead>Member</TableHead>
            <TableHead>Patron code</TableHead>
            <TableHead>Contact</TableHead>
            <TableHead>Borrowing</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {Array.from({ length: 6 }).map((_, i) => (
            <TableRow key={i}>
              <TableCell className="w-10"><Skeleton className="size-4 rounded-sm" /></TableCell>
              <TableCell>
                <div className="flex items-center gap-3">
                  <Skeleton className="size-10 rounded-lg" />
                  <div className="space-y-1.5">
                    <Skeleton className="h-4 w-32 rounded-sm" />
                    <Skeleton className="h-3 w-20 rounded-sm" />
                  </div>
                </div>
              </TableCell>
              <TableCell><Skeleton className="h-5 w-20 rounded-md" /></TableCell>
              <TableCell><Skeleton className="h-4 w-40 rounded-sm" /></TableCell>
              <TableCell><Skeleton className="h-4 w-24 rounded-sm" /></TableCell>
              <TableCell><Skeleton className="h-5 w-16 rounded-full" /></TableCell>
              <TableCell className="text-right"><Skeleton className="ml-auto h-8 w-28 rounded-md" /></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

// Printable Municipal Library Member Card: crisp white civic ID card with the Sto. Tomas seal and QR.
function MemberCard({ patron, className }) {
  return (
    <div className={cn('overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900', className)}>
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <BrandLogo className="size-9" />
          <div>
            <p className="font-display text-xs font-bold tracking-tight text-slate-900">
              Sto. Tomas Municipal Library
            </p>
            <p className="text-[11px] font-medium text-slate-600">Official member card</p>
          </div>
        </div>
        <span className="rounded-md border border-slate-300 bg-white px-2 py-0.5 font-sans text-xs font-bold text-slate-900">
          {patron.code}
        </span>
      </div>

      <div className="space-y-4 p-5">
        <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
          <div className="flex shrink-0 flex-col items-center rounded-lg border border-slate-200 bg-white p-2">
            <img
              src={`${API_BASE}/api/qr/${patron.code}`}
              alt={`Library card QR for ${patron.name}`}
              className="size-28 object-contain"
            />
            <span className="mt-1 font-sans text-[11px] font-bold text-slate-800">{patron.code}</span>
          </div>

          <div className="min-w-0 flex-1 space-y-2.5 text-center sm:text-left">
            <div className="flex justify-center sm:justify-start">
              <AuthImage
                src={mediaUrl(patron.avatarUrl)}
                alt={`${patron.name} photo`}
                className="size-12 rounded-lg border border-slate-200 object-cover"
                fallback={
                  <span
                    aria-hidden="true"
                    className="flex size-12 items-center justify-center rounded-lg border border-blue-200 bg-blue-50 font-display text-sm font-semibold text-blue-800"
                  >
                    {avatarInitials(patron.name)}
                  </span>
                }
              />
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500">Member name</p>
              <p className="truncate font-display text-sm font-bold text-slate-900">{patron.name}</p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500">Membership type</p>
              <p className="text-xs font-semibold text-blue-800">{patron.role || 'Circulation borrower'}</p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500">Contact</p>
              <p className="truncate text-xs text-slate-600">{patron.contact || 'Registered resident'}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-5 py-2.5 text-[11px] text-slate-600">
        <span>Authorized civic pass</span>
      </div>
    </div>
  );
}

export default function Patrons() {
  const navigate = useNavigate();
  const [rows, setRows] = useState([]);
  const [activeByPatron, setActiveByPatron] = useState({});
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [passPatron, setPassPatron] = useState(null);
  const [picked, setPicked] = useState([]);
  const [batchOpen, setBatchOpen] = useState(false);
  const [viewMode, setViewMode] = useState(() => localStorage.getItem('patrons_view') || 'cards');
  const [toggleTarget, setToggleTarget] = useState(null);
  const [toggling, setToggling] = useState(false);
  const [actionError, setActionError] = useState('');

  const confirmToggle = async () => {
    const p = toggleTarget;
    if (!p) return;
    setToggling(true);
    setActionError('');
    try {
      const updated = await api(`/api/patrons/${encodeURIComponent(p.code)}/active`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: !isActive(p) }),
      });
      setRows((prev) => prev.map((r) => (r.code === updated.code ? { ...r, active: updated.active } : r)));
    } catch (err) {
      setActionError(
        err.message === 'patron still has books on loan'
          ? `${p.name} still has books on loan. Check them in before disabling this member.`
          : err.message || 'Could not update this member.'
      );
    } finally {
      setToggling(false);
      setToggleTarget(null);
    }
  };

  const fetchDirectory = () => Promise.all([
    api('/api/patrons'),
    api('/api/loans').catch(() => []),
  ])
    .then(([patrons, loans]) => {
      if (Array.isArray(patrons)) setRows(patrons);
      if (Array.isArray(loans)) {
        const counts = {};
        loans.forEach((l) => {
          if (l.patronCode && !l.returnAt) counts[l.patronCode] = (counts[l.patronCode] || 0) + 1;
        });
        setActiveByPatron(counts);
      }
    })
    .catch(() => {});

  useEffect(() => {
    fetchDirectory().finally(() => setLoading(false));
  }, []);

  const setAndSaveView = (mode) => {
    setViewMode(mode);
    setPage(1);
    localStorage.setItem('patrons_view', mode);
  };

  const query = q.trim().toLowerCase();
  const list = rows.filter((p) =>
    `${p.code} ${p.name} ${p.contact || ''} ${p.contact2 || ''} ${p.email || ''} ${p.firstName || ''} ${p.lastName || ''}`
      .toLowerCase()
      .includes(query)
  );
  const pageSize = viewMode === 'cards' ? CARDS_PAGE_SIZE : TABLE_PAGE_SIZE;
  const totalPages = Math.max(1, Math.ceil(list.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const visible = list.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const pickedPatrons = rows.filter((p) => picked.includes(p.code));
  const allVisiblePicked = visible.length > 0 && visible.every((p) => picked.includes(p.code));
  const togglePick = (code) =>
    setPicked((prev) => (prev.includes(code) ? prev.filter((x) => x !== code) : [...prev, code]));
  const toggleVisible = () =>
    setPicked((prev) =>
      allVisiblePicked
        ? prev.filter((code) => !visible.some((p) => p.code === code))
        : [...new Set([...prev, ...visible.map((p) => p.code)])]
    );

  return (
    <div className="space-y-6 text-ink">
      <PageHeader
        context="Borrower membership directory"
        title="Library members"
        description="Registered residents and students, their borrowing standing, and printable Sto. Tomas library passes."
        badge={
          <Badge variant="neutral">
            <span className="tabular-nums">{rows.filter(isActive).length}</span>{' '}
            {rows.filter(isActive).length === 1 ? 'active member' : 'active members'}
          </Badge>
        }
        actions={
          <Button onClick={() => navigate('/patrons/new')}>
            <UserPlus className="size-4" aria-hidden="true" />
            Register patron
          </Button>
        }
      />

      {actionError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/[0.12] p-3 text-xs text-destructive-ink"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span className="flex-1">{actionError}</span>
          <button type="button" onClick={() => setActionError('')} aria-label="Dismiss" className="shrink-0">
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Unified search + Grid/Table toolbar */}
      <Panel padding="sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-md">
            <Input
              placeholder="Search name, patron code, or contact…"
              aria-label="Search members by name, patron code, or contact"
              value={q}
              onChange={(e) => { setQ(e.target.value); setPage(1); }}
              className="pl-9 pr-9"
            />
            <Search
              className="pointer-events-none absolute left-3 top-3 size-4 text-ink-muted"
              aria-hidden="true"
            />
            {q && (
              <button
                type="button"
                onClick={() => { setQ(''); setPage(1); }}
                aria-label="Clear search"
                className="absolute right-2.5 top-2.5 rounded-md p-0.5 text-ink-muted transition-colors hover:text-accent-ink outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className="flex items-center gap-1 rounded-lg border border-line bg-surface-subtle p-1"
              role="group"
              aria-label="Directory view mode"
            >
              <button
                type="button"
                onClick={() => setAndSaveView('cards')}
                title="Membership cards"
                aria-label="Membership cards"
                aria-pressed={viewMode === 'cards'}
                className={cn(
                  'flex size-7 items-center justify-center rounded-md transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25',
                  viewMode === 'cards'
                    ? 'bg-surface text-accent-ink shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                )}
              >
                <LayoutGrid className="size-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setAndSaveView('table')}
                title="Directory table"
                aria-label="Directory table"
                aria-pressed={viewMode === 'table'}
                className={cn(
                  'flex size-7 items-center justify-center rounded-md transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25',
                  viewMode === 'table'
                    ? 'bg-surface text-accent-ink shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                )}
              >
                <List className="size-4" aria-hidden="true" />
              </button>
            </div>
            {viewMode === 'cards' && visible.length > 0 && (
              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-ink-muted">
                <input
                  type="checkbox"
                  checked={allVisiblePicked}
                  onChange={toggleVisible}
                  className="size-4 cursor-pointer accent-[hsl(var(--accent))]"
                />
                Select page
              </label>
            )}
            <Button
              size="sm"
              variant="outline"
              disabled={pickedPatrons.length === 0}
              onClick={() => setBatchOpen(true)}
            >
              <Printer className="size-3.5 text-accent-ink" aria-hidden="true" />
              Print selected QR{pickedPatrons.length > 0 ? ` (${pickedPatrons.length})` : ''}
            </Button>
            <Badge variant="neutral">
              <span className="tabular-nums">{list.length}</span> showing
            </Badge>
          </div>
        </div>
      </Panel>

      {/* Results */}
      {loading ? (
        viewMode === 'cards' ? <PatronsCardSkeleton /> : <PatronsTableSkeleton />
      ) : list.length > 0 ? (
        <>
        {viewMode === 'cards' ? (
          <div className="animate-fade-in grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {visible.map((p) => (
              <article
                key={p.code}
                className="card-hover group flex flex-col justify-between gap-4 rounded-xl border border-line bg-surface p-5"
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        checked={picked.includes(p.code)}
                        onChange={() => togglePick(p.code)}
                        aria-label={`Select ${p.name} for QR printing`}
                        className="size-4 cursor-pointer accent-[hsl(var(--accent))]"
                      />
                      <Avatar patron={p} size="lg" />
                    </div>
                    <div className="flex items-center gap-1.5">
                      {isActive(p) ? <Badge variant="success">Active</Badge> : <Badge variant="neutral">Disabled</Badge>}
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => navigate(`/patrons/${encodeURIComponent(p.code)}/edit`)}
                        aria-label={`Edit ${p.name}`}
                        className="size-7 text-ink-muted hover:text-ink"
                      >
                        <Pencil className="size-3.5" aria-hidden="true" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => setToggleTarget(p)}
                        aria-label={`${isActive(p) ? 'Disable' : 'Enable'} ${p.name}`}
                        className={cn('size-7', isActive(p) ? 'text-destructive-ink hover:bg-destructive/[0.12] hover:text-destructive-ink' : 'text-ink-muted hover:text-ink')}
                      >
                        {isActive(p) ? <UserX className="size-3.5" aria-hidden="true" /> : <UserCheck className="size-3.5" aria-hidden="true" />}
                      </Button>
                    </div>
                  </div>

                  <div className="min-w-0 space-y-1.5">
                    <h2
                      className="truncate font-display text-base font-semibold leading-snug tracking-tight text-ink transition-colors group-hover:text-accent-ink"
                      title={p.name}
                    >
                      {p.name}
                    </h2>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md border border-line bg-surface-subtle px-2 py-0.5 font-sans text-xs font-semibold text-ink">
                        {p.code}
                      </span>
                      <span className="text-xs text-ink-muted">{p.role || 'General patron'}</span>
                    </div>
                  </div>

                  <BorrowingMeter count={activeByPatron[p.code] || 0} />

                  <p className="truncate text-xs text-ink-muted" title={p.contact || p.email || ''}>
                    {p.contact || p.email || 'No contact number on file'}
                  </p>
                </div>

                <div className="flex items-center gap-2 border-t border-line pt-3">
                  <Button size="sm" variant="outline" onClick={() => navigate(`/patrons/${encodeURIComponent(p.code)}`)} className="flex-1">
                    <User className="size-3.5 text-accent-ink" aria-hidden="true" />
                    View
                  </Button>
                  <Button size="sm" onClick={() => setPassPatron(p)} className="flex-1">
                    <QrCode className="size-3.5" aria-hidden="true" />
                    Library pass
                  </Button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="animate-fade-in overflow-hidden rounded-xl border border-line bg-surface">
            <Table className="min-w-[820px]">
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">
                    <input
                      type="checkbox"
                      checked={allVisiblePicked}
                      onChange={toggleVisible}
                      aria-label="Select all members on this page for QR printing"
                      className="size-4 cursor-pointer accent-[hsl(var(--accent))]"
                    />
                  </TableHead>
                  <TableHead>Member</TableHead>
                  <TableHead>Patron code</TableHead>
                  <TableHead>Contact</TableHead>
                  <TableHead>Borrowing</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((p) => (
                  <TableRow key={p.code} className="group">
                    <TableCell className="w-10">
                      <input
                        type="checkbox"
                        checked={picked.includes(p.code)}
                        onChange={() => togglePick(p.code)}
                        aria-label={`Select ${p.name} for QR printing`}
                        className="size-4 cursor-pointer accent-[hsl(var(--accent))]"
                      />
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <Avatar patron={p} />
                        <div className="min-w-0 max-w-[220px]">
                          <p className="truncate font-display text-sm font-semibold text-ink transition-colors group-hover:text-accent-ink">
                            {p.name}
                          </p>
                          <p className="truncate text-xs text-ink-muted">{p.role || 'General patron'}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <span className="rounded-md border border-line bg-surface-subtle px-2 py-1 font-sans text-xs font-semibold text-ink">
                        {p.code}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span className="block text-xs text-ink-muted">{p.contact || 'No contact on file'}</span>
                      {p.contact2 && <span className="block text-xs text-ink-muted">{p.contact2}</span>}
                      {p.email && <span className="block max-w-[200px] truncate text-xs text-ink-muted">{p.email}</span>}
                    </TableCell>
                    <TableCell>
                      <span className="text-xs font-semibold tabular-nums text-ink">
                        {activeByPatron[p.code] || 0}
                        {BORROW_LIMIT_ENABLED && ` / ${BORROW_LIMIT}`}
                      </span>
                      <span className="block text-xs text-ink-muted">titles on loan</span>
                    </TableCell>
                    <TableCell>
                      {isActive(p) ? <Badge variant="success">Active</Badge> : <Badge variant="neutral">Disabled</Badge>}
                    </TableCell>
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label={`Actions for ${p.name}`}
                            className="size-8 text-ink-muted hover:text-ink"
                          >
                            <MoreVertical className="size-4" aria-hidden="true" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent>
                          <DropdownMenuItem onSelect={() => navigate(`/patrons/${encodeURIComponent(p.code)}`)}>
                            <User className="size-3.5" aria-hidden="true" />
                            View
                          </DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => setPassPatron(p)}>
                            <QrCode className="size-3.5" aria-hidden="true" />
                            Library pass
                          </DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => navigate(`/patrons/${encodeURIComponent(p.code)}/edit`)}>
                            <Pencil className="size-3.5" aria-hidden="true" />
                            Edit
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onSelect={() => setToggleTarget(p)}
                            className={isActive(p) ? 'text-destructive-ink data-[highlighted]:bg-destructive/[0.12] data-[highlighted]:text-destructive-ink' : undefined}
                          >
                            {isActive(p) ? <UserX className="size-3.5" aria-hidden="true" /> : <UserCheck className="size-3.5" aria-hidden="true" />}
                            {isActive(p) ? 'Disable' : 'Enable'}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        <Pagination
          page={currentPage}
          totalPages={totalPages}
          onPageChange={setPage}
          ariaLabel="Patrons directory pagination"
        />
        </>
      ) : (
        <Panel padding="sm">
          <EmptyState
            icon={Users}
            title="No members found"
            description="No registered patron matches the current search. Reset the search to see the full directory."
            actionText="Reset search"
            onAction={() => { setQ(''); setPage(1); }}
          />
        </Panel>
      )}

      <ConfirmDialog
        open={!!toggleTarget}
        title={toggleTarget && !isActive(toggleTarget) ? 'Enable this member?' : 'Disable this member?'}
        description={
          toggleTarget && (
            isActive(toggleTarget) ? (
              <>
                <span className="font-semibold text-ink">{toggleTarget.name}</span> ({toggleTarget.code}) will no longer be able to
                borrow books. Their record and borrowing history are kept, and you can enable them again at any time.
              </>
            ) : (
              <>
                <span className="font-semibold text-ink">{toggleTarget.name}</span> ({toggleTarget.code}) will be able to borrow books again.
              </>
            )
          )
        }
        confirmLabel={toggleTarget && !isActive(toggleTarget) ? 'Enable member' : 'Disable member'}
        destructive={!!toggleTarget && isActive(toggleTarget)}
        busy={toggling}
        onConfirm={confirmToggle}
        onClose={() => setToggleTarget(null)}
      />

      {/* Printable sheet of several member QR codes */}
      <Dialog open={batchOpen && pickedPatrons.length > 0} onClose={() => setBatchOpen(false)} className="max-w-3xl">
        <div className="space-y-4">
          <div className="border-b border-line pb-3 text-center print:hidden">
            <p className="text-xs font-medium text-accent-ink">Municipal Library Member Cards · ready to print</p>
            <p className="mt-1 text-xs text-ink-muted">
              {pickedPatrons.length} {pickedPatrons.length === 1 ? 'member' : 'members'} selected
            </p>
          </div>

          <div className="print-area custom-scrollbar grid max-h-[60vh] grid-cols-1 gap-4 overflow-y-auto sm:grid-cols-2">
            {pickedPatrons.map((p) => (
              <MemberCard key={p.code} patron={p} className="break-inside-avoid" />
            ))}
          </div>

          <div className="flex items-center justify-center gap-3 border-t border-line pt-3 print:hidden">
            <Button variant="outline" onClick={() => window.print()}>
              <Printer className="size-4" aria-hidden="true" />
              Print passes
            </Button>
            <Button onClick={() => setBatchOpen(false)}>Done</Button>
          </div>
        </div>
      </Dialog>

      {/* Printable Municipal Library Member Card — crisp white civic ID card with Sto. Tomas seal & QR */}
      <Dialog open={!!passPatron} onClose={() => setPassPatron(null)} className="max-w-lg">
        {passPatron && (
          <div className="max-h-[calc(100vh-5rem)] space-y-5 overflow-y-auto pr-1 print:max-h-none print:overflow-visible">
            <div className="flex items-start justify-between gap-3 border-b border-line pb-3 print:hidden">
              <div>
                <p className="text-xs font-medium text-accent-ink">Municipal Library Member Card</p>
                <h2 className="font-display text-lg font-semibold text-ink">Ready to print</h2>
              </div>
              <Button
                size="icon"
                variant="ghost"
                onClick={() => setPassPatron(null)}
                aria-label="Close member card dialog"
                className="size-8 text-ink-muted"
              >
                <X className="size-4" aria-hidden="true" />
              </Button>
            </div>

            <MemberCard patron={passPatron} className="print-area mx-auto max-w-sm shadow-elevated" />

            <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-line pt-3 print:hidden">
              <Button variant="outline" onClick={() => window.print()}>
                <Printer className="size-4" aria-hidden="true" />
                Print pass
              </Button>
              <Button onClick={() => setPassPatron(null)}>Done</Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
