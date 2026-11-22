import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen,
  LayoutGrid,
  List,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { api } from '../api.js';
import { cn } from '../lib/cn.js';
import { Cover, hue, initials } from '../cover.jsx';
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

/* Flat genre-coloured spine for titles without an uploaded cover. */
function SpineCover({ title, genre, src, size = 'md', className }) {
  if (src) return <Cover title={title} size={size} src={src} className={className} />;
  const h = hue(genre || title);
  const dims = {
    sm: 'h-11 w-8 text-[10px]',
    md: 'h-20 w-14 text-sm',
    lg: 'h-32 w-24 text-xl',
  }[size] || 'h-20 w-14 text-sm';
  return (
    <span
      aria-hidden="true"
      className={cn('inline-flex shrink-0 overflow-hidden rounded-sm border border-line shadow-xs', dims, className)}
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
            <TableHead>Book &amp; details</TableHead>
            <TableHead>Copies</TableHead>
            <TableHead>Genre</TableHead>
            <TableHead>Availability</TableHead>
            <TableHead className="text-right">Actions</TableHead>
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
                    <Skeleton className="h-3 w-24 rounded-sm" />
                  </div>
                </div>
              </TableCell>
              <TableCell><Skeleton className="h-5 w-16 rounded-sm" /></TableCell>
              <TableCell><Skeleton className="h-5 w-20 rounded-full" /></TableCell>
              <TableCell><Skeleton className="h-5 w-20 rounded-full" /></TableCell>
              <TableCell className="text-right"><Skeleton className="ml-auto h-7 w-14 rounded-sm" /></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export default function Catalog() {
  const navigate = useNavigate();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [genreFilter, setGenreFilter] = useState('');
  const [viewMode, setViewMode] = useState(() => localStorage.getItem('catalog_view') || 'grid');

  const fetchCatalog = () => {
    api('/api/catalog')
      .then((d) => {
        if (Array.isArray(d)) setRows(d);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchCatalog();
  }, []);

  const setAndSaveView = (mode) => {
    setViewMode(mode);
    localStorage.setItem('catalog_view', mode);
  };

  const genres = Array.from(new Set(rows.map((r) => r.genre).filter(Boolean))).sort();

  const list = rows.filter((r) => {
    const matchQuery = (r.title + ' ' + r.author + ' ' + (r.copyCode || '')).toLowerCase().includes(q.toLowerCase());
    const matchStatus =
      !statusFilter ||
      (statusFilter === 'Available' ? r.status === 'Available' : r.status !== 'Available');
    const matchGenre = !genreFilter || r.genre === genreFilter;
    return matchQuery && matchStatus && matchGenre;
  });

  // ponytail: one card/row per title family (case-insensitive); copies live on the detail page
  const normTitle = (t) => (t || '').trim().toLowerCase();
  const groups = [];
  const byTitle = new Map();
  list.forEach((r) => {
    const key = normTitle(r.title);
    let g = byTitle.get(key);
    if (!g) {
      g = { key, id: r.id, title: r.title, author: r.author, genre: r.genre, cover: r.cover, copies: [] };
      byTitle.set(key, g);
      groups.push(g);
    }
    g.copies.push(r);
  });

  const availCount = (copies) => copies.filter((c) => c.status === 'Available').length;
  const available = (copies) => availCount(copies) > 0;

  return (
    <div className="space-y-6 text-ink">
      {/* Masthead — the page's single serif moment. */}
      <header className="flex flex-col justify-between gap-4 rounded-md border border-line bg-surface p-5 shadow-card sm:flex-row sm:items-center sm:p-6">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-accent">
            Book inventory &amp; physical copies
          </p>
          <h1 className="font-serif text-3xl font-semibold leading-tight tracking-tight text-ink sm:text-[2rem]">
            Library catalog
          </h1>
          <p className="max-w-2xl text-xs leading-relaxed text-muted-foreground">
            Browse the collection by title, author, or accession barcode. Open a title to inspect its
            copies, condition grades, and printable QR spine labels.
          </p>
        </div>
        <Button onClick={() => navigate('/catalog/new')} className="self-start sm:self-auto">
          <Plus className="size-4" />
          Add new book
        </Button>
      </header>

      {/* Control toolbar */}
      <Panel className="space-y-4 p-4 sm:p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-md">
            <Input
              placeholder="Search title, author, or copy barcode…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="pl-9"
            />
            <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" />
            {q && (
              <button type="button" onClick={() => setQ('')} aria-label="Clear search" className="absolute right-2.5 top-2.5 text-muted-foreground transition-colors hover:text-accent">
                <X className="size-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center rounded-sm border border-line bg-canvas p-1" role="group" aria-label="Filter by availability">
              {[
                { key: '', label: `All (${groups.length})` },
                { key: 'Available', label: 'Available' },
                { key: 'On loan', label: 'On loan' },
              ].map((tab) => (
                <button
                  key={tab.key || 'all'}
                  type="button"
                  onClick={() => setStatusFilter(tab.key)}
                  className={cn(
                    'rounded-sm px-2.5 py-1 text-xs font-medium transition-colors',
                    statusFilter === tab.key ? 'bg-surface text-accent shadow-xs' : 'text-muted-foreground hover:text-ink'
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {genres.length > 0 && (
              <select
                value={genreFilter}
                onChange={(e) => setGenreFilter(e.target.value)}
                aria-label="Filter by genre"
                className="rounded-sm border border-line bg-canvas px-3 py-1.5 text-xs font-medium text-ink shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25"
              >
                <option value="">All genres</option>
                {genres.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
            )}

            <div className="flex items-center rounded-sm border border-line bg-canvas p-1" role="group" aria-label="Catalog view mode">
              <button
                type="button"
                onClick={() => setAndSaveView('grid')}
                title="Card grid view"
                aria-label="Card grid view"
                aria-pressed={viewMode === 'grid'}
                className={cn(
                  'flex size-7 items-center justify-center rounded-sm transition-colors',
                  viewMode === 'grid' ? 'bg-surface text-accent shadow-xs' : 'text-muted-foreground hover:text-ink'
                )}
              >
                <LayoutGrid className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => setAndSaveView('table')}
                title="Dense table view"
                aria-label="Dense table view"
                aria-pressed={viewMode === 'table'}
                className={cn(
                  'flex size-7 items-center justify-center rounded-sm transition-colors',
                  viewMode === 'table' ? 'bg-surface text-accent shadow-xs' : 'text-muted-foreground hover:text-ink'
                )}
              >
                <List className="size-4" />
              </button>
            </div>

            <Badge variant="neutral">{groups.length} showing</Badge>
          </div>
        </div>
      </Panel>

      {/* Results */}
      {loading ? (
        viewMode === 'grid' ? <CatalogGridSkeleton /> : <CatalogTableSkeleton />
      ) : list.length > 0 ? (
        viewMode === 'grid' ? (
          <div className="animate-fade-in grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {groups.map((g) => (
              <article
                key={g.key}
                role="button"
                tabIndex={0}
                onClick={() => navigate(`/catalog/book/${g.id}`)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate(`/catalog/book/${g.id}`); } }}
                className="card-hover group flex cursor-pointer flex-col justify-between gap-4 rounded-md border border-line bg-surface p-5 shadow-card"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <SpineCover title={g.title} genre={g.genre} src={g.cover} size="md" className="transition-transform duration-200 group-hover:-translate-y-0.5" />
                    <div className="flex flex-col items-end gap-1.5">
                      <Badge variant={available(g.copies) ? 'success' : 'neutral'} statusDot>
                        {available(g.copies) ? 'Available' : 'Borrowed'}
                      </Badge>
                      <span className="rounded-sm border border-line bg-canvas px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                        {g.copies.length} {g.copies.length === 1 ? 'copy' : 'copies'}
                      </span>
                    </div>
                  </div>
                  <div>
                    <h2 className="line-clamp-1 text-sm font-bold text-ink transition-colors group-hover:text-accent" title={g.title}>{g.title}</h2>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">{g.author}</p>
                    <span className="mt-2 inline-flex rounded-full border border-line bg-canvas px-2 py-0.5 text-[10px] text-muted-foreground">
                      {g.genre || 'General'}
                    </span>
                  </div>
                </div>
                <div className="flex items-center justify-end border-t border-line pt-3">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={(e) => { e.stopPropagation(); navigate(`/catalog/book/${g.id}`); }}
                  >
                    <BookOpen className="size-3.5 text-accent" />
                    View copies
                  </Button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="animate-fade-in overflow-hidden rounded-md border border-line bg-surface shadow-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Book title &amp; author</TableHead>
                  <TableHead>Copies</TableHead>
                  <TableHead>Genre</TableHead>
                  <TableHead>Availability</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {groups.map((g) => (
                  <TableRow key={g.key} className="group">
                    <TableCell>
                      <div className="flex min-w-0 items-center gap-3">
                        <SpineCover title={g.title} genre={g.genre} src={g.cover} size="sm" />
                        <div className="min-w-0 max-w-[320px]">
                          <button
                            type="button"
                            onClick={() => navigate(`/catalog/book/${g.id}`)}
                            title={g.title}
                            className="block max-w-full truncate text-left text-sm font-semibold text-ink transition-colors group-hover:text-accent"
                          >
                            {g.title}
                          </button>
                          <p className="truncate text-xs text-muted-foreground">{g.author}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <span className="inline-flex items-center rounded-sm border border-line bg-canvas px-2 py-1 text-xs font-semibold text-ink">
                        {g.copies.length} {g.copies.length === 1 ? 'copy' : 'copies'}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span className="rounded-full border border-line bg-canvas px-2.5 py-0.5 text-xs text-muted-foreground">
                        {g.genre || 'General'}
                      </span>
                    </TableCell>
                    <TableCell>
                      <Badge variant={available(g.copies) ? 'success' : 'neutral'} statusDot>
                        {available(g.copies) ? 'Available' : 'Borrowed'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="outline" onClick={() => navigate(`/catalog/book/${g.id}`)}>
                        <BookOpen className="size-3.5 text-accent" />
                        View
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )
      ) : (
        <Panel className="p-4 sm:p-4">
          <EmptyState
            icon={BookOpen}
            title="No books found"
            description="No titles match the current search or filter selection. Reset the filters to see the full collection."
            actionText="Reset search"
            onAction={() => { setQ(''); setStatusFilter(''); setGenreFilter(''); }}
          />
        </Panel>
      )}
    </div>
  );
}
