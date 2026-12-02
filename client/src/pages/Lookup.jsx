import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Compass,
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
import { Cover } from '../cover.jsx';
import { Badge } from '../components/ui/badge.jsx';
import { Button } from '../components/ui/button.jsx';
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

function Panel({ className, children }) {
  return (
    <section className={cn('min-w-0 rounded-md border border-line bg-surface p-5 shadow-card sm:p-6', className)}>
      {children}
    </section>
  );
}

/* Flat, restrained skeleton suites — shared paper shimmer, no floating cards. */
function CatalogGridSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" aria-busy="true" aria-label="Loading catalog cards">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="space-y-4 rounded-md border border-line bg-surface p-5 shadow-card">
          <div className="flex items-start justify-between gap-3">
            <SkeletonCover size="md" />
            <div className="flex flex-col items-end gap-2">
              <Skeleton className="h-5 w-16 rounded-full" />
              <Skeleton className="h-4 w-20 rounded-sm" />
            </div>
          </div>
          <div className="space-y-2">
            <Skeleton className="h-4 w-4/5 rounded-sm" />
            <Skeleton className="h-3 w-1/2 rounded-sm" />
            <Skeleton className="h-4 w-16 rounded-full" />
          </div>
          <div className="flex items-center justify-between border-t border-line pt-3">
            <Skeleton className="h-7 w-20 rounded-sm" />
            <Skeleton className="h-7 w-14 rounded-sm" />
          </div>
        </div>
      ))}
    </div>
  );
}

