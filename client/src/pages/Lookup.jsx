import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Filter,
  LayoutGrid,
  Library,
  List,
  MapPin,
  Search,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { api } from '../api.js';
import { cn } from '../lib/cn.js';
import { Badge } from '../components/ui/badge.jsx';
import { SpineCover } from '../components/ui/book-cover.jsx';
import { Button } from '../components/ui/button.jsx';
import { EmptyState } from '../components/ui/empty-state.jsx';
import { GenreBadges } from '../components/ui/genre-badges.jsx';
import { hasGenre, uniqueGenres } from '../lib/genres.js';
import { Input } from '../components/ui/input.jsx';
import { Panel } from '../components/ui/panel.jsx';
import { Skeleton, SkeletonCover } from '../components/ui/skeleton.jsx';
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

function getDueStatus(dueAt) {
  if (!dueAt) return { label: 'No due date', variant: 'neutral' };
  const diffDays = Math.ceil((new Date(dueAt) - new Date()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return { label: `${Math.abs(diffDays)}d overdue`, variant: 'destructive' };
  if (diffDays === 0) return { label: 'Due today', variant: 'warning' };
  if (diffDays <= 3) return { label: `Due in ${diffDays}d`, variant: 'warning' };
  return { label: `Due in ${diffDays}d`, variant: 'neutral' };
}

function CatalogGridSkeleton() {
  return (
    <div
      className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
      aria-busy="true"
      aria-label="Loading catalog cards"
    >
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="space-y-4 rounded-xl border border-line bg-surface p-5">
          <div className="flex items-start justify-between gap-3">
            <SkeletonCover size="md" />
            <div className="flex flex-col items-end gap-2">
              <Skeleton className="h-5 w-16 rounded-full" />
              <Skeleton className="h-4 w-20 rounded-md" />
            </div>
          </div>
          <div className="space-y-2">
            <Skeleton className="h-4 w-4/5 rounded-sm" />
            <Skeleton className="h-3 w-1/2 rounded-sm" />
            <Skeleton className="h-5 w-20 rounded-full" />
          </div>
          <div className="flex items-center justify-between border-t border-line pt-3">
            <Skeleton className="h-4 w-20 rounded-sm" />
            <Skeleton className="h-8 w-24 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  );
}

function CatalogTableSkeleton() {
  return (
    <div
      className="overflow-hidden rounded-xl border border-line bg-surface"
      aria-busy="true"
      aria-label="Loading catalog table"
    >
      <Table className="min-w-[680px]">
        <TableHeader>
          <TableRow>
            <TableHead>Book &amp; author</TableHead>
            <TableHead>Genre</TableHead>
            <TableHead>Shelf location</TableHead>
            <TableHead>Availability</TableHead>
            <TableHead className="text-right">Action</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {Array.from({ length: 6 }).map((_, i) => (
            <TableRow key={i}>
              <TableCell>
                <div className="flex items-center gap-3">
                  <SkeletonCover size="sm" />
                  <div className="space-y-1.5">
                    <Skeleton className="h-4 w-36 rounded-sm" />
                    <Skeleton className="h-3 w-20 rounded-sm" />
                  </div>
                </div>
              </TableCell>
              <TableCell><Skeleton className="h-5 w-16 rounded-full" /></TableCell>
              <TableCell><Skeleton className="h-4 w-20 rounded-sm" /></TableCell>
              <TableCell><Skeleton className="h-5 w-24 rounded-full" /></TableCell>
              <TableCell className="text-right"><Skeleton className="ml-auto h-8 w-20 rounded-lg" /></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

const AVAILABILITY_OPTIONS = [
  { id: 'all', label: 'All availability' },
  { id: 'available', label: 'On shelf' },
  { id: 'borrowed', label: 'Checked out' },
];

export default function Lookup() {
  const nav = useNavigate();
  const [isAuthed, setIsAuthed] = useState(() => Boolean(localStorage.getItem('token')));

  // Public catalog explorer state
  const [catalogRows, setCatalogRows] = useState([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogAuthRequired, setCatalogAuthRequired] = useState(false);
  const [catalogQuery, setCatalogQuery] = useState('');
  const [selectedGenre, setSelectedGenre] = useState('');
  const [availFilter, setAvailFilter] = useState('all'); // all | available | borrowed
  const [catalogView, setCatalogView] = useState('grid'); // grid | table

  // Patron self-service pass state
  // Empty by default: the kiosk is used by many different borrowers, and a
  // pre-filled code reads as someone else's pass. The placeholder shows the format.
  const [patronCode, setPatronCode] = useState('');
  const [patronData, setPatronData] = useState(null);
  const [patronBusy, setPatronBusy] = useState(false);
  const [recOnly, setRecOnly] = useState(false);

  useEffect(() => {
    const syncAuth = () => setIsAuthed(Boolean(localStorage.getItem('token')));
    window.addEventListener('storage', syncAuth);
    window.addEventListener('stlu-auth-changed', syncAuth);
    return () => {
      window.removeEventListener('storage', syncAuth);
      window.removeEventListener('stlu-auth-changed', syncAuth);
    };
  }, []);

  useEffect(() => {
    let live = true;
    const endpoint = isAuthed ? '/api/catalog' : '/api/catalog/public';
    api(endpoint, { redirectOn401: false })
      .then((data) => {
        if (!live) return;
        setCatalogAuthRequired(false);
        if (Array.isArray(data)) setCatalogRows(data);
      })
      .catch((err) => {
        if (!live) return;
        if (err?.message === 'unauthorized') {
          // Fallback: try the public endpoint if the authed one was rejected.
          if (endpoint !== '/api/catalog/public') {
            return api('/api/catalog/public', { redirectOn401: false })
              .then((data) => {
                if (!live) return;
                setCatalogAuthRequired(false);
                if (Array.isArray(data)) setCatalogRows(data);
              })
              .catch((e2) => {
                if (!live) return;
                if (e2?.message === 'unauthorized') {
                  setCatalogAuthRequired(true);
                  setCatalogRows([]);
                }
              });
          }
          setCatalogAuthRequired(true);
          setCatalogRows([]);
        }
      })
      .finally(() => {
        if (live) setLoadingCatalog(false);
      });
    return () => {
      live = false;
    };
  }, [isAuthed]);

  // Group copies by title so the kiosk presents title-level availability.
  const groupedTitles = useMemo(() => {
    const map = new Map();
    for (const item of catalogRows) {
      const key = (item.title || '').trim().toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          id: item.id,
          title: item.title,
          author: item.author || 'Unknown Author',
          genre: item.genre || 'General',
          classification: item.classification || 'GEN',
          cover: item.coverUrl || null,
          copies: [],
        });
      }
      map.get(key).copies.push(item);
    }
    return Array.from(map.values());
  }, [catalogRows]);

  const recommendedTitles = useMemo(
    () =>
      new Set(
        (patronData?.recommendations || []).map((r) => (r.title || '').trim().toLowerCase())
      ),
    [patronData]
  );

  const genres = useMemo(
    () => uniqueGenres(catalogRows.map((r) => r.genre)),
    [catalogRows]
  );

  const filteredTitles = useMemo(
    () =>
      groupedTitles.filter((book) => {
        const matchText =
          !catalogQuery.trim() ||
          `${book.title} ${book.author} ${book.genre} ${book.classification}`
            .toLowerCase()
            .includes(catalogQuery.toLowerCase().trim());
        const matchGenre = !selectedGenre || hasGenre(book.genre, selectedGenre);
        const available = book.copies.filter(
          (c) => (c.status || '').toLowerCase() === 'available'
        ).length;
        const matchAvail =
          availFilter === 'available'
            ? available > 0
            : availFilter === 'borrowed'
              ? available === 0
              : true;
        const matchRec =
          !recOnly ||
          recommendedTitles.size === 0 ||
          recommendedTitles.has(book.title.trim().toLowerCase());
        return matchText && matchGenre && matchAvail && matchRec;
      }),
    [groupedTitles, catalogQuery, selectedGenre, availFilter, recOnly, recommendedTitles]
  );

  const handlePatronLookup = async (codeToUse) => {
    const code = (codeToUse || patronCode).trim();
    if (!code) return;
    setPatronBusy(true);
    try {
      const data = await api(`/api/patrons/${encodeURIComponent(code)}/recommendations`, {
        redirectOn401: false,
      });
      setPatronData(data);
      if (Array.isArray(data?.recommendations) && data.recommendations.length > 0) {
        setRecOnly(true);
      }
    } catch (e) {
      setRecOnly(false);
      setPatronData({
        error:
          e.message === 'unreachable'
            ? 'Cannot reach the library server at localhost:4000.'
            : e.message === 'unauthorized'
              ? 'Borrower pass lookup requires an authorized terminal session.'
              : e.message,
      });
    }
    setPatronBusy(false);
  };

  const resetFilters = () => {
    setCatalogQuery('');
    setSelectedGenre('');
    setAvailFilter('all');
    setRecOnly(false);
  };

  const chipClass = (active) =>
    cn(
      'rounded-full border px-3 py-1 text-xs font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25',
      active
        ? 'border-accent bg-accent text-accent-foreground shadow-xs'
        : 'border-line bg-surface text-ink-muted hover:border-accent/40 hover:bg-accent-soft hover:text-ink'
    );

  return (
    <div className="space-y-4 text-ink">
      {/* Compact kiosk header with the patron card lookup built in */}
      <header className="relative overflow-hidden rounded-xl border border-line bg-surface p-4 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-accent/20 bg-accent-soft text-accent-ink">
              <Library className="size-5 stroke-[1.75]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-accent-ink">
                Sto. Tomas Municipal Library · Public discovery kiosk
              </p>
              <h1 className="font-display text-xl font-semibold tracking-tight text-ink sm:text-2xl">
                Find your next read
              </h1>
              <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
                Search the shelves, or open your borrower pass for active loans and recommendations.
              </p>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handlePatronLookup();
            }}
            className="w-full shrink-0 lg:w-[360px]"
          >
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <User
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted"
                  aria-hidden="true"
                />
                <Input
                  aria-label="Patron card code"
                  className="h-10 pl-9 pr-8 font-sans text-xs"
                  placeholder="Patron card, e.g. P-0001"
                  value={patronCode}
                  onChange={(e) => setPatronCode(e.target.value)}
                />
                {patronCode && (
                  <button
                    type="button"
                    aria-label="Clear patron code"
                    onClick={() => setPatronCode('')}
                    className="absolute right-2 top-1/2 flex size-5 -translate-y-1/2 items-center justify-center rounded-md text-ink-muted transition-colors hover:text-accent-ink outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25"
                  >
                    <X className="size-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
              <Button
                type="submit"
                size="sm"
                className="h-10"
                disabled={patronBusy || !patronCode.trim()}
              >
                <Search className="size-4" aria-hidden="true" />
                {patronBusy ? 'Verifying…' : 'Open pass'}
              </Button>
            </div>
          </form>
        </div>
      </header>

      {catalogAuthRequired && !loadingCatalog ? (
          <Panel className="py-8">
            <div className="mx-auto flex max-w-lg flex-col items-center text-center">
              <div className="flex size-12 items-center justify-center rounded-xl border border-accent/20 bg-accent-soft text-accent-ink">
                <Library className="size-5 stroke-[1.75]" aria-hidden="true" />
              </div>
              <h2 className="mt-4 font-display text-lg font-semibold tracking-tight text-ink">
                Catalog browsing requires staff sign-in on this terminal
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
                Full shelf inventory is protected until a librarian signs in. You can still use the
                patron card lookup above to check active loans and reading suggestions.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                <Button type="button" variant="outline" onClick={() => nav('/login')}>
                  Staff Sign In
                </Button>
              </div>
            </div>
          </Panel>
        ) : (
        <div id="catalog-explorer" className="space-y-4">
          {/* Search & filter toolbar */}
          <Panel padding="sm" className="space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3.5 top-3.5 size-4 text-ink-muted"
                  aria-hidden="true"
                />
                <Input
                  aria-label="Search the catalog"
                  className="h-11 pl-10 pr-10 text-sm"
                  placeholder="Search by title, author, genre, or shelf location…"
                  value={catalogQuery}
                  onChange={(e) => setCatalogQuery(e.target.value)}
                />
                {catalogQuery && (
                  <button
                    type="button"
                    onClick={() => setCatalogQuery('')}
                    aria-label="Clear search"
                    className="absolute right-3 top-3 flex size-5 items-center justify-center rounded-md text-ink-muted transition-colors hover:text-accent-ink outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>
                )}
              </div>

              <div
                className="inline-flex shrink-0 items-center gap-1 self-start rounded-lg border border-line bg-surface-subtle p-1 sm:self-auto"
                role="group"
                aria-label="Result layout"
              >
                <button
                  type="button"
                  onClick={() => setCatalogView('grid')}
                  aria-pressed={catalogView === 'grid'}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25',
                    catalogView === 'grid'
                      ? 'bg-surface text-accent-ink shadow-xs'
                      : 'text-ink-muted hover:text-ink'
                  )}
                >
                  <LayoutGrid className="size-3.5" aria-hidden="true" />
                  <span>Cards</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCatalogView('table')}
                  aria-pressed={catalogView === 'table'}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25',
                    catalogView === 'table'
                      ? 'bg-surface text-accent-ink shadow-xs'
                      : 'text-ink-muted hover:text-ink'
                  )}
                >
                  <List className="size-3.5" aria-hidden="true" />
                  <span>Table</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3.5">
              <span className="mr-1 inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted">
                <Filter className="size-3.5" aria-hidden="true" />
                <span>Filter</span>
              </span>
              {AVAILABILITY_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={availFilter === opt.id}
                  onClick={() => setAvailFilter(opt.id)}
                  className={chipClass(availFilter === opt.id)}
                >
                  {opt.label}
                </button>
              ))}
              {recommendedTitles.size > 0 && (
                <>
                  <span
                    className="mx-1 hidden h-4 w-px bg-line sm:inline-block"
                    aria-hidden="true"
                  />
                  <button
                    type="button"
                    aria-pressed={recOnly}
                    onClick={() => setRecOnly((v) => !v)}
                    className={cn(chipClass(recOnly), 'inline-flex items-center gap-1.5')}
                  >
                    <Sparkles className="size-3.5" aria-hidden="true" />
                    For you ({recommendedTitles.size})
                  </button>
                </>
              )}
              {genres.length > 0 && (
                <span className="mx-1 hidden h-4 w-px bg-line sm:inline-block" aria-hidden="true" />
              )}
              <button
                type="button"
                aria-pressed={!selectedGenre}
                onClick={() => setSelectedGenre('')}
                className={chipClass(!selectedGenre)}
              >
                All genres
              </button>
              {genres.map((g) => (
                <button
                  key={g}
                  type="button"
                  aria-pressed={selectedGenre === g}
                  onClick={() => setSelectedGenre(selectedGenre === g ? '' : g)}
                  className={chipClass(selectedGenre === g)}
                >
                  {g}
                </button>
              ))}
            </div>
          </Panel>

          {/* Compact borrower pass, expanded inline from the card lookup */}
          {patronBusy ? (
            <Panel padding="sm" className="flex items-center gap-3">
              <Skeleton className="size-9 shrink-0 rounded-lg" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-3 w-40 rounded-sm" />
                <Skeleton className="h-3 w-24 rounded-sm" />
              </div>
            </Panel>
          ) : patronData?.error ? (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/[0.12] px-4 py-3 text-xs text-destructive-ink"
            >
              <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
              <span className="flex-1">{patronData.error}</span>
              <button
                type="button"
                aria-label="Dismiss error"
                onClick={() => {
                  setPatronData(null);
                  setRecOnly(false);
                }}
                className="flex size-6 items-center justify-center rounded-md transition-colors hover:bg-destructive/10 outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : patronData ? (
            <Panel padding="sm" className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-accent/20 bg-accent-soft font-display text-sm font-semibold text-accent-ink"
                  >
                    {(patronData.patron.name || 'P')[0].toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">
                      {patronData.patron.name}
                      <span className="ml-2 font-sans text-[11px] font-medium text-ink-muted">
                        {patronData.patron.code}
                      </span>
                    </p>
                    <p className="text-[11px] text-ink-muted">
                      <span className="tabular-nums">{patronData.activeLoans.length}</span> active loan
                      {patronData.activeLoans.length === 1 ? '' : 's'} ·{' '}
                      <span className="tabular-nums">{patronData.recommendations?.length || 0}</span>{' '}
                      recommended in catalog
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                  setPatronData(null);
                  setRecOnly(false);
                }}
                  aria-label="Close borrower pass"
                  className="flex size-7 shrink-0 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </div>

              <div className="rounded-lg border border-line bg-surface-subtle/30 p-3">
                <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-ink">
                  <BookOpen className="size-3.5 text-accent-ink" aria-hidden="true" />
                  Currently borrowed
                  <span className="font-normal tabular-nums text-ink-muted">
                    ({patronData.activeLoans.length})
                  </span>
                </h3>
                {patronData.activeLoans.length > 0 ? (
                  <ul className="divide-y divide-line">
                    {patronData.activeLoans.map((l) => {
                      const status = getDueStatus(l.dueAt);
                      return (
                        <li
                          key={l.id}
                          className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <SpineCover
                              title={l.title}
                              genre={l.genre}
                              src={
                                groupedTitles.find(
                                  (g) => g.title.trim().toLowerCase() === String(l.title || '').trim().toLowerCase()
                                )?.cover || null
                              }
                              size="sm"
                            />
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-ink">{l.title}</p>
                              <p className="text-[11px] tabular-nums text-ink-muted">
                                Due {fmt(l.dueAt)}
                              </p>
                            </div>
                          </div>
                          <Badge variant={status.variant} statusDot>
                            <span className="tabular-nums">{status.label}</span>
                          </Badge>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="flex items-center gap-2 py-2 text-xs text-ink-muted">
                    <CheckCircle2 className="size-4 text-success-ink" aria-hidden="true" />
                    No active loans — clear to borrow.
                  </p>
                )}
              </div>
            </Panel>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-ink-muted">
            <span>
              Showing{' '}
              <strong className="font-semibold tabular-nums text-ink">
                {filteredTitles.length}
              </strong>{' '}
              title{filteredTitles.length === 1 ? '' : 's'} from{' '}
              <span className="tabular-nums">{catalogRows.length}</span> copies in the stacks.
            </span>
            {(catalogQuery || selectedGenre || availFilter !== 'all') && (
              <Button type="button" variant="link" size="sm" onClick={resetFilters}>
                Reset filters
              </Button>
            )}
          </div>

          {loadingCatalog ? (
            catalogView === 'grid' ? <CatalogGridSkeleton /> : <CatalogTableSkeleton />
          ) : filteredTitles.length === 0 ? (
            <Panel padding="sm">
              <EmptyState
                icon={BookOpen}
                title="No matching titles"
                description="Broaden your keywords or clear the active genre and availability filters."
                actionText="Reset filters"
                onAction={resetFilters}
              />
            </Panel>
          ) : catalogView === 'grid' ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredTitles.map((book) => {
                const total = book.copies.length;
                const available = book.copies.filter(
                  (c) => (c.status || '').toLowerCase() === 'available'
                ).length;
                const isRecommended = recommendedTitles.has(book.title.trim().toLowerCase());
                return (
                  <article
                    key={`${book.title}-${book.author}`}
                    className={cn(
                      'card-hover group flex flex-col justify-between rounded-xl border bg-surface p-4',
                      isRecommended ? 'border-accent/45' : 'border-line'
                    )}
                  >
                    <div>
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                          <GenreBadges genre={book.genre} badgeClassName="max-w-full whitespace-normal break-words text-left" />
                          {isRecommended && (
                            <Badge variant="info">
                              <Sparkles className="size-3" aria-hidden="true" />
                              For you
                            </Badge>
                          )}
                        </div>
                        <Badge variant={available > 0 ? 'success' : 'warning'}>
                          <span className="tabular-nums">
                            {available > 0 ? `${available}/${total} on shelf` : 'All on loan'}
                          </span>
                        </Badge>
                      </div>

                      <div className="mt-4 flex items-start gap-3.5">
                        <SpineCover
                          title={book.title}
                          genre={book.genre}
                          src={book.cover}
                          size="md"
                          className="shrink-0 transition-transform duration-200 group-hover:-translate-y-0.5"
                        />
                        <div className="min-w-0 flex-1">
                          <h2 className="line-clamp-2 font-display text-sm font-semibold leading-snug tracking-tight text-ink">
                            {book.title}
                          </h2>
                          <p className="mt-0.5 truncate text-xs text-ink-muted">{book.author}</p>
                          <span className="mt-2.5 inline-flex items-center gap-1 rounded-md border border-line bg-surface-subtle px-2 py-0.5 font-sans text-[11px] font-medium text-ink-muted">
                            <MapPin className="size-3 shrink-0 text-accent-ink" aria-hidden="true" />
                            <span>{book.classification}</span>
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3">
                      <span className="text-xs font-medium tabular-nums text-ink-muted">
                        {total} {total === 1 ? 'copy' : 'copies'}
                      </span>
                      {isAuthed ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => nav(`/catalog/book/${book.id}`)}
                        >
                          Inspect copies
                        </Button>
                      ) : (
                        <span className="text-xs font-medium text-ink-muted">
                          {available > 0 ? 'Ask desk to borrow' : 'All copies out'}
                        </span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-line bg-surface">
              <Table className="min-w-[680px]">
                <TableHeader>
                  <TableRow>
                    <TableHead>Book &amp; author</TableHead>
                    <TableHead>Genre</TableHead>
                    <TableHead>Shelf location</TableHead>
                    <TableHead>Availability</TableHead>
                    <TableHead className="text-right">{isAuthed ? 'Action' : 'Copies'}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredTitles.map((book) => {
                    const total = book.copies.length;
                    const available = book.copies.filter(
                      (c) => (c.status || '').toLowerCase() === 'available'
                    ).length;
                    const isRecommended = recommendedTitles.has(
                      book.title.trim().toLowerCase()
                    );
                    return (
                      <TableRow
                        key={`${book.title}-${book.author}`}
                        className={isRecommended ? 'bg-accent-soft/20' : undefined}
                      >
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <SpineCover
                              title={book.title}
                              genre={book.genre}
                              src={book.cover}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 font-display text-sm font-semibold text-ink">
                                {book.title}
                                {isRecommended && (
                                  <Sparkles
                                    className="size-3.5 shrink-0 text-accent-ink"
                                    aria-label="Recommended for you"
                                  />
                                )}
                              </div>
                              <div className="truncate text-xs text-ink-muted">{book.author}</div>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <GenreBadges genre={book.genre} />
                        </TableCell>
                        <TableCell>
                          <span className="font-sans text-xs font-medium text-ink-muted">
                            {book.classification}
                          </span>
                        </TableCell>
                        <TableCell>
                          <Badge variant={available > 0 ? 'success' : 'warning'}>
                            <span className="tabular-nums">
                              {available > 0
                                ? `${available} of ${total} on shelf`
                                : 'All copies borrowed'}
                            </span>
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          {isAuthed ? (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => nav(`/catalog/book/${book.id}`)}
                            >
                              Copies (<span className="tabular-nums">{total}</span>)
                            </Button>
                          ) : (
                            <span className="text-xs font-medium tabular-nums text-ink-muted">
                              {total} {total === 1 ? 'copy' : 'copies'}
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
