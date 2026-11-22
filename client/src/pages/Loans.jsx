import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Eye,
  History,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { api } from '../api.js';
import { cn } from '../lib/cn.js';
import { Cover, hue, initials } from '../cover.jsx';
import { Badge } from '../components/ui/badge.jsx';
import { Button } from '../components/ui/button.jsx';
import { Dialog } from '../components/ui/dialog.jsx';
import { Input } from '../components/ui/input.jsx';
import { EmptyState } from '../components/ui/empty-state.jsx';
import { Skeleton, SkeletonCover } from '../components/ui/skeleton.jsx';
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '../components/ui/table.jsx';

const TABS = [
  { key: '', label: 'All loans' },
  { key: 'active', label: 'Active' },
  { key: 'overdue', label: 'Overdue' },
  { key: 'returned', label: 'Returned' },
];

const fmt = (d) => (d ? new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '—');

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
  if (diffDays === 0) return { text: 'Due today', variant: 'warning', status: 'Due Today' };
  if (diffDays <= 3) return { text: `Due in ${diffDays} day${diffDays === 1 ? '' : 's'}`, variant: 'warning', status: 'Borrowed' };
  return { text: `Due in ${diffDays} days`, variant: 'neutral', status: 'Borrowed' };
}

const chipTone = {
  destructive: 'border-destructive/30 bg-destructive/10 text-destructive',
  warning: 'border-warning/30 bg-warning/10 text-warning',
  success: 'border-success/30 bg-success/10 text-success',
  neutral: 'border-line bg-canvas text-muted-foreground',
};