function CatalogTableSkeleton() {
  return (
    <div className="overflow-hidden rounded-md border border-line bg-surface shadow-card" aria-busy="true" aria-label="Loading catalog table">
      <Table>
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
              <TableCell className="text-right"><Skeleton className="ml-auto h-7 w-20 rounded-sm" /></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function PatronPassSkeleton() {
  return (
    <div className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]" aria-busy="true" aria-label="Loading borrower pass">
      <Panel className="space-y-5">
        <div className="flex items-center justify-between border-b border-line pb-4">
          <div className="flex items-center gap-3">
            <Skeleton className="size-12 rounded-sm" />
            <div className="space-y-1.5">
              <Skeleton className="h-4 w-32 rounded-sm" />
              <Skeleton className="h-3 w-24 rounded-sm" />
            </div>
          </div>
          <Skeleton className="h-5 w-24 rounded-full" />
        </div>
        <Skeleton className="h-4 w-40 rounded-sm" />
        <div className="space-y-2 rounded-sm border border-line p-4">
          {Array.from({ length: 2 }).map((_, i) => (
            <div key={i} className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <SkeletonCover size="sm" />
                <div className="space-y-1.5">
                  <Skeleton className="h-4 w-36 rounded-sm" />
                  <Skeleton className="h-3 w-16 rounded-sm" />
                </div>
              </div>
              <Skeleton className="h-5 w-20 rounded-full" />
            </div>
          ))}
        </div>
      </Panel>
      <Panel className="space-y-5">
        <div className="flex items-center gap-3 border-b border-line pb-4">
          <Skeleton className="size-9 rounded-sm" />
          <div className="space-y-1.5">
            <Skeleton className="h-4 w-32 rounded-sm" />
            <Skeleton className="h-3 w-48 rounded-sm" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3.5">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex flex-col items-center gap-3 rounded-sm border border-line bg-canvas p-3.5">
              <SkeletonCover size="md" />
              <Skeleton className="h-3 w-24 rounded-sm" />
              <Skeleton className="h-2.5 w-16 rounded-sm" />
              <Skeleton className="h-7 w-full rounded-sm" />
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}

export default function Lookup() {
  const nav = useNavigate();
  const [activeTab, setActiveTab] = useState('catalog'); // 'catalog' | 'patron'

  // Public catalog explorer state
  const [catalogRows, setCatalogRows] = useState([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogQuery, setCatalogQuery] = useState('');
  const [selectedGenre, setSelectedGenre] = useState('');
  const [availFilter, setAvailFilter] = useState('all'); // all | available | borrowed
  const [catalogView, setCatalogView] = useState('grid'); // grid | table

  // Patron self-service pass state
  const [patronCode, setPatronCode] = useState('P-0001');
  const [patronData, setPatronData] = useState(null);
  const [patronBusy, setPatronBusy] = useState(false);

  useEffect(() => {
    api('/api/catalog')
      .then((data) => {
        if (Array.isArray(data)) setCatalogRows(data);
      })
      .catch(() => {})
      .finally(() => setLoadingCatalog(false));
  }, []);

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
          copies: [],
        });
      }
      map.get(key).copies.push(item);
    }
    return Array.from(map.values());
  }, [catalogRows]);

  const genres = useMemo(
    () => Array.from(new Set(catalogRows.map((r) => r.genre).filter(Boolean))).sort(),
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
        const matchGenre = !selectedGenre || book.genre === selectedGenre;
        const available = book.copies.filter(
          (c) => (c.status || '').toLowerCase() === 'available'
        ).length;
        const matchAvail =
          availFilter === 'available'
            ? available > 0
            : availFilter === 'borrowed'
            ? available === 0
            : true;
        return matchText && matchGenre && matchAvail;
      }),
    [groupedTitles, catalogQuery, selectedGenre, availFilter]
  );

  const handlePatronLookup = async (codeToUse) => {
    const code = (codeToUse || patronCode).trim();
    if (!code) return;
    setPatronBusy(true);
    try {
      const data = await api(`/api/patrons/${code}/recommendations`);
      setPatronData(data);
    } catch (e) {
      setPatronData({
        error:
          e.message === 'unreachable'
            ? 'Cannot reach the library server at localhost:4000.'
            : e.message,
      });
    }
    setPatronBusy(false);
  };

  const jumpToCatalogSearch = (title) => {
    setCatalogQuery(title);
    setSelectedGenre('');
    setAvailFilter('all');
    setActiveTab('catalog');
  };

  const resetFilters = () => {
    setCatalogQuery('');
    setSelectedGenre('');
    setAvailFilter('all');
  };

  const chip = (active) =>
    cn(
      'rounded-full px-3 py-1 text-xs font-medium transition-colors',
      active
        ? 'bg-accent text-accent-foreground shadow-xs'
        : 'bg-canvas text-muted-foreground hover:bg-accent-soft hover:text-ink'
    );

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Kiosk hero — flat ember ground, copper rule, Fraunces title. */}
      <header className="relative overflow-hidden rounded-md border border-[#8A5A22] bg-[#15110C] px-6 py-7 text-[#F6F3EE] shadow-elevated sm:px-10">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-[#C07A2C]/70" aria-hidden="true" />
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-sm border border-[#C07A2C]/60 text-[#D99A4B]">
            <Library className="size-5 stroke-[1.7]" />
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#D99A4B]">
              Sto. Tomas Municipal Library · Public Discovery Kiosk
            </p>
            <h1 className="mt-1 font-serif text-3xl font-semibold tracking-tight text-[#F6F3EE] sm:text-4xl">
              Find your next read.
            </h1>
            <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-[#C8BAA5]">
              Search the physical shelves, locate a call number, or open your borrower pass to
              review active loans and personalized reading recommendations.
            </p>
          </div>
        </div>

        <div className="mt-6 inline-flex rounded-sm border border-[#F6F3EE]/15 bg-[#F6F3EE]/[0.04] p-1" role="tablist" aria-label="Kiosk mode">
          {[
            { id: 'catalog', label: 'Catalog Explorer', Icon: Library },
            { id: 'patron', label: 'My Borrower Pass', Icon: User },
          ].map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeTab === id}
              onClick={() => setActiveTab(id)}
              className={cn(
                'inline-flex items-center gap-2 rounded-sm px-4 py-2 text-xs font-semibold transition-colors',
                activeTab === id
                  ? 'bg-[#F6F3EE] text-[#15110C] shadow-xs'
                  : 'text-[#C8BAA5] hover:bg-[#F6F3EE]/10 hover:text-[#F6F3EE]'
              )}
            >
              <Icon className="size-4" />
              {label}
            </button>
          ))}
        </div>
      </header>

      {activeTab === 'catalog' ? (
        <div className="space-y-5">
          {/* Floating search & filter console — lifted over the hero edge. */}
          <Panel className="relative -mt-2 border-accent/20 shadow-lifted">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" />
                <Input
                  aria-label="Search the catalog"
                  className="pl-9 pr-9"
                  placeholder="Search by title, author, genre, or call number…"
                  value={catalogQuery}
                  onChange={(e) => setCatalogQuery(e.target.value)}
                />
                {catalogQuery && (
                  <button
                    type="button"
                    onClick={() => setCatalogQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-2 flex size-5 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:text-accent"
                  >
                    <X className="size-4" />
                  </button>
                )}
              </div>
              <div className="inline-flex rounded-sm border border-line bg-canvas p-0.5" aria-label="Result layout">
                <Button
                  size="sm"
                  variant={catalogView === 'grid' ? 'soft' : 'ghost'}
                  onClick={() => setCatalogView('grid')}
                  aria-pressed={catalogView === 'grid'}
                >
                  <LayoutGrid className="size-3.5" /> Cards
                </Button>
                <Button
                  size="sm"
                  variant={catalogView === 'table' ? 'soft' : 'ghost'}
                  onClick={() => setCatalogView('table')}
                  aria-pressed={catalogView === 'table'}
                >
                  <List className="size-3.5" /> Table
                </Button>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
              <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                <Filter className="size-3.5" /> Filter
              </span>
              <button type="button" onClick={() => setAvailFilter('all')} className={chip(availFilter === 'all')}>All availability</button>
              <button type="button" onClick={() => setAvailFilter('available')} className={chip(availFilter === 'available')}>On shelf</button>
              <button type="button" onClick={() => setAvailFilter('borrowed')} className={chip(availFilter === 'borrowed')}>Checked out</button>
              <span className="mx-1 h-4 w-px bg-line" aria-hidden="true" />
              <button type="button" onClick={() => setSelectedGenre('')} className={chip(!selectedGenre)}>All genres</button>
              {genres.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setSelectedGenre(selectedGenre === g ? '' : g)}
                  className={chip(selectedGenre === g)}
                >
                  {g}
                </button>
              ))}
            </div>
          </Panel>

          <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-muted-foreground">
            <span>
              Showing <strong className="text-ink">{filteredTitles.length}</strong> title
              {filteredTitles.length === 1 ? '' : 's'} from {catalogRows.length} copies in the stacks.
            </span>
            {(catalogQuery || selectedGenre || availFilter !== 'all') && (
              <Button type="button" variant="link" size="sm" onClick={resetFilters}>Reset filters</Button>
            )}
          </div>

          {loadingCatalog ? (
            catalogView === 'grid' ? <CatalogGridSkeleton /> : <CatalogTableSkeleton />
          ) : filteredTitles.length === 0 ? (
            <Panel>
              <EmptyState
                icon={BookOpen}
                title="No matching titles"
                description="Broaden your keywords or clear the active genre and availability filters."
              />
            </Panel>
          ) : catalogView === 'grid' ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredTitles.map((book) => {
                const total = book.copies.length;
                const available = book.copies.filter(
                  (c) => (c.status || '').toLowerCase() === 'available'
                ).length;
                return (
                  <article
                    key={`${book.title}-${book.author}`}
                    className="group flex flex-col rounded-md border border-line bg-surface p-5 shadow-card transition-colors hover:border-accent/50"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <Badge variant="neutral" className="text-[10px]">{book.genre}</Badge>
                      <Badge variant={available > 0 ? 'success' : 'warning'} className="text-[10px]">
                        {available > 0 ? `${available}/${total} on shelf` : 'All on loan'}
                      </Badge>
                    </div>
                    <div className="mt-4 flex items-start gap-3">
                      <Cover title={book.title} size="md" className="shrink-0 transition-transform group-hover:scale-105" />
                      <div className="min-w-0 flex-1">
                        <h2 className="text-sm font-semibold leading-snug text-ink line-clamp-2">{book.title}</h2>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">{book.author}</p>
                        <span className="mt-2 inline-flex items-center gap-1 rounded-sm bg-canvas px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                          <MapPin className="size-3 text-accent" /> {book.classification}
                        </span>
                      </div>
                    </div>
                    <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
                      <span className="text-[11px] text-muted-foreground">
                        {total} physical {total === 1 ? 'copy' : 'copies'}
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => nav(`/catalog/book/${book.id}`)}
                      >
                        Inspect copies
                      </Button>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="overflow-hidden rounded-md border border-line bg-surface shadow-card">
              <Table>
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
                  {filteredTitles.map((book) => {
                    const total = book.copies.length;
                    const available = book.copies.filter(
                      (c) => (c.status || '').toLowerCase() === 'available'
                    ).length;
                    return (
                      <TableRow key={`${book.title}-${book.author}`}>
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <Cover title={book.title} size="sm" />
                            <div>
                              <div className="text-sm font-semibold text-ink">{book.title}</div>
                              <div className="text-xs text-muted-foreground">{book.author}</div>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell><Badge variant="neutral">{book.genre}</Badge></TableCell>
                        <TableCell><span className="font-mono text-xs text-muted-foreground">{book.classification}</span></TableCell>
                        <TableCell>
                          <Badge variant={available > 0 ? 'success' : 'warning'}>
                            {available > 0 ? `${available} of ${total} on shelf` : 'All copies borrowed'}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button size="sm" variant="outline" onClick={() => nav(`/catalog/book/${book.id}`)}>
                            Copies ({total})
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {/* Floating patron-code console. */}
          <Panel className="relative -mt-2 space-y-4 border-accent/20 shadow-lifted">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-accent">Patron barcode / card ID</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Scan your card or enter your patron code (for example, P-0001) to open your pass.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="relative flex-1">
                <User className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" />
                <Input
                  aria-label="Patron code"
                  className="pl-9 pr-9 font-mono"
                  placeholder="e.g. P-0001"
                  value={patronCode}
                  onChange={(e) => setPatronCode(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handlePatronLookup()}
                />
                {patronCode && (
                  <button
                    type="button"
                    aria-label="Clear patron code"
                    onClick={() => setPatronCode('')}
                    className="absolute right-2.5 top-2 flex size-5 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:text-accent"
                  >
                    <X className="size-4" />
                  </button>
                )}
              </div>
              <Button onClick={() => handlePatronLookup()} disabled={patronBusy || !patronCode.trim()}>
                <Search className="size-4" />
                {patronBusy ? 'Verifying…' : 'Open my pass'}
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span>Try a demo account:</span>
              {['P-0001', 'P-0002', 'P-0003'].map((demo) => (
                <button
                  key={demo}
                  type="button"
                  onClick={() => {
                    setPatronCode(demo);
                    handlePatronLookup(demo);
                  }}
                  className="rounded-sm border border-line bg-canvas px-2 py-0.5 font-mono text-ink transition-colors hover:bg-accent-soft"
                >
                  {demo}
                </button>
              ))}
            </div>
            {patronData?.error && (
              <div role="alert" className="flex items-center gap-2 rounded-sm border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                <AlertCircle className="size-4 shrink-0" /> {patronData.error}
              </div>
            )}
          </Panel>

          {patronBusy ? (
            <PatronPassSkeleton />
          ) : patronData && !patronData.error ? (
            <div className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
              {/* Active-loan pass */}
              <Panel className="space-y-5">
                <div className="flex items-center justify-between border-b border-line pb-4">
                  <div className="flex items-center gap-3">
                    <span aria-hidden="true" className="flex size-12 items-center justify-center rounded-sm border border-line bg-accent-soft font-serif text-lg font-semibold text-accent">
                      {patronData.patron.name[0]}
                    </span>
                    <div>
                      <h2 className="text-sm font-semibold text-ink">{patronData.patron.name}</h2>
                      <p className="font-mono text-xs text-muted-foreground">
                        {patronData.patron.code} · Active member
                      </p>
                    </div>
                  </div>
                  <Badge variant="success" statusDot>Verified pass</Badge>
                </div>

                <div>
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Currently borrowed ({patronData.activeLoans.length})
                    </h3>
                    {patronData.activeLoans.length > 0 && (
                      <span className="text-[10px] text-muted-foreground">Due dates are enforced</span>
                    )}
                  </div>
                  {patronData.activeLoans.length > 0 ? (
                    <div className="overflow-hidden rounded-sm border border-line">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Book title</TableHead>
                            <TableHead>Due date</TableHead>
                            <TableHead className="text-right">Timeline</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {patronData.activeLoans.map((l) => {
                            const status = getDueStatus(l.dueAt);
                            return (
                              <TableRow key={l.id}>
                                <TableCell>
                                  <div className="flex items-center gap-2.5">
                                    <Cover title={l.title} size="sm" />
                                    <div>
                                      <span className="block text-sm font-semibold text-ink">{l.title}</span>
                                      <span className="font-mono text-[10px] text-muted-foreground">{l.copyCode || 'Copy assigned'}</span>
                                    </div>
                                  </div>
                                </TableCell>
                                <TableCell className="text-xs text-muted-foreground">{fmt(l.dueAt)}</TableCell>
                                <TableCell className="text-right"><Badge variant={status.variant}>{status.label}</Badge></TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </div>
                  ) : (
                    <div className="rounded-sm border border-dashed border-line py-8 text-center">
                      <CheckCircle2 className="mx-auto mb-2 size-7 text-success" />
                      <p className="text-sm font-semibold text-ink">No active loans</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">You are clear to borrow a new title.</p>
                    </div>
                  )}
                </div>
              </Panel>

              {/* Recommendation gallery */}
              <Panel className="space-y-5">
                <div className="flex items-center gap-3 border-b border-line pb-4">
                  <div className="flex size-9 items-center justify-center rounded-sm bg-accent-soft text-accent">
                    <Sparkles className="size-4" />
                  </div>
                  <div>
                    <h2 className="font-serif text-lg font-semibold text-ink">Picked for you</h2>
                    <p className="text-xs text-muted-foreground">Recommendations from your circulation history.</p>
                  </div>
                </div>
                {Array.isArray(patronData.recommendations) && patronData.recommendations.length > 0 ? (
                  <div className="grid grid-cols-2 gap-3.5">
                    {patronData.recommendations.map((r) => (
                      <div
                        key={r.id}
                        className="flex flex-col items-center rounded-sm border border-line bg-canvas p-3.5 text-center transition-colors hover:border-accent/50"
                      >
                        <Cover title={r.title} size="md" />
                        <p className="mt-2.5 text-xs font-semibold text-ink line-clamp-2 leading-tight">{r.title}</p>
                        <p className="mt-0.5 text-[10px] text-muted-foreground line-clamp-1">{r.author || r.genre || 'From the collection'}</p>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => jumpToCatalogSearch(r.title)}
                          className="mt-3 h-7 w-full text-[11px] text-accent hover:bg-accent-soft"
                        >
                          Find on shelf
                        </Button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-sm border border-dashed border-line py-12 text-center text-xs text-muted-foreground">
                    <Compass className="mx-auto mb-2 size-7 text-muted-foreground/60" />
                    No personalized recommendations generated yet.
                  </div>
                )}
              </Panel>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
