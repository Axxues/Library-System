import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Eye,
  History,
  MoreVertical,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { api } from '../api.js';
import { cn } from '../lib/cn.js';
import { useMedia } from '../lib/media.js';
import { Avatar } from '../components/ui/avatar.jsx';
import { withBusyRetry } from '../lib/busy-retry.js';
import { Badge } from '../components/ui/badge.jsx';
import { BusyBanner } from '../components/ui/busy-banner.jsx';
import { SpineCover } from '../components/ui/book-cover.jsx';
import { Button } from '../components/ui/button.jsx';
import { Dialog } from '../components/ui/dialog.jsx';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../components/ui/dropdown-menu.jsx';
import { EmptyState } from '../components/ui/empty-state.jsx';
import { Input } from '../components/ui/input.jsx';
import { PageHeader } from '../components/ui/page-header.jsx';
import { Pagination } from '../components/ui/pagination.jsx';
import { Panel } from '../components/ui/panel.jsx';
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

const TABS = [
  { key: '', label: 'All loans' },
  { key: 'active', label: 'Active' },
  { key: 'overdue', label: 'Overdue' },
  { key: 'returned', label: 'Returned' },
];

const fmt = (d) =>
  d
    ? new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
    : '—';

function getDueInfo(dueAt, returnAt) {
  if (returnAt) {
    return { text: `Returned ${fmt(returnAt)}`, variant: 'success', status: 'Returned' };
  }
  if (!dueAt) return { text: '—', variant: 'neutral', status: 'Borrowed' };

  const now = new Date();
  const due = new Date(dueAt);
  const diffDays = Math.ceil((due - now) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    const daysLate = Math.abs(diffDays);
    return { text: `${daysLate} day${daysLate === 1 ? '' : 's'} overdue`, variant: 'destructive', status: 'Overdue' };
  }
  if (diffDays === 0) return { text: 'Due today', variant: 'warning', status: 'Due today' };
  if (diffDays <= 3) return { text: `Due in ${diffDays} day${diffDays === 1 ? '' : 's'}`, variant: 'warning', status: 'Borrowed' };
  return { text: `Due in ${diffDays} days`, variant: 'neutral', status: 'Borrowed' };
}

const chipTone = {
  destructive: 'border-destructive/25 bg-destructive/[0.12] text-destructive-ink',
  warning: 'border-warning/25 bg-warning/[0.12] text-warning-ink',
  success: 'border-success/25 bg-success/[0.12] text-success-ink',
  neutral: 'border-line bg-surface-subtle text-ink-muted',
};

function statusBadgeVariant(variant) {
  if (variant === 'destructive') return 'destructive';
  if (variant === 'success') return 'success';
  if (variant === 'warning') return 'warning';
  return 'info';
}

