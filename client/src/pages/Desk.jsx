import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Flame,
  QrCode,
  RotateCcw,
  TrendingUp,
  X,
} from 'lucide-react';
import { api } from '../api.js';
import { cn } from '../lib/cn.js';
import { Badge } from '../components/ui/badge.jsx';
import { SpineCover } from '../components/ui/book-cover.jsx';
import { Button } from '../components/ui/button.jsx';
import { EmptyState } from '../components/ui/empty-state.jsx';
import { MetricCard } from '../components/ui/metric-card.jsx';
import { PageHeader } from '../components/ui/page-header.jsx';
import { Panel, PanelHeader } from '../components/ui/panel.jsx';
import { Skeleton, SkeletonCircle, SkeletonCover } from '../components/ui/skeleton.jsx';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table.jsx';

const fmt = (d) =>
  d
    ? new Date(d).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : '—';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function last8() {
  const out = [];
  const now = new Date();
  for (let i = 7; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    out.push({ key: `${d.getFullYear()}-${d.getMonth()}`, label: MONTHS[d.getMonth()] });
  }
  return out;
}

function DeskSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading circulation desk data">
      <div className="grid divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="space-y-4 p-5">
            <div className="flex items-center justify-between">
              <Skeleton className="h-3.5 w-28" />
              <SkeletonCircle size="md" />
            </div>
            <div className="space-y-2">
              <Skeleton className="h-8 w-20" />
              <Skeleton className="h-3 w-36" />
            </div>
            <Skeleton className="h-1.5 w-full rounded-full" />
          </div>
        ))}
      </div>

      <Panel className="space-y-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="space-y-2">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-3 w-64" />
          </div>
          <Skeleton className="h-7 w-32 rounded-full" />
        </div>
        <div className="grid grid-cols-8 items-end gap-3 border-t border-line pt-5">
          {[35, 60, 45, 80, 50, 95, 70, 85].map((h, i) => (
            <div key={i} className="flex h-40 flex-col items-center justify-end gap-2">
              <Skeleton className="w-full max-w-[44px] rounded-t-sm" style={{ height: `${h}%` }} />
              <Skeleton className="h-3 w-8" />
            </div>
          ))}
        </div>
      </Panel>

      <div className="grid items-start gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        <Panel className="space-y-4">
          <div className="flex items-center justify-between border-b border-line pb-3">
            <Skeleton className="h-5 w-44" />
            <Skeleton className="h-7 w-20 rounded-full" />
          </div>
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="flex items-center justify-between rounded-lg border border-line bg-surface-subtle/50 p-3"
            >
              <div className="flex items-center gap-3">
                <SkeletonCover size="sm" />
                <div className="space-y-1.5">
                  <Skeleton className="h-3.5 w-36" />
                  <Skeleton className="h-3 w-28" />
                </div>
              </div>
              <Skeleton className="h-6 w-16 rounded-full" />
            </div>
          ))}
        </Panel>

        <div className="space-y-6">
          <Panel className="space-y-4">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-6 w-16 rounded-full" />
            </div>
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="flex items-center justify-between rounded-lg border border-line bg-surface-subtle/50 p-3"
              >
                <div className="flex items-center gap-3">
                  <SkeletonCover size="sm" />
                  <div className="space-y-1.5">
                    <Skeleton className="h-3.5 w-32" />
                    <Skeleton className="h-3 w-20" />
                  </div>
                </div>
                <Skeleton className="h-7 w-20" />
              </div>
            ))}
          </Panel>
          <Panel className="space-y-4">
            <Skeleton className="h-5 w-40" />
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3 py-2">
                <SkeletonCircle size="sm" />
                <SkeletonCover size="sm" />
                <Skeleton className="h-3.5 flex-1" />
              </div>
            ))}
          </Panel>
        </div>
      </div>
    </div>
  );
}