/* Flat genre-coloured spine for titles without an uploaded cover. */
function SpineCover({ title, genre, src, size = 'sm' }) {
  if (src) return <Cover title={title} size={size} src={src} />;
  const h = hue(genre || title);
  const dims = { sm: 'h-11 w-8 text-[10px]', md: 'h-20 w-14 text-sm' }[size] || 'h-11 w-8 text-[10px]';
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
  return <section className={cn('min-w-0 rounded-md border border-line bg-surface p-5 shadow-card sm:p-6', className)}>{children}</section>;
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
                <Skeleton className="size-8 rounded-sm" />
                <div className="space-y-1.5">
                  <Skeleton className="h-4 w-28 rounded-sm" />
                  <Skeleton className="h-3 w-16 rounded-sm" />
                </div>
              </div>
            </TableCell>
            <TableCell>
              <div className="flex items-center gap-3">
                <SkeletonCover size="sm" />
                <div className="space-y-1.5">
                  <Skeleton className="h-4 w-40 rounded-sm" />
                  <Skeleton className="h-3 w-20 rounded-sm" />
                </div>
              </div>
            </TableCell>
            <TableCell><Skeleton className="h-4 w-24 rounded-sm" /></TableCell>
            <TableCell>
              <div className="space-y-1.5">
                <Skeleton className="h-4 w-24 rounded-sm" />
                <Skeleton className="h-5 w-24 rounded-full" />
              </div>
            </TableCell>
            <TableCell><Skeleton className="h-5 w-20 rounded-full" /></TableCell>
            <TableCell className="text-right"><Skeleton className="ml-auto h-8 w-24 rounded-sm" /></TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export default function Loans() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [f, setF] = useState('');
  const [q, setQ] = useState('');
  const [counts, setCounts] = useState({ all: 0, active: 0, overdue: 0, returned: 0 });
  const [actionBusy, setActionBusy] = useState(null);
  const [notice, setNotice] = useState(null);
  const [detailLoan, setDetailLoan] = useState(null);
  const [patronMap, setPatronMap] = useState({});
  const nameFor = (l) => l?.patronName || patronMap[l?.patronCode] || l?.patronCode;

  const fetchLoans = (status) => {
    let url = '/api/loans';
    if (status === 'active') url = '/api/loans?status=active';
    else if (status === 'overdue') url = '/api/loans?status=overdue';

    return api(url)
      .then((d) => {
        if (Array.isArray(d)) {
          setRows(status === 'returned' ? d.filter((l) => Boolean(l.returnAt)) : d);
        }
        setF(status);
      })
      .catch(() => {});
  };

  const load = (status) => {
    setLoading(true);
    fetchLoans(status).finally(() => setLoading(false));
  };

  const refreshCounts = () => {
    Promise.all([
      api('/api/loans'),
      api('/api/loans?status=active'),
      api('/api/loans?status=overdue'),
    ])
      .then(([all, active, od]) => {
        const allList = Array.isArray(all) ? all : [];
        const activeList = Array.isArray(active) ? active : [];
        const odList = Array.isArray(od) ? od : [];
        setCounts({
          all: allList.length,
          active: activeList.length,
          overdue: odList.length,
          returned: allList.filter((l) => Boolean(l.returnAt)).length,
        });
      })
      .catch(() => {});
  };

  useEffect(() => {
    fetchLoans('').finally(() => setLoading(false));
    refreshCounts();
    api('/api/patrons').then((d) => {
      if (Array.isArray(d)) setPatronMap(Object.fromEntries(d.map((p) => [p.code, p.name])));
    }).catch(() => {});
  }, []);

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
      setNotice({ ok: true, text: `Checked in ${loan.title || loan.copyCode}.` });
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
    load(status);
  };

  const list = rows.filter((l) => {
    const searchString = `${l.patronCode || ''} ${l.patronName || ''} ${l.title || ''} ${l.copyCode || ''}`.toLowerCase();
    return searchString.includes(q.toLowerCase());
  });

  return (
    <div className="space-y-6 text-ink">
      {/* Masthead — the page's single serif moment. */}
      <header className="rounded-md border border-line bg-surface p-5 shadow-card sm:p-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-accent">Circulation activity &amp; tracking</p>
        <h1 className="mt-1.5 font-serif text-3xl font-semibold leading-tight tracking-tight text-ink sm:text-[2rem]">Borrowing activity log</h1>
        <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-muted-foreground">
          Monitor circulation records, watch approaching due dates, and check in returned copies in one click.
        </p>
      </header>

      {/* Status tabs with live counts + search. */}
      <Panel className="space-y-4 p-4 sm:p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1 rounded-sm border border-line bg-canvas p-1" role="tablist" aria-label="Loan status">
            {TABS.map((tab) => {
              const active = f === tab.key;
              return (
                <button
                  key={tab.key || 'all'}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => switchTab(tab.key)}
                  className={cn(
                    'rounded-sm px-2.5 py-1.5 text-xs font-medium transition-colors active:scale-[0.98]',
                    active
                      ? tab.key === 'overdue'
                        ? 'bg-surface text-destructive shadow-xs'
                        : tab.key === 'returned'
                        ? 'bg-surface text-success shadow-xs'
                        : 'bg-surface text-accent shadow-xs'
                      : 'text-muted-foreground hover:text-ink'
                  )}
                >
                  {tab.label} ({counts[tab.key || 'all'] || 0})
                </button>
              );
            })}
          </div>
          <div className="relative w-full lg:max-w-sm">
            <Input placeholder="Search patron, title, or barcode…" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" />
            <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" />
            {q && (
              <button type="button" onClick={() => setQ('')} aria-label="Clear search" className="absolute right-2.5 top-2.5 text-muted-foreground transition-colors hover:text-accent">
                <X className="size-4" />
              </button>
            )}
          </div>
        </div>
      </Panel>

      {notice && (
        <div
          role="status"
          className={cn(
            'flex items-center gap-2 rounded-sm border px-3 py-2 text-xs',
            notice.ok ? 'border-success/30 bg-success/10 text-success' : 'border-destructive/30 bg-destructive/10 text-destructive'
          )}
        >
          {notice.ok ? <CheckCircle2 className="size-4" /> : <AlertCircle className="size-4" />}
          {notice.text}
        </div>
      )}

      {/* Circulation table */}
      <div className="animate-fade-in overflow-hidden rounded-md border border-line bg-surface shadow-card">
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
              {list.map((l) => {
                const dueInfo = getDueInfo(l.dueAt, l.returnAt);
                return (
                  <TableRow key={l.id} className="group">
                    <TableCell>
                      <div className="flex items-center gap-2.5">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-sm border border-line bg-accent-soft font-mono text-[11px] font-bold text-accent">
                          {(l.patronCode || 'P').slice(-2)}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-ink">{nameFor(l)}</p>
                          <p className="font-mono text-[11px] text-muted-foreground">{l.patronCode}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <SpineCover title={l.title} genre={l.genre} />
                        <div className="min-w-0 max-w-[260px]">
                          <p className="truncate text-sm font-semibold text-ink transition-colors group-hover:text-accent" title={l.title || l.copyCode}>{l.title || l.copyCode}</p>
                          <p className="font-mono text-xs text-muted-foreground">{l.copyCode}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{fmt(l.checkoutAt)}</TableCell>
                    <TableCell>
                      <div className="space-y-1">
                        <p className="flex items-center gap-1 whitespace-nowrap text-xs font-medium text-ink">
                          <Clock className="size-3 text-muted-foreground" /> {fmt(l.dueAt)}
                        </p>
                        <span className={cn('inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap', chipTone[dueInfo.variant] || chipTone.neutral)}>
                          {dueInfo.text}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={dueInfo.variant === 'destructive' ? 'destructive' : dueInfo.variant === 'success' ? 'success' : 'warning'} statusDot>
                        {dueInfo.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button size="sm" variant="ghost" onClick={() => setDetailLoan(l)} aria-label={`Details for ${l.title || l.copyCode}`}>
                          <Eye className="size-3.5 text-accent" />
                          <span className="sr-only">Details</span>
                        </Button>
                        {!l.returnAt && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={actionBusy === l.id}
                            onClick={() => handleReturn(l)}
                            aria-label={`One-click check-in for ${l.title || l.copyCode}`}
                            title="One-click check-in"
                          >
                            <RotateCcw className="size-3.5 text-accent" />
                            {actionBusy === l.id ? 'Checking in…' : 'Check in'}
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        ) : (
          <div className="p-4 sm:p-6">
            <EmptyState
              icon={History}
              title="No circulation records found"
              description="No loans match the selected status tab or search. Reset the filters to see the full activity log."
              actionText="Reset filters"
              onAction={() => { switchTab(''); setQ(''); }}
            />
          </div>
        )}
      </div>

      {/* Loan details */}
      <Dialog open={!!detailLoan} onClose={() => setDetailLoan(null)}>
        {detailLoan && (
          <div className="max-h-[calc(100vh-5rem)] space-y-4 overflow-y-auto pr-1">
            <div className="border-b border-line pb-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-accent">Circulation details</p>
              <h2 className="mt-1 text-sm font-bold text-ink">Borrowed book, borrower, and loan dates</h2>
            </div>
            <div className="flex items-center gap-3">
              <SpineCover title={detailLoan.title} genre={detailLoan.genre} size="md" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-ink">{detailLoan.title || detailLoan.copyCode}</p>
                <p className="font-mono text-xs text-muted-foreground">{detailLoan.copyCode}</p>
              </div>
              <Badge variant={detailLoan.returnAt ? 'success' : getDueInfo(detailLoan.dueAt).variant === 'destructive' ? 'destructive' : 'warning'} statusDot>
                {detailLoan.returnAt ? 'Returned' : getDueInfo(detailLoan.dueAt).status}
              </Badge>
            </div>
            <dl className="grid grid-cols-[110px_1fr] gap-x-3 gap-y-2 rounded-sm border border-line bg-canvas p-4 text-xs sm:grid-cols-[130px_1fr]">
              <dt className="text-muted-foreground">Borrower</dt><dd className="font-semibold text-ink">{nameFor(detailLoan)}</dd>
              <dt className="text-muted-foreground">Borrowed</dt><dd className="text-ink">{fmt(detailLoan.checkoutAt)}</dd>
              <dt className="text-muted-foreground">Due</dt><dd className="text-ink">{fmt(detailLoan.dueAt)}</dd>
              <dt className="text-muted-foreground">Timeline</dt>
              <dd>
                <span className={cn('inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold', chipTone[getDueInfo(detailLoan.dueAt, detailLoan.returnAt).variant])}>
                  {getDueInfo(detailLoan.dueAt, detailLoan.returnAt).text}
                </span>
              </dd>
              <dt className="text-muted-foreground">Returned</dt><dd className="text-ink">{detailLoan.returnAt ? fmt(detailLoan.returnAt) : 'Not yet returned'}</dd>
            </dl>
            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-3">
              {!detailLoan.returnAt && (
                <Button
                  variant="outline"
                  disabled={actionBusy === detailLoan.id}
                  onClick={() => { handleReturn(detailLoan); setDetailLoan(null); }}
                  aria-label="One-click check-in"
                >
                  <RotateCcw className="size-4 text-accent" /> Check in
                </Button>
              )}
              <Button variant="outline" onClick={() => setDetailLoan(null)}>Close</Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