function LoansTableSkeleton() {
  return (
    <Table className="min-w-[960px]" aria-busy="true" aria-label="Loading circulation records">
      <TableHeader>
        <TableRow>
          <TableHead>Borrower</TableHead>
          <TableHead>Book &amp; copy</TableHead>
          <TableHead>Checked out</TableHead>
          <TableHead>Due date</TableHead>
          <TableHead>Status</TableHead>
          <TableHead className="text-right">Action</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {Array.from({ length: 6 }).map((_, i) => (
          <TableRow key={i}>
            <TableCell>
              <div className="flex items-center gap-2.5">
                <Skeleton className="size-8 rounded-md" />
                <div className="space-y-1.5">
                  <Skeleton className="h-4 w-28" />
                  <Skeleton className="h-3 w-16" />
                </div>
              </div>
            </TableCell>
            <TableCell>
              <div className="flex items-center gap-3">
                <SkeletonCover size="sm" />
                <div className="space-y-1.5">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="h-3 w-20" />
                </div>
              </div>
            </TableCell>
            <TableCell><Skeleton className="h-4 w-24" /></TableCell>
            <TableCell>
              <div className="space-y-1.5">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-5 w-24 rounded-full" />
              </div>
            </TableCell>
            <TableCell><Skeleton className="h-5 w-20 rounded-full" /></TableCell>
            <TableCell className="text-right"><Skeleton className="ml-auto h-8 w-24 rounded-md" /></TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

const PAGE_SIZE = 100;
const LIST_PAGE_SIZE = 10;

export default function Loans() {
  const { coverFor, avatarFor } = useMedia();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [page, setPage] = useState(1);
  const [f, setF] = useState('');
  const [q, setQ] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [counts, setCounts] = useState(null);
  const [dataState, setDataState] = useState(null); // null | 'retrying' | 'failed'
  const [actionBusy, setActionBusy] = useState(null);
  const toast = useToast();
  const [notice, setNotice] = useState(null);
  const [detailLoan, setDetailLoan] = useState(null);
  const [confirmLoan, setConfirmLoan] = useState(null);
  const [patronMap, setPatronMap] = useState({});
  const nameFor = (l) => l?.patronName || patronMap[l?.patronCode] || l?.patronCode;

  // One page at a time, filtered and searched by the server so results are complete at any size.
  const fetchLoans = (status, search, offset = 0) => {
    const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(offset) });
    if (status) params.set('status', status);
    if (search) params.set('q', search);
    return withBusyRetry(() => api(`/api/loans?${params}`), { onBusy: () => setDataState('retrying') })
      .then((d) => {
        const page = Array.isArray(d) ? d : [];
        setRows((prev) => (offset === 0 ? page : [...prev, ...page]));
        setHasMore(page.length === PAGE_SIZE);
        setF(status);
        setDataState(null);
      })
      .catch(() => setDataState('failed'));
  };

  const load = (status, search = debouncedQ) => {
    setLoading(true);
    return fetchLoans(status, search).finally(() => setLoading(false));
  };

  const loadMore = () => {
    setLoadingMore(true);
    fetchLoans(f, debouncedQ, rows.length).finally(() => setLoadingMore(false));
  };

  const refreshCounts = () => {
    withBusyRetry(() => api('/api/loans/summary'))
      .then(setCounts)
      .catch(() => {});
  };

  useEffect(() => {
    fetchLoans('', '').finally(() => setLoading(false));
    refreshCounts();
    api('/api/patrons')
      .then((d) => {
        if (Array.isArray(d)) setPatronMap(Object.fromEntries(d.map((p) => [p.code, p.name])));
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);

  const firstSearch = useRef(true);
  useEffect(() => {
    if (firstSearch.current) {
      firstSearch.current = false;
      return;
    }
    setPage(1);
    load(f, debouncedQ);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedQ]);
  // One-click check-in: the button closes the loan immediately, then the tab counts refresh.
  const handleReturn = async (loan) => {
    if (!loan.patronCode || !loan.copyCode) return;
    setActionBusy(loan.id);
    setNotice(null);
    try {
      await api('/api/circulation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ patronCode: loan.patronCode, copyCode: loan.copyCode, action: 'return' }),
      });
      toast.success(`Checked in ${loan.title || loan.copyCode} successfully.`);
      load(f);
      refreshCounts();
    } catch (err) {
      setNotice({
        ok: false,
        text: err.message === 'unreachable' ? 'Cannot reach the server at localhost:4000.' : (err.message || 'Could not check in this copy.'),
      });
    } finally {
      setActionBusy(null);
    }
  };

  const switchTab = (status) => {
    setNotice(null);
    setPage(1);
    load(status);
  };

  const list = rows;
  const totalPages = Math.max(1, Math.ceil(list.length / LIST_PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const visibleRows = list.slice((currentPage - 1) * LIST_PAGE_SIZE, currentPage * LIST_PAGE_SIZE);

  // Rows arrive from the server in chunks; fetch the next chunk as the reader nears the end.
  useEffect(() => {
    if (hasMore && !loading && !loadingMore && currentPage >= totalPages - 1) loadMore();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasMore, loading, loadingMore, currentPage, totalPages]);

  return (
    <div className="space-y-6 text-ink">
      <PageHeader
        context="Circulation activity & tracking"
        title="Borrowing activity log"
        description="Monitor circulation records, watch approaching due dates, and check in returned copies in one click."
        badge={<Badge variant="neutral"><span className="tabular-nums">{counts ? counts.all : '\u2014'}</span> records</Badge>}
      />

      {/* Unified toolbar: segmented filter pill tabs with live counts + search */}
      <Panel padding="sm">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            className="flex flex-wrap items-center gap-1 rounded-lg border border-line bg-surface-subtle p-1"
            role="tablist"
            aria-label="Loan status"
          >
            {TABS.map((tab) => {
              const active = f === tab.key;
              const count = counts ? counts[tab.key || 'all'] : '\u2014';
              return (
                <button
                  key={tab.key || 'all'}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => switchTab(tab.key)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors outline-none active:scale-[0.98] focus-visible:ring-[3px] focus-visible:ring-accent/25',
                    active
                      ? tab.key === 'overdue'
                        ? 'bg-surface text-destructive-ink shadow-xs'
                        : tab.key === 'returned'
                        ? 'bg-surface text-success-ink shadow-xs'
                        : 'bg-surface text-accent-ink shadow-xs'
                      : 'text-ink-muted hover:text-ink'
                  )}
                >
                  <span>{tab.label}</span>
                  <span
                    className={cn(
                      'rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums leading-none',
                      active ? 'bg-surface-subtle text-ink' : 'bg-surface/70 text-ink-muted'
                    )}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:max-w-sm">
            <Input
              placeholder="Search patron, title, or barcode…"
              aria-label="Search loans by patron, title, or barcode"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="pl-9 pr-9"
            />
            <Search className="pointer-events-none absolute left-3 top-3 size-4 text-ink-muted" aria-hidden="true" />
            {q && (
              <button
                type="button"
                onClick={() => setQ('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-2.5 rounded-md p-0.5 text-ink-muted transition-colors hover:text-accent-ink outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </Panel>

      {notice && (
        <div
          role="status"
          className={cn(
            'flex items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs font-medium',
            notice.ok
              ? 'border-success/25 bg-success/[0.12] text-success-ink'
              : 'border-destructive/25 bg-destructive/[0.12] text-destructive-ink'
          )}
        >
          {notice.ok ? (
            <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
          ) : (
            <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      <BusyBanner state={dataState} onRetry={() => { load(f); refreshCounts(); }} />

      {/* Full-width hairline ledger table */}
      <div className="animate-fade-in overflow-hidden rounded-xl border border-line bg-surface">
        {loading ? (
          <LoansTableSkeleton />
        ) : list.length > 0 ? (
          <Table className="min-w-[960px]">
            <TableHeader>
              <TableRow>
                <TableHead>Borrower</TableHead>
                <TableHead>Book &amp; copy</TableHead>
                <TableHead>Checked out</TableHead>
                <TableHead>Due date</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibleRows.map((l) => {
                const dueInfo = getDueInfo(l.dueAt, l.returnAt);
                return (
                  <TableRow key={l.id} className="group">
                    <TableCell>
                      <div className="flex items-center gap-2.5">
                        <Avatar
                          src={avatarFor(l.patronCode)}
                          label={(l.patronCode || 'P').slice(-2)}
                          className="size-8 rounded-md border border-line bg-accent-soft font-sans text-xs font-semibold text-accent-ink"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-ink">{nameFor(l)}</p>
                          <p className="font-sans text-[11px] text-ink-muted">{l.patronCode}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <SpineCover title={l.title} genre={l.genre} src={coverFor(l)} size="sm" />
                        <div className="min-w-0 max-w-[260px]">
                          <p
                            className="truncate text-sm font-semibold text-ink transition-colors group-hover:text-accent-ink"
                            title={l.title || l.copyCode}
                          >
                            {l.title || l.copyCode}
                          </p>
                          <p className="font-sans text-xs text-ink-muted">{l.copyCode}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs tabular-nums text-ink-muted">
                      {fmt(l.checkoutAt)}
                    </TableCell>
                    <TableCell>
                      <div className="space-y-1">
                        <p className="flex items-center gap-1.5 whitespace-nowrap text-xs font-medium tabular-nums text-ink">
                          <Clock className="size-3 text-ink-muted" aria-hidden="true" />
                          <span>{fmt(l.dueAt)}</span>
                        </p>
                        <span
                          className={cn(
                            'inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium tabular-nums',
                            chipTone[dueInfo.variant] || chipTone.neutral
                          )}
                        >
                          {dueInfo.text}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={statusBadgeVariant(dueInfo.variant)}>
                        {dueInfo.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label={`Actions for ${l.title || l.copyCode}`}
                            className="size-8 text-ink-muted hover:text-ink"
                          >
                            <MoreVertical className="size-4" aria-hidden="true" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent>
                          <DropdownMenuItem onSelect={() => setDetailLoan(l)}>
                            <Eye className="size-3.5" aria-hidden="true" />
                            View details
                          </DropdownMenuItem>
                          {!l.returnAt && (
                            <DropdownMenuItem
                              className="text-accent-ink"
                              disabled={actionBusy === l.id}
                              onSelect={() => setConfirmLoan(l)}
                            >
                              <RotateCcw className="size-3.5" aria-hidden="true" />
                              {actionBusy === l.id ? 'Checking in…' : 'Check in'}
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
        ) : dataState ? (
          <div className="p-6 text-center text-xs text-ink-muted">Records are not available right now.</div>
        ) : (
          <div className="p-4 sm:p-6">
            <EmptyState
              icon={History}
              title="No circulation records found"
              description="No loans match the selected status tab or search. Reset the filters to see the full activity log."
              actionText="Reset filters"
              onAction={() => {
                switchTab('');
                setQ('');
              }}
            />
          </div>
        )}
      </div>

      {!loading && list.length > 0 && (
        <Pagination
          page={currentPage}
          totalPages={totalPages}
          onPageChange={setPage}
          ariaLabel="Circulation activity pagination"
        />
      )}

      {/* Check-in confirmation */}
      <Dialog open={!!confirmLoan} onClose={() => !actionBusy && setConfirmLoan(null)} className="max-w-md">
        {confirmLoan && (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <h2 className="font-display text-base font-semibold text-ink">Check in this book?</h2>
              <p className="text-sm text-ink-muted">
                <span className="font-semibold text-ink">{confirmLoan.title || confirmLoan.copyCode}</span>{' '}
                <span className="font-sans">({confirmLoan.copyCode})</span> borrowed by{' '}
                <span className="font-semibold text-ink">{nameFor(confirmLoan)}</span> will be marked as returned.
              </p>
            </div>
            <div className="flex justify-end gap-2.5 border-t border-line pt-4">
              <Button variant="outline" disabled={!!actionBusy} onClick={() => setConfirmLoan(null)}>
                Cancel
              </Button>
              <Button
                disabled={!!actionBusy}
                onClick={async () => {
                  await handleReturn(confirmLoan);
                  setConfirmLoan(null);
                }}
              >
                <RotateCcw className="size-4" aria-hidden="true" />
                {actionBusy ? 'Checking in…' : 'Confirm check-in'}
              </Button>
            </div>
          </div>
        )}
      </Dialog>

      {/* Loan Detail Dialog */}
      <Dialog open={!!detailLoan} onClose={() => setDetailLoan(null)}>
        {detailLoan && (() => {
          const detailDue = getDueInfo(detailLoan.dueAt, detailLoan.returnAt);
          return (
            <div className="max-h-[calc(100vh-5rem)] space-y-4 overflow-y-auto pr-1">
              <div className="border-b border-line pb-3">
                <p className="text-xs font-medium text-accent-ink">Circulation details</p>
                <h2 className="mt-1 font-display text-base font-semibold tracking-tight text-ink">
                  Borrowed book, borrower, and loan dates
                </h2>
              </div>

              <div className="flex items-center gap-3">
                <SpineCover title={detailLoan.title} genre={detailLoan.genre} src={coverFor(detailLoan)} size="md" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{detailLoan.title || detailLoan.copyCode}</p>
                  <p className="font-sans text-xs text-ink-muted">{detailLoan.copyCode}</p>
                </div>
                <Badge variant={statusBadgeVariant(detailDue.variant)} statusDot>
                  {detailDue.status}
                </Badge>
              </div>

              <dl className="grid grid-cols-[110px_1fr] gap-x-3 gap-y-2.5 rounded-lg border border-line bg-surface-subtle/50 p-4 text-xs sm:grid-cols-[130px_1fr]">
                <dt className="text-ink-muted">Borrower</dt>
                <dd className="font-semibold text-ink">
                  {nameFor(detailLoan)}
                  {detailLoan.patronCode && (
                    <span className="ml-2 font-sans font-normal text-ink-muted">{detailLoan.patronCode}</span>
                  )}
                </dd>
                <dt className="text-ink-muted">Checked out</dt>
                <dd className="tabular-nums text-ink">{fmt(detailLoan.checkoutAt)}</dd>
                <dt className="text-ink-muted">Due date</dt>
                <dd className="tabular-nums text-ink">{fmt(detailLoan.dueAt)}</dd>
                <dt className="text-ink-muted">Timeline</dt>
                <dd>
                  <span
                    className={cn(
                      'inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium tabular-nums',
                      chipTone[detailDue.variant]
                    )}
                  >
                    {detailDue.text}
                  </span>
                </dd>
                <dt className="text-ink-muted">Returned</dt>
                <dd className="tabular-nums text-ink">
                  {detailLoan.returnAt ? fmt(detailLoan.returnAt) : 'Not yet returned'}
                </dd>
              </dl>

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-3">
                {!detailLoan.returnAt && (
                  <Button
                    variant="outline"
                    disabled={actionBusy === detailLoan.id}
                    onClick={() => {
                      setConfirmLoan(detailLoan);
                      setDetailLoan(null);
                    }}
                    aria-label="Check in"
                  >
                    <RotateCcw className="size-4 text-accent-ink" aria-hidden="true" />
                    Check in
                  </Button>
                )}
                <Button variant="outline" onClick={() => setDetailLoan(null)}>
                  Close
                </Button>
              </div>
            </div>
          );
        })()}
      </Dialog>
    </div>
  );
}
