import { useEffect, useState } from 'react';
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
import { Cover } from '../cover.jsx';
import { Badge } from '../components/ui/badge.jsx';
import { Button } from '../components/ui/button.jsx';
import { MetricCard } from '../components/ui/metric-card.jsx';
import { EmptyState } from '../components/ui/empty-state.jsx';
import { Skeleton, SkeletonCover, SkeletonCircle } from '../components/ui/skeleton.jsx';
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '../components/ui/table.jsx';

const fmt = (d) => (d ? new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '—');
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

function Panel({ className, children }) {
  return (
    <section className={cn('min-w-0 rounded-md border border-line bg-surface p-5 shadow-card sm:p-6', className)}>
      {children}
    </section>
  );
}

function SectionHeading({ icon: Icon, title, subtitle, iconClass = 'text-accent' }) {
  return (
    <div className="flex items-start gap-2.5">
      <Icon className={cn('mt-0.5 size-4 shrink-0', iconClass)} />
      <div>
        <h2 className="font-serif text-lg font-semibold leading-tight text-ink">{title}</h2>
        {subtitle && <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{subtitle}</p>}
      </div>
    </div>
  );
}

function DeskSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading circulation desk data">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="space-y-4 rounded-md border border-line bg-surface p-5 shadow-card">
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
            <div key={i} className="flex items-center justify-between rounded-sm border border-line bg-canvas/60 p-3">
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
              <div key={i} className="flex items-center justify-between rounded-sm border border-line bg-canvas/60 p-3">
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
  const [selected, setSelected] = useState(null); // ponytail: card key open in side drawer
  const [closing, setClosing] = useState(false);
  const [entered, setEntered] = useState(false);
  const [stats, setStats] = useState({ books: '—', active: '—', overdue: '—', copies: 0, avail: 0, odPatrons: 0 });
  const [recent, setRecent] = useState([]);
  const [trend, setTrend] = useState([]);
  const [insights, setInsights] = useState({ genre: '—', title: '—', reader: '—' });
  const [overdue, setOverdue] = useState([]);
  const [popular, setPopular] = useState([]);
  const [quickReturnBusy, setQuickReturnBusy] = useState(null);

  const fetchDashboardData = () => {
    Promise.all([
      api('/api/catalog'),
      api('/api/loans?status=active'),
      api('/api/loans?status=overdue'),
      api('/api/loans'),
    ])
      .then(([cat, active, od, all]) => {
        const copies = Array.isArray(cat) ? cat.length : 0;
        const avail = Array.isArray(cat) ? cat.filter((bb) => bb.status === 'Available').length : 0;
        const titles = new Set((Array.isArray(cat) ? cat : []).map((b) => b.id)).size;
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

        const buckets = Object.fromEntries(last8().map((m) => [m.key, 0]));
        const genreCount = {};
        const titleCount = {};
        const readerCount = {};

        loans.forEach((l) => {
          const d = new Date(l.checkoutAt);
          const k = `${d.getFullYear()}-${d.getMonth()}`;
          if (k in buckets) buckets[k]++;
          if (l.genre) genreCount[l.genre] = (genreCount[l.genre] || 0) + 1;
          if (l.title) titleCount[l.title] = (titleCount[l.title] || 0) + 1;
          if (l.patronCode) readerCount[l.patronCode] = (readerCount[l.patronCode] || 0) + 1;
        });

        const top = (m) => Object.entries(m).sort((a, b) => b[1] - a[1])[0]?.[0] || '—';
        setTrend(last8().map((m) => ({ ...m, n: buckets[m.key] })));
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
            .map(([title, n]) => ({ title, n }))
        );
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const closeDrawer = () => {
    if (closing) return;
    setClosing(true);
    setEntered(false);
    setTimeout(() => { setSelected(null); setClosing(false); }, 280); // ponytail: match transition duration
  };

  useEffect(() => {
    if (!selected) return;
    setClosing(false);
    setEntered(false);
    const raf = requestAnimationFrame(() => requestAnimationFrame(() => setEntered(true)));
    const onKey = (e) => { if (e.key === 'Escape') closeDrawer(); };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { cancelAnimationFrame(raf); window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [selected]);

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

  const max = Math.max(1, ...trend.map((t) => t.n));
  const peakMonth = trend.find((t) => t.n === max)?.label || '—';
  const totalTrendCheckouts = trend.reduce((sum, t) => sum + t.n, 0);

  return (
    <div className="space-y-6 text-ink">
      <header className="flex flex-col justify-between gap-4 rounded-md border border-line bg-surface p-5 shadow-card sm:flex-row sm:items-center sm:p-6">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-accent">
            Daily brief · Sto. Tomas Public Library
          </p>
          <h1 className="font-serif text-3xl font-semibold leading-tight tracking-tight text-ink sm:text-[2rem]">
            Circulation command center
          </h1>
          <p className="max-w-xl text-xs leading-relaxed text-muted-foreground">
            Live overview of the collection, active loans, overdue items, and eight months of desk activity.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => nav('/catalog')}>
            <BookOpen className="size-4 text-accent" />
            Catalog
          </Button>
          <Button size="sm" onClick={() => nav('/scan')}>
            <QrCode className="size-4" />
            Dual-QR Station
          </Button>
        </div>
      </header>

      {loading ? (
        <DeskSkeleton />
      ) : (
        <>
          {/* Four KPI cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <MetricCard
              title="Catalog Titles"
              value={stats.books}
              icon={BookOpen}
              iconColor="primary"
              subtitle={`${stats.avail ?? 0} of ${stats.copies ?? 0} copies on shelf`}
              progress={{
                percent: stats.copies > 0 ? (stats.avail / stats.copies) * 100 : 0,
                label: 'On-Shelf Ratio',
                colorClass: 'bg-accent',
              }}
              onClick={() => setSelected('catalog')}
            />
            <MetricCard
              title="Active Borrowings"
              value={stats.active}
              icon={ClipboardList}
              iconColor="emerald"
              subtitle={
                insights.title !== '—'
                  ? `Top borrowed: "${insights.title}"`
                  : 'No active loans currently'
              }
              trend={{ positive: true, text: 'Live Circulation' }}
              onClick={() => setSelected('active')}
            />
            <MetricCard
              title="Overdue Attention"
              value={stats.overdue}
              icon={AlertTriangle}
              iconColor={stats.overdue > 0 ? 'rose' : 'amber'}
              subtitle={`${stats.odPatrons ?? 0} patron(s) past due`}
              trend={{
                positive: stats.overdue === 0,
                text: stats.overdue > 0 ? 'Requires Action' : 'All Clear',
              }}
              onClick={() => setSelected('overdue')}
            />
            <MetricCard
              title="Circulation Volume"
              value={totalTrendCheckouts}
              icon={Activity}
              iconColor="purple"
              subtitle={`Peak activity: ${peakMonth} (${max} loans)`}
              trend={{ positive: true, text: '8-Month Velocity' }}
              onClick={() => setSelected('volume')}
            />
          </div>

          {/* Eight-month throughput — solid copper peak, no gradients. */}
          <Panel>
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
              <SectionHeading
                icon={TrendingUp}
                title="Circulation throughput"
                subtitle="Monthly loan transactions recorded over the previous eight months"
              />
              <Badge variant="neutral">{totalTrendCheckouts} checkouts recorded</Badge>
            </div>

            <div className="mt-6 flex items-end gap-2 border-t border-line pt-5 sm:gap-4">
              {trend.map((t) => {
                const isPeak = t.n === max && max > 0;
                const barHeight = t.n === 0 ? 3 : Math.max(14, Math.round((t.n / max) * 130));
                return (
                  <div
                    key={t.key}
                    className="group relative flex flex-1 flex-col items-center gap-2"
                    data-tip={`${t.label}: ${t.n} checkout${t.n === 1 ? '' : 's'}`}
                  >
                    <span className="text-[10px] font-semibold tabular-nums text-muted-foreground transition-colors group-hover:text-accent">
                      {t.n}
                    </span>
                    <div className="flex w-full items-end justify-center">
                      <div
                        className={cn(
                          'w-full max-w-[44px] rounded-t-sm border-x border-t transition-all duration-500 ease-out',
                          isPeak
                            ? 'border-accent/50 bg-accent'
                            : 'border-line bg-muted/70 group-hover:bg-accent-soft'
                        )}
                        style={{ height: `${barHeight}px` }}
                      />
                    </div>
                    <span className="text-[11px] font-medium text-muted-foreground transition-colors group-hover:text-ink">
                      {t.label}
                    </span>
                    {isPeak && (
                      <span className="text-[9px] font-bold uppercase tracking-wider text-accent">Peak</span>
                    )}
                  </div>
                );
              })}
            </div>
          </Panel>

          {/* Operational workbench */}
          <div className="grid items-start gap-6 lg:grid-cols-[1.2fr_0.8fr]">
            <Panel className="space-y-4">
              <div className="flex flex-col justify-between gap-3 border-b border-line pb-3 sm:flex-row sm:items-center">
                <SectionHeading
                  icon={Activity}
                  title="Live circulation stream"
                  subtitle="Real-time loan activity processed at the desk"
                />
                <Button variant="outline" size="sm" onClick={() => nav('/loans')}>
                  Full log
                  <ArrowRight className="size-3.5" />
                </Button>
              </div>

              {recent.length > 0 ? (
                <div className="overflow-hidden rounded-sm border border-line">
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
                              <span className="flex size-7 items-center justify-center rounded-sm bg-accent-soft font-mono text-xs font-bold text-accent">
                                {(l.patronCode || 'P').slice(-2)}
                              </span>
                              <span className="font-mono text-xs font-semibold text-ink">{l.patronCode}</span>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex max-w-[260px] items-center gap-2.5">
                              <Cover title={l.title} size="sm" />
                              <span className="truncate text-sm font-medium text-ink transition-colors group-hover:text-accent">
                                {l.title || l.copyCode}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                            {fmt(l.checkoutAt)}
                          </TableCell>
                          <TableCell>
                            {l.returnAt ? (
                              <Badge variant="success">Returned</Badge>
                            ) : (
                              <Badge variant="default">On loan</Badge>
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
                <div className="flex items-center justify-between border-b border-line pb-3">
                  <SectionHeading icon={AlertTriangle} title="Overdue action queue" iconClass="text-destructive" />
                  <Badge variant={overdue.length > 0 ? 'destructive' : 'success'}>
                    {overdue.length} attention
                  </Badge>
                </div>

                {overdue.length === 0 ? (
                  <EmptyState
                    className="py-8"
                    icon={CheckCircle2}
                    title="Shelves all cleared"
                    description="No overdue books require attention at this time."
                  />
                ) : (
                  <div className="divide-y divide-line/70">
                    {overdue.map((l) => (
                      <div
                        key={l.id}
                        className="space-y-2 rounded-sm border border-line bg-canvas/60 p-3 transition-colors hover:border-accent/40 hover:bg-accent-soft/40"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <Cover title={l.title} size="sm" />
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-ink">{l.title}</p>
                              <p className="font-mono text-[11px] text-muted-foreground">
                                {l.patronCode} · Due {fmt(l.dueAt)}
                              </p>
                            </div>
                          </div>
                          <Badge variant="destructive" className="shrink-0 text-[10px]">Late</Badge>
                        </div>
                        <div className="flex justify-end">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={quickReturnBusy === l.id}
                            onClick={() => handleQuickReturn(l)}
                            className="h-7 text-xs"
                          >
                            <RotateCcw className="size-3" />
                            {quickReturnBusy === l.id ? 'Returning…' : 'Quick return'}
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Panel>

              <Panel className="space-y-3">
                <div className="border-b border-line pb-3">
                  <SectionHeading icon={Flame} title="Top circulating titles" />
                </div>

                {popular.length === 0 ? (
                  <EmptyState
                    className="py-8"
                    icon={BookOpen}
                    title="No circulation history yet"
                    description="Once checkouts are recorded, the most borrowed titles will appear here."
                  />
                ) : (
                  <ol className="divide-y divide-line/70">
                    {popular.map((p, i) => (
                      <li key={p.title} className="flex items-center gap-3 py-3 first:pt-1 last:pb-1 group">
                        <span
                          className={cn(
                            'flex size-7 shrink-0 items-center justify-center rounded-sm text-xs font-bold',
                            i === 0
                              ? 'bg-accent text-accent-foreground'
                              : 'bg-accent-soft text-accent'
                          )}
                        >
                          #{i + 1}
                        </span>
                        <Cover title={p.title} size="md" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-ink transition-colors group-hover:text-accent">
                            {p.title}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {p.n} checkout{p.n === 1 ? '' : 's'} recorded
                          </p>
                        </div>
                        <Badge variant="neutral" className="text-[10px]">{p.n}×</Badge>
                      </li>
                    ))}
                  </ol>
                )}
              </Panel>
            </div>
          </div>
        </>
      )}

      {selected && createPortal(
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
                <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">Desk detail</p>
                <h2 className="mt-1 font-serif text-2xl font-semibold tracking-tight text-ink">
                  {selected === 'catalog' && 'Catalog details'}
                  {selected === 'active' && 'Active borrowings'}
                  {selected === 'overdue' && 'Overdue details'}
                  {selected === 'volume' && 'Circulation statistics'}
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">Click outside or press Esc to close</p>
              </div>
              <Button variant="outline" size="icon" onClick={closeDrawer} aria-label="Close details">
                <X className="size-4" />
              </Button>
            </div>

            <div className="mt-5 space-y-4 text-sm">
              {selected === 'catalog' && (
                <>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-sm border border-line bg-canvas p-3"><p className="font-serif text-xl font-semibold">{stats.books}</p><p className="text-[11px] text-muted-foreground">Titles</p></div>
                    <div className="rounded-sm border border-line bg-canvas p-3"><p className="font-serif text-xl font-semibold">{stats.copies}</p><p className="text-[11px] text-muted-foreground">Copies</p></div>
                    <div className="rounded-sm border border-line bg-canvas p-3"><p className="font-serif text-xl font-semibold">{stats.avail}</p><p className="text-[11px] text-muted-foreground">On shelf</p></div>
                  </div>
                  <p className="text-xs text-muted-foreground">Top genre: <span className="font-semibold text-ink">{insights.genre}</span></p>
                  <Button size="sm" onClick={() => nav('/catalog')} className="w-full">
                    Open catalog <ChevronRight className="size-4" />
                  </Button>
                </>
              )}
              {selected === 'active' && (
                <>
                  <div className="rounded-sm border border-line bg-canvas p-3"><p className="font-serif text-xl font-semibold">{stats.active}</p><p className="text-[11px] text-muted-foreground">Currently on loan</p></div>
                  <p className="text-xs text-muted-foreground">Most borrowed: <span className="font-semibold text-ink">{insights.title}</span> · Top reader: <span className="font-semibold text-ink">{insights.reader}</span></p>
                  <div className="divide-y divide-line/70 rounded-sm border border-line">
                    {recent.filter((l) => !l.returnAt).slice(0, 5).map((l) => (
                      <div key={l.id} className="flex justify-between gap-2 p-2.5 text-xs"><span className="truncate font-medium">{l.title || l.copyCode}</span><span className="shrink-0 font-mono text-muted-foreground">{l.patronCode}</span></div>
                    ))}
                  </div>
                  <Button size="sm" onClick={() => nav('/loans')} className="w-full">
                    Open loans <ChevronRight className="size-4" />
                  </Button>
                </>
              )}
              {selected === 'overdue' && (
                <>
                  <div className="grid grid-cols-2 gap-2 text-center">
                    <div className="rounded-sm border border-line bg-canvas p-3"><p className="font-serif text-xl font-semibold">{stats.overdue}</p><p className="text-[11px] text-muted-foreground">Overdue copies</p></div>
                    <div className="rounded-sm border border-line bg-canvas p-3"><p className="font-serif text-xl font-semibold">{stats.odPatrons}</p><p className="text-[11px] text-muted-foreground">Patrons past due</p></div>
                  </div>
                  <div className="space-y-2">
                    {overdue.map((l) => (
                      <div key={l.id} className="rounded-sm border border-line p-2.5 text-xs"><p className="font-semibold truncate">{l.title}</p><p className="font-mono text-muted-foreground">{l.patronCode} · Due {fmt(l.dueAt)}</p></div>
                    ))}
                    {overdue.length === 0 && <p className="py-4 text-center text-xs text-muted-foreground">All clear — nothing overdue.</p>}
                  </div>
                  <Button size="sm" onClick={() => nav('/loans')} className="w-full">
                    Open loans <ChevronRight className="size-4" />
                  </Button>
                </>
              )}
              {selected === 'volume' && (
                <>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-sm border border-line bg-canvas p-3"><p className="font-serif text-xl font-semibold">{totalTrendCheckouts}</p><p className="text-[11px] text-muted-foreground">8-mo total</p></div>
                    <div className="rounded-sm border border-line bg-canvas p-3"><p className="font-serif text-xl font-semibold">{max}</p><p className="text-[11px] text-muted-foreground">Peak ({peakMonth})</p></div>
                    <div className="rounded-sm border border-line bg-canvas p-3"><p className="font-serif text-xl font-semibold">{Math.round(totalTrendCheckouts / 8)}</p><p className="text-[11px] text-muted-foreground">Avg / mo</p></div>
                  </div>
                  <div className="space-y-1.5">
                    {trend.map((t) => (
                      <div key={t.key} className="flex items-center gap-2 text-xs"><span className="w-8 font-medium">{t.label}</span><div className="h-2 flex-1 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-accent" style={{ width: `${max ? (t.n / max) * 100 : 0}%` }} /></div><span className="w-6 text-right font-mono">{t.n}</span></div>
                    ))}
                  </div>
                  <Button size="sm" onClick={() => nav('/loans')} className="w-full">
                    Open loans <ChevronRight className="size-4" />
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