export default function Desk() {
  const nav = useNavigate();
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [closing, setClosing] = useState(false);
  const [entered, setEntered] = useState(false);
  const closingRef = useRef(false);
  const closeTimerRef = useRef(null);
  const [stats, setStats] = useState({
    books: '—',
    active: '—',
    overdue: '—',
    copies: 0,
    avail: 0,
    odPatrons: 0,
  });
  const [recent, setRecent] = useState([]);
  const [trend, setTrend] = useState([]);
  const [insights, setInsights] = useState({ genre: '—', title: '—', reader: '—' });
  const [overdue, setOverdue] = useState([]);
  const [popular, setPopular] = useState([]);
  const [quickReturnBusy, setQuickReturnBusy] = useState(null);

  const fetchDashboardData = useCallback(() => {
    Promise.all([
      api('/api/catalog'),
      api('/api/loans?status=active'),
      api('/api/loans?status=overdue'),
      api('/api/loans'),
    ])
      .then(([cat, active, od, all]) => {
        const catalogRows = Array.isArray(cat) ? cat : [];
        const copies = catalogRows.length;
        const avail = catalogRows.filter((bb) => bb.status === 'Available').length;
        const titles = new Set(catalogRows.map((b) => b.id)).size;
        const odList = Array.isArray(od) ? od : [];
        const activeList = Array.isArray(active) ? active : [];
        const loans = Array.isArray(all) ? all : [];

        setStats({
          books: titles,
          active: activeList.length,
          overdue: odList.length,
          copies,
          avail,
          odPatrons: new Set(odList.map((l) => l.patronCode)).size,
        });

        setRecent(loans.slice(0, 6));

        const months = last8();
        const buckets = Object.fromEntries(months.map((m) => [m.key, 0]));
        const genreCount = {};
        const titleCount = {};
        const titleMeta = {};
        const readerCount = {};

        loans.forEach((l) => {
          const d = new Date(l.checkoutAt);
          const k = `${d.getFullYear()}-${d.getMonth()}`;
          if (k in buckets) buckets[k]++;
          if (l.genre) genreCount[l.genre] = (genreCount[l.genre] || 0) + 1;
          if (l.title) {
            titleCount[l.title] = (titleCount[l.title] || 0) + 1;
            if (!titleMeta[l.title]) {
              titleMeta[l.title] = { genre: l.genre, coverUrl: l.coverUrl };
            }
          }
          if (l.patronCode) readerCount[l.patronCode] = (readerCount[l.patronCode] || 0) + 1;
        });

        const top = (m) => Object.entries(m).sort((a, b) => b[1] - a[1])[0]?.[0] || '—';
        setTrend(months.map((m) => ({ ...m, n: buckets[m.key] })));
        setInsights({
          genre: top(genreCount),
          title: top(titleCount),
          reader: top(readerCount),
        });

        setOverdue(odList.slice(0, 4));
        setPopular(
          Object.entries(titleCount)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 3)
            .map(([title, n]) => ({
              title,
              n,
              genre: titleMeta[title]?.genre,
              coverUrl: titleMeta[title]?.coverUrl,
            }))
        );
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  const openDrawer = (key) => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    closingRef.current = false;
    setClosing(false);
    setEntered(false);
    setSelected(key);
  };

  const closeDrawer = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    setClosing(true);
    setEntered(false);
    closeTimerRef.current = setTimeout(() => {
      closeTimerRef.current = null;
      closingRef.current = false;
      setSelected(null);
      setClosing(false);
    }, 280);
  }, []);

  useEffect(
    () => () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    },
    []
  );

  useEffect(() => {
    if (!selected) return;
    const raf = requestAnimationFrame(() => requestAnimationFrame(() => setEntered(true)));
    const onKey = (e) => {
      if (e.key === 'Escape') closeDrawer();
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [selected, closeDrawer]);

  const handleQuickReturn = async (l) => {
    if (!l.patronCode || !l.copyCode) return;
    setQuickReturnBusy(l.id);
    try {
      await api('/api/circulation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          patronCode: l.patronCode,
          copyCode: l.copyCode,
          action: 'return',
        }),
      });
      setQuickReturnBusy(null);
      fetchDashboardData();
    } catch {
      setQuickReturnBusy(null);
    }
  };

  const rawMax = Math.max(0, ...trend.map((t) => t.n));
  const max = Math.max(1, rawMax);
  const peakMonth = rawMax > 0 ? trend.find((t) => t.n === rawMax)?.label || '—' : '—';
  const totalTrendCheckouts = trend.reduce((sum, t) => sum + t.n, 0);

  return (
    <div className="space-y-6 text-ink">
      <PageHeader
        context="Sto. Tomas Public Library · Daily brief"
        title="Circulation desk"
        description="Live overview of the collection, active loans, overdue items, and eight months of desk activity."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => nav('/catalog')}>
              <BookOpen className="size-4 text-accent-ink" aria-hidden="true" />
              Catalog
            </Button>
            <Button size="sm" onClick={() => nav('/scan')}>
              <QrCode className="size-4" aria-hidden="true" />
              Dual-QR Station
            </Button>
          </>
        }
      />

      {loading ? (
        <DeskSkeleton />
      ) : (
        <>
          {/* Unified 4-KPI ledger strip */}
          <div className="grid divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
            <MetricCard
              variant="strip"
              title="Catalog titles"
              value={stats.books}
              icon={BookOpen}
              iconColor="primary"
              subtitle={`${stats.avail ?? 0} of ${stats.copies ?? 0} copies on shelf`}
              progress={{
                percent: stats.copies > 0 ? (stats.avail / stats.copies) * 100 : 0,
                label: 'On-shelf ratio',
                colorClass: 'bg-accent',
              }}
              onClick={() => openDrawer('catalog')}
            />
            <MetricCard
              variant="strip"
              title="Active borrowings"
              value={stats.active}
              icon={ClipboardList}
              iconColor="emerald"
              subtitle={
                insights.title !== '—'
                  ? `Top borrowed: "${insights.title}"`
                  : 'No active loans currently'
              }
              trend={{ positive: true, text: 'Live circulation' }}
              onClick={() => openDrawer('active')}
            />
            <MetricCard
              variant="strip"
              title="Overdue attention"
              value={stats.overdue}
              icon={AlertTriangle}
              iconColor={stats.overdue > 0 ? 'rose' : 'amber'}
              subtitle={`${stats.odPatrons ?? 0} patron(s) past due`}
              trend={{
                positive: stats.overdue === 0,
                text: stats.overdue > 0 ? 'Requires action' : 'All clear',
              }}
              onClick={() => openDrawer('overdue')}
            />
            <MetricCard
              variant="strip"
              title="Circulation volume"
              value={totalTrendCheckouts}
              icon={Activity}
              iconColor="blue"
              subtitle={
                rawMax > 0
                  ? `Peak activity: ${peakMonth} (${rawMax} ${rawMax === 1 ? 'loan' : 'loans'})`
                  : 'No checkouts recorded yet'
              }
              trend={{ positive: true, text: '8-month velocity' }}
              onClick={() => openDrawer('volume')}
            />
          </div>

          {/* Eight-month circulation throughput */}
          <Panel>
            <PanelHeader
              icon={TrendingUp}
              title="Circulation throughput"
              subtitle="Monthly loan transactions recorded over the previous eight months"
              action={<Badge variant="neutral">{totalTrendCheckouts} checkouts recorded</Badge>}
            />

            <div className="mt-6 flex items-end gap-2 border-t border-line pt-5 sm:gap-4">
              {trend.map((t) => {
                const isPeak = rawMax > 0 && t.n === rawMax;
                const barHeight = t.n === 0 ? 3 : Math.max(14, Math.round((t.n / max) * 132));
                return (
                  <div
                    key={t.key}
                    className="group relative flex flex-1 flex-col items-center gap-2"
                    data-tip={`${t.label}: ${t.n} checkout${t.n === 1 ? '' : 's'}`}
                  >
                    <span className="text-[11px] font-semibold tabular-nums text-ink-muted transition-colors group-hover:text-accent-ink">
                      {t.n}
                    </span>
                    <div className="flex w-full items-end justify-center">
                      <div
                        className={cn(
                          'w-full max-w-[44px] rounded-t-md border-x border-t transition-all duration-500 ease-out',
                          isPeak
                            ? 'border-accent bg-accent'
                            : 'border-line bg-surface-subtle group-hover:border-accent/45 group-hover:bg-accent-soft'
                        )}
                        style={{ height: `${barHeight}px` }}
                      />
                    </div>
                    <span className="text-xs font-medium text-ink-muted transition-colors group-hover:text-ink">
                      {t.label}
                    </span>
                    {isPeak && (
                      <span className="text-[11px] font-semibold text-accent-ink">Peak</span>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="mt-5 grid gap-3 border-t border-line pt-4 text-xs sm:grid-cols-3">
              <div className="flex items-center justify-between gap-2 rounded-lg bg-surface-subtle/60 px-3 py-2">
                <span className="text-ink-muted">Leading genre</span>
                <span className="truncate font-semibold text-ink">{insights.genre}</span>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-lg bg-surface-subtle/60 px-3 py-2">
                <span className="text-ink-muted">Most borrowed</span>
                <span className="truncate font-semibold text-ink">{insights.title}</span>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-lg bg-surface-subtle/60 px-3 py-2">
                <span className="text-ink-muted">Top reader</span>
                <span className="truncate font-mono font-semibold text-ink">{insights.reader}</span>
              </div>
            </div>
          </Panel>

          {/* Operational workbench */}
          <div className="grid items-start gap-6 lg:grid-cols-[1.2fr_0.8fr]">
            <Panel className="space-y-4">
              <PanelHeader
                icon={Activity}
                title="Live circulation stream"
                subtitle="Real-time loan activity processed at the desk"
                className="border-b border-line pb-3"
                action={
                  <Button variant="outline" size="sm" onClick={() => nav('/loans')}>
                    Full log
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </Button>
                }
              />

              {recent.length > 0 ? (
                <div className="overflow-hidden rounded-lg border border-line">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Borrower</TableHead>
                        <TableHead>Book title</TableHead>
                        <TableHead>Checkout date</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {recent.map((l) => (
                        <TableRow key={l.id} className="group">
                          <TableCell>
                            <div className="flex items-center gap-2.5">
                              <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-accent-soft font-mono text-xs font-semibold text-accent-ink">
                                {(l.patronCode || 'P').slice(-2)}
                              </span>
                              <span className="font-mono text-xs font-semibold text-ink">
                                {l.patronCode}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex max-w-[260px] items-center gap-2.5">
                              <SpineCover
                                title={l.title}
                                genre={l.genre}
                                src={l.coverUrl}
                                size="sm"
                              />
                              <span className="truncate text-sm font-medium text-ink transition-colors group-hover:text-accent-ink">
                                {l.title || l.copyCode}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-xs text-ink-muted">
                            {fmt(l.checkoutAt)}
                          </TableCell>
                          <TableCell>
                            {l.returnAt ? (
                              <Badge variant="success" statusDot>
                                Returned
                              </Badge>
                            ) : (
                              <Badge variant="info" statusDot>
                                On loan
                              </Badge>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <EmptyState
                  icon={ClipboardList}
                  title="No recent circulation"
                  description="Transactions will appear here when books are borrowed or returned."
                  actionText="Open Dual-QR Station"
                  onAction={() => nav('/scan')}
                />
              )}
            </Panel>

            <div className="min-w-0 space-y-6">
              <Panel className="space-y-3">
                <PanelHeader
                  icon={
                    <AlertTriangle
                      className="mt-0.5 h-4 w-4 shrink-0 text-destructive-ink"
                      aria-hidden="true"
                    />
                  }
                  title="Overdue attention queue"
                  className="border-b border-line pb-3"
                  action={
                    <Badge variant={overdue.length > 0 ? 'destructive' : 'success'} statusDot>
                      {overdue.length} attention
                    </Badge>
                  }
                />

                {overdue.length === 0 ? (
                  <EmptyState
                    className="py-8"
                    icon={CheckCircle2}
                    title="Shelves all cleared"
                    description="No overdue books require attention at this time."
                  />
                ) : (
                  <div className="divide-y divide-line">
                    {overdue.map((l) => (
                      <div
                        key={l.id}
                        className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <SpineCover
                            title={l.title}
                            genre={l.genre}
                            src={l.coverUrl}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-ink">{l.title}</p>
                            <p className="font-mono text-[11px] text-ink-muted">
                              {l.patronCode} · Due {fmt(l.dueAt)}
                            </p>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <Badge variant="destructive" className="hidden sm:inline-flex">
                            Late
                          </Badge>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={quickReturnBusy === l.id}
                            onClick={() => handleQuickReturn(l)}
                          >
                            <RotateCcw className="size-3" aria-hidden="true" />
                            {quickReturnBusy === l.id ? 'Returning…' : 'Return'}
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Panel>

              <Panel className="space-y-3">
                <PanelHeader
                  icon={Flame}
                  title="Most borrowed titles"
                  className="border-b border-line pb-3"
                />

                {popular.length === 0 ? (
                  <EmptyState
                    className="py-8"
                    icon={BookOpen}
                    title="No circulation history yet"
                    description="Once checkouts are recorded, the most borrowed titles will appear here."
                  />
                ) : (
                  <ol className="divide-y divide-line">
                    {popular.map((p, i) => (
                      <li
                        key={p.title}
                        className="group flex items-center gap-3 py-3 first:pt-1 last:pb-1"
                      >
                        <span
                          className={cn(
                            'flex size-7 shrink-0 items-center justify-center rounded-md text-xs font-semibold tabular-nums',
                            i === 0
                              ? 'bg-accent text-accent-foreground'
                              : 'bg-accent-soft text-accent-ink'
                          )}
                        >
                          #{i + 1}
                        </span>
                        <SpineCover
                          title={p.title}
                          genre={p.genre}
                          src={p.coverUrl}
                          size="sm"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-ink transition-colors group-hover:text-accent-ink">
                            {p.title}
                          </p>
                          <p className="text-[11px] text-ink-muted">
                            {p.n} checkout{p.n === 1 ? '' : 's'} recorded
                          </p>
                        </div>
                        <Badge variant="neutral">{p.n}×</Badge>
                      </li>
                    ))}
                  </ol>
                )}
              </Panel>
            </div>
          </div>
        </>
      )}

      {selected &&
        createPortal(
          <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Metric details">
            <div
              className={cn(
                'overlay-backdrop absolute inset-0 transition-opacity duration-300',
                entered && !closing ? 'opacity-100' : 'opacity-0'
              )}
              onClick={closeDrawer}
            />
            <aside
              className={cn(
                'absolute inset-y-0 right-0 flex w-full max-w-md flex-col overflow-y-auto border-l border-line bg-surface p-6 shadow-elevated transition-transform duration-300 ease-out',
                entered && !closing ? 'translate-x-0' : 'translate-x-full'
              )}
            >
              <div className="flex items-start justify-between gap-3 border-b border-line pb-4">
                <div>
                  <p className="text-xs font-medium text-accent-ink">Desk detail</p>
                  <h2 className="mt-0.5 font-display text-xl font-semibold tracking-tight text-ink">
                    {selected === 'catalog' && 'Catalog details'}
                    {selected === 'active' && 'Active borrowings'}
                    {selected === 'overdue' && 'Overdue details'}
                    {selected === 'volume' && 'Circulation statistics'}
                  </h2>
                  <p className="mt-1 text-xs text-ink-muted">
                    Click outside or press Esc to close
                  </p>
                </div>
                <Button variant="outline" size="icon" onClick={closeDrawer} aria-label="Close details">
                  <X className="size-4" />
                </Button>
              </div>

              <div className="mt-5 space-y-4 text-sm">
                {selected === 'catalog' && (
                  <>
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-lg border border-line bg-canvas p-3">
                        <p className="font-display text-xl font-semibold tabular-nums">{stats.books}</p>
                        <p className="text-xs text-ink-muted">Titles</p>
                      </div>
                      <div className="rounded-lg border border-line bg-canvas p-3">
                        <p className="font-display text-xl font-semibold tabular-nums">{stats.copies}</p>
                        <p className="text-xs text-ink-muted">Copies</p>
                      </div>
                      <div className="rounded-lg border border-line bg-canvas p-3">
                        <p className="font-display text-xl font-semibold tabular-nums">{stats.avail}</p>
                        <p className="text-xs text-ink-muted">On shelf</p>
                      </div>
                    </div>
                    <p className="text-xs text-ink-muted">
                      Top genre: <span className="font-semibold text-ink">{insights.genre}</span>
                    </p>
                    <Button size="sm" onClick={() => nav('/catalog')} className="w-full">
                      Open catalog
                      <ChevronRight className="size-4" aria-hidden="true" />
                    </Button>
                  </>
                )}
                {selected === 'active' && (
                  <>
                    <div className="rounded-lg border border-line bg-canvas p-3">
                      <p className="font-display text-xl font-semibold tabular-nums">{stats.active}</p>
                      <p className="text-xs text-ink-muted">Currently on loan</p>
                    </div>
                    <p className="text-xs text-ink-muted">
                      Most borrowed: <span className="font-semibold text-ink">{insights.title}</span> ·
                      Top reader: <span className="font-semibold text-ink">{insights.reader}</span>
                    </p>
                    <div className="divide-y divide-line rounded-lg border border-line">
                      {recent
                        .filter((l) => !l.returnAt)
                        .slice(0, 5)
                        .map((l) => (
                          <div key={l.id} className="flex items-center justify-between gap-2.5 p-2.5 text-xs">
                            <div className="flex min-w-0 items-center gap-2">
                              <SpineCover
                                title={l.title}
                                genre={l.genre}
                                src={l.coverUrl}
                                size="sm"
                              />
                              <span className="truncate font-medium text-ink">
                                {l.title || l.copyCode}
                              </span>
                            </div>
                            <span className="shrink-0 font-mono text-ink-muted">{l.patronCode}</span>
                          </div>
                        ))}
                    </div>
                    <Button size="sm" onClick={() => nav('/loans')} className="w-full">
                      Open loans
                      <ChevronRight className="size-4" aria-hidden="true" />
                    </Button>
                  </>
                )}
                {selected === 'overdue' && (
                  <>
                    <div className="grid grid-cols-2 gap-2 text-center">
                      <div className="rounded-lg border border-line bg-canvas p-3">
                        <p className="font-display text-xl font-semibold tabular-nums">{stats.overdue}</p>
                        <p className="text-xs text-ink-muted">Overdue copies</p>
                      </div>
                      <div className="rounded-lg border border-line bg-canvas p-3">
                        <p className="font-display text-xl font-semibold tabular-nums">{stats.odPatrons}</p>
                        <p className="text-xs text-ink-muted">Patrons past due</p>
                      </div>
                    </div>
                    <div className="space-y-2">
                      {overdue.map((l) => (
                        <div
                          key={l.id}
                          className="flex items-center gap-2.5 rounded-lg border border-line p-2.5 text-xs"
                        >
                          <SpineCover
                            title={l.title}
                            genre={l.genre}
                            src={l.coverUrl}
                            size="sm"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-semibold text-ink">{l.title}</p>
                            <p className="font-mono text-ink-muted">
                              {l.patronCode} · Due {fmt(l.dueAt)}
                            </p>
                          </div>
                        </div>
                      ))}
                      {overdue.length === 0 && (
                        <p className="py-4 text-center text-xs text-ink-muted">
                          All clear — nothing overdue.
                        </p>
                      )}
                    </div>
                    <Button size="sm" onClick={() => nav('/loans')} className="w-full">
                      Open loans
                      <ChevronRight className="size-4" aria-hidden="true" />
                    </Button>
                  </>
                )}
                {selected === 'volume' && (
                  <>
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-lg border border-line bg-canvas p-3">
                        <p className="font-display text-xl font-semibold tabular-nums">
                          {totalTrendCheckouts}
                        </p>
                        <p className="text-xs text-ink-muted">8-mo total</p>
                      </div>
                      <div className="rounded-lg border border-line bg-canvas p-3">
                        <p className="font-display text-xl font-semibold tabular-nums">{rawMax}</p>
                        <p className="text-xs text-ink-muted">Peak ({peakMonth})</p>
                      </div>
                      <div className="rounded-lg border border-line bg-canvas p-3">
                        <p className="font-display text-xl font-semibold tabular-nums">
                          {Math.round(totalTrendCheckouts / 8)}
                        </p>
                        <p className="text-xs text-ink-muted">Avg / mo</p>
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      {trend.map((t) => (
                        <div key={t.key} className="flex items-center gap-2 text-xs">
                          <span className="w-8 font-medium text-ink">{t.label}</span>
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-subtle">
                            <div
                              className="h-full rounded-full bg-accent"
                              style={{ width: `${max ? (t.n / max) * 100 : 0}%` }}
                            />
                          </div>
                          <span className="w-6 text-right font-mono text-ink-muted">{t.n}</span>
                        </div>
                      ))}
                    </div>
                    <Button size="sm" onClick={() => nav('/loans')} className="w-full">
                      Open loans
                      <ChevronRight className="size-4" aria-hidden="true" />
                    </Button>
                  </>
                )}
              </div>
            </aside>
          </div>,
          document.body
        )}
    </div>
  );
}
