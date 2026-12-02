import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  LayoutGrid,
  List,
  MoreVertical,
  Pencil,
  Plus,
  Search,
  Tags,
  Archive,
  ArchiveRestore,
  X,
} from 'lucide-react';
import { api } from '../api.js';
import { cn } from '../lib/cn.js';
import { isAdmin } from '../lib/session.js';
import { Badge } from '../components/ui/badge.jsx';
import { SpineCover } from '../components/ui/book-cover.jsx';
import { Button, buttonVariants } from '../components/ui/button.jsx';
import { Dialog } from '../components/ui/dialog.jsx';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../components/ui/dropdown-menu.jsx';
import { EmptyState } from '../components/ui/empty-state.jsx';
import { GenreBadges } from '../components/ui/genre-badges.jsx';
import { hasGenre, uniqueGenres } from '../lib/genres.js';
import { Input } from '../components/ui/input.jsx';
import { SearchSelect } from '../components/ui/search-select.jsx';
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

const STATUS_TABS = [
  { key: '', label: 'All' },
  { key: 'Available', label: 'Available' },
  { key: 'On loan', label: 'On loan' },
];

const PAGE_SIZE = 12;

function CatalogGridSkeleton() {
  return (
    <div
      className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
      aria-busy="true"
      aria-label="Loading catalog cards"
    >
      {Array.from({ length: 6 }).map((_, i) => (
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
          <div className="space-y-2 border-t border-line pt-3">
            <Skeleton className="h-1.5 w-full rounded-full" />
            <div className="flex items-center justify-between">
              <Skeleton className="h-3.5 w-20 rounded-sm" />
              <Skeleton className="h-8 w-24 rounded-md" />
            </div>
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
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Book &amp; author</TableHead>
            <TableHead>Call / copy code</TableHead>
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
                    <Skeleton className="h-4 w-40 rounded-sm" />
                    <Skeleton className="h-3 w-24 rounded-sm" />
                  </div>
                </div>
              </TableCell>
              <TableCell><Skeleton className="h-4 w-24 rounded-sm" /></TableCell>
              <TableCell><Skeleton className="h-5 w-20 rounded-full" /></TableCell>
              <TableCell><Skeleton className="h-5 w-24 rounded-full" /></TableCell>
              <TableCell className="text-right"><Skeleton className="ml-auto h-8 w-20 rounded-md" /></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function groupByTitle(items) {
  const normTitle = (t) => (t || '').trim().toLowerCase();
  const groups = [];
  const byTitle = new Map();
  items.forEach((r) => {
    const key = normTitle(r.title);
    let g = byTitle.get(key);
    if (!g) {
      g = {
        key,
        id: r.id,
        title: r.title,
        author: r.author,
        genre: r.genre,
        cover: r.coverUrl,
        classification: r.classification,
        copies: [],
      };
      byTitle.set(key, g);
      groups.push(g);
    }
    if (r.copyCode) g.copies.push(r);
  });
  return groups;
}

export default function Catalog() {
  const navigate = useNavigate();
  const admin = isAdmin();
  const toast = useToast();
  const [archiving, setArchiving] = useState(null);
  const [archiveBusy, setArchiveBusy] = useState(false);
  const [archiveError, setArchiveError] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [restoringId, setRestoringId] = useState(null);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [genreFilter, setGenreFilter] = useState('');
  const [viewMode, setViewMode] = useState(() => localStorage.getItem('catalog_view') || 'grid');
  const [page, setPage] = useState(1);
  const [managedGenres, setManagedGenres] = useState([]);

  useEffect(() => {
    let live = true;
    api('/api/genres')
      .then((d) => {
        if (live && Array.isArray(d)) setManagedGenres(d);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    let live = true;
    api(showArchived ? '/api/catalog?archived=1' : '/api/catalog')
      .then((d) => {
        if (live && Array.isArray(d)) setRows(d);
      })
      .catch(() => {})
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [showArchived]);

  const toggleArchived = () => {
    setLoading(true);
    setRows([]);
    setPage(1);
    setStatusFilter('');
    setGenreFilter('');
    setShowArchived((v) => !v);
  };

  const restoreBook = async (g) => {
    setRestoringId(g.id);
    try {
      await api(`/api/catalog/${encodeURIComponent(g.id)}/unarchive`, { method: 'POST' });
      setRows((prev) => prev.filter((r) => r.id !== g.id));
      toast.success(`“${g.title}” unarchived successfully.`);
    } catch (e) {
      toast.error(e.message === 'unreachable' ? 'Cannot reach the server at localhost:4000.' : e.message || 'Could not unarchive this book.');
    } finally {
      setRestoringId(null);
    }
  };

  const setAndSaveView = (mode) => {
    setViewMode(mode);
    localStorage.setItem('catalog_view', mode);
  };

  const confirmArchive = async () => {
    if (!archiving) return;
    setArchiveBusy(true);
    setArchiveError('');
    try {
      await api(`/api/catalog/${encodeURIComponent(archiving.id)}/archive`, { method: 'POST' });
      setRows((prev) => prev.filter((r) => r.id !== archiving.id));
      toast.success(`“${archiving.title}” archived successfully.`);
      setArchiving(null);
    } catch (e) {
      setArchiveError(
        e.message === 'unreachable' ? 'Cannot reach the server at localhost:4000.' : e.message || 'Could not archive this book.'
      );
    } finally {
      setArchiveBusy(false);
    }
  };

  // Every managed genre is offered (even ones no book uses yet), plus any genre found on a book.
  const genreOptions = (() => {
    const counts = new Map(managedGenres.map((g) => [g.name.toLowerCase(), { name: g.name, books: g.books }]));
    uniqueGenres(rows.map((r) => r.genre)).forEach((name) => {
      if (!counts.has(name.toLowerCase())) counts.set(name.toLowerCase(), { name, books: 0 });
    });
    return Array.from(counts.values())
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((g) => ({ value: g.name, label: g.name, hint: g.books }));
  })();
  // Group by title first so multi-copy availability reflects true inventory under every filter.
  const allGroups = groupByTitle(rows);
  const totalCopies = rows.filter((r) => r.copyCode).length;
  const availCount = (copies) => copies.filter((c) => c.status === 'Available').length;
  const query = q.trim().toLowerCase();

  const groups = allGroups.filter((g) => {
    const matchQuery =
      !query ||
      [g.title, g.author, g.classification, ...g.copies.map((c) => c.copyCode)].some((v) =>
        String(v || '').toLowerCase().includes(query)
      );
    const avail = availCount(g.copies);
    const matchStatus =
      !statusFilter ||
      (statusFilter === 'Available'
        ? avail > 0
        : g.copies.some((c) => c.status !== 'Available'));
    const matchGenre = !genreFilter || hasGenre(g.genre, genreFilter);
    return matchQuery && matchStatus && matchGenre;
  });

  const totalPages = Math.max(1, Math.ceil(groups.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const visibleGroups = groups.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const callOrCodeLabel = (g) => {
    if (g.classification) return g.classification;
    const firstCode = g.copies[0]?.copyCode;
    if (!firstCode) return 'No copies';
    return g.copies.length > 1 ? `${firstCode} +${g.copies.length - 1}` : firstCode;
  };

  return (
    <div className="space-y-6 text-ink">
      <PageHeader
        context="Book inventory & physical copies"
        title="Library catalog"
        description="Browse the collection by title, author, or accession barcode. Open a title to inspect its copies, condition grades, and printable QR spine labels."
        badge={
          <Badge variant="neutral">
            <span className="tabular-nums">{allGroups.length}</span>{' '}
            {allGroups.length === 1 ? 'title' : 'titles'} ·{' '}
            <span className="tabular-nums">{totalCopies}</span>{' '}
            {totalCopies === 1 ? 'copy' : 'copies'}
          </Badge>
        }
        actions={
          <>
            <Button variant="outline" onClick={() => navigate('/genres/new')}>
              <Tags className="size-4 text-accent-ink" aria-hidden="true" />
              Add genre
            </Button>
            <Button onClick={() => navigate('/catalog/new')}>
              <Plus className="size-4" aria-hidden="true" />
              Add book
            </Button>
          </>
        }
      />

      {/* Unified filter toolbar */}
      <Panel padding="sm">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:min-w-0 lg:max-w-md lg:flex-1">
            <Input
              placeholder="Search title, author, or copy barcode…"
              aria-label="Search catalog by title, author, or copy barcode"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              className="pl-9 pr-9"
            />
            <Search
              className="pointer-events-none absolute left-3 top-3 size-4 text-ink-muted"
              aria-hidden="true"
            />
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

          <div className="flex flex-wrap items-center gap-2 lg:shrink-0 lg:flex-nowrap">
            <div
              className="flex h-9 items-center gap-1 rounded-lg border border-line bg-surface-subtle p-1"
              role="group"
              aria-label="Filter by availability"
            >
              {STATUS_TABS.map((tab) => {
                const active = statusFilter === tab.key;
                return (
                  <button
                    key={tab.key || 'all'}
                    type="button"
                    onClick={() => {
                      setStatusFilter(tab.key);
                      setPage(1);
                    }}
                    aria-pressed={active}
                    className={cn(
                      'inline-flex h-full items-center rounded-md px-2.5 text-xs font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25',
                      active
                        ? 'bg-surface text-accent-ink shadow-xs'
                        : 'text-ink-muted hover:text-ink'
                    )}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {genreOptions.length > 0 && (
              <SearchSelect
                value={genreFilter}
                onChange={(v) => {
                  setGenreFilter(v);
                  setPage(1);
                }}
                options={genreOptions}
                allLabel="All genres"
                ariaLabel="Filter by genre"
                searchPlaceholder="Search genres…"
                emptyText="No genres match"
              />
            )}

            {admin && (
              <Button
                variant={showArchived ? 'default' : 'outline'}
                className="size-9 px-0"
                size="icon"
                onClick={toggleArchived}
                aria-pressed={showArchived}
                aria-label="Archived books"
                title="Archived books"
              >
                <Archive className="size-4" aria-hidden="true" />
              </Button>
            )}

            <div
              className="flex h-9 items-center gap-1 rounded-lg border border-line bg-surface-subtle p-1"
              role="group"
              aria-label="Catalog view mode"
            >
              <button
                type="button"
                onClick={() => setAndSaveView('grid')}
                title="Card grid view"
                aria-label="Card grid view"
                aria-pressed={viewMode === 'grid'}
                className={cn(
                  'flex h-full w-7 items-center justify-center rounded-md transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25',
                  viewMode === 'grid'
                    ? 'bg-surface text-accent-ink shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                )}
              >
                <LayoutGrid className="size-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setAndSaveView('table')}
                title="Table view"
                aria-label="Table view"
                aria-pressed={viewMode === 'table'}
                className={cn(
                  'flex h-full w-7 items-center justify-center rounded-md transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25',
                  viewMode === 'table'
                    ? 'bg-surface text-accent-ink shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                )}
              >
                <List className="size-4" aria-hidden="true" />
              </button>
            </div>

          </div>
        </div>
      </Panel>

      {/* Results */}
      {loading ? (
        viewMode === 'grid' ? <CatalogGridSkeleton /> : <CatalogTableSkeleton />
      ) : groups.length > 0 ? (
        <>
          {viewMode === 'grid' ? (
          /* 3 columns, not 4: each card carries three labelled action buttons and
             they need the width to sit on one row. */
          <div className="animate-fade-in grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visibleGroups.map((g) => {
              const total = g.copies.length;
              const avail = availCount(g.copies);
              const pct = total > 0 ? Math.round((avail / total) * 100) : 0;
              return (
                <article
                  key={g.key}
                  className="card-hover group relative flex flex-col justify-between gap-4 rounded-xl border border-line bg-surface p-5 focus-within:ring-[3px] focus-within:ring-accent/25"
                >
                  <div className="space-y-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <SpineCover
                        title={g.title}
                        genre={g.genre}
                        src={g.cover}
                        size="md"
                        className="transition-transform duration-200 group-hover:-translate-y-0.5"
                      />
                      <span className="rounded-md border border-line bg-surface-subtle px-2 py-0.5 font-sans text-[11px] font-medium text-ink-muted">
                        {callOrCodeLabel(g)}
                      </span>
                    </div>

                    <div className="min-w-0 space-y-1">
                      <h2
                        className="line-clamp-2 font-display text-sm font-semibold leading-snug tracking-tight text-ink transition-colors group-hover:text-accent-ink"
                        title={g.title}
                      >
                        {showArchived ? (
                          g.title
                        ) : (
                          <Link
                            to={`/catalog/book/${g.id}`}
                            className="after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none"
                          >
                            {g.title}
                          </Link>
                        )}
                      </h2>
                      <p className="truncate text-xs text-ink-muted">{g.author}</p>
                      <div className="pt-1">
                        <GenreBadges genre={g.genre} badgeClassName="text-[11px]" />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3 border-t border-line pt-3">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-ink-muted">Copies available</span>
                        <span className="font-medium tabular-nums text-ink">
                          {avail} / {total}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle">
                        <div
                          className={cn(
                            'h-full rounded-full transition-all duration-300',
                            avail > 0 ? 'bg-success' : 'bg-ink-muted/35'
                          )}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    {/* nowrap: three labelled buttons need ~284px, so the card grid
                        is capped at 3 columns (below) to leave room for one row. */}
                    <div className="relative flex flex-nowrap items-center justify-end gap-1.5">
                      {showArchived ? (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={restoringId === g.id}
                          onClick={() => restoreBook(g)}
                          aria-label={`Unarchive ${g.title}`}
                          className="whitespace-nowrap px-2"
                        >
                          <ArchiveRestore className="size-3.5 text-accent-ink" aria-hidden="true" />
                          {restoringId === g.id ? 'Restoring…' : 'Unarchive'}
                        </Button>
                      ) : (
                        <>
                      {admin && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setArchiving(g)}
                          aria-label={`Archive ${g.title}`}
                          className="whitespace-nowrap px-2 text-destructive-ink"
                        >
                          <Archive className="size-3.5" aria-hidden="true" />
                          Archive
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => navigate(`/catalog/book/${g.id}/edit`)}
                        aria-label={`Edit ${g.title}`}
                        className="whitespace-nowrap px-2"
                      >
                        <Pencil className="size-3.5" aria-hidden="true" />
                        Edit
                      </Button>
                      <span
                        aria-hidden="true"
                        className={cn(
                          buttonVariants({ size: 'sm', variant: 'outline' }),
                          'pointer-events-none whitespace-nowrap px-2'
                        )}
                      >
                        <BookOpen className="size-3.5 text-accent-ink" aria-hidden="true" />
                        View copies
                      </span>
                        </>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="animate-fade-in overflow-hidden rounded-xl border border-line bg-surface">
            <Table className="min-w-[680px]">
              <TableHeader>
                <TableRow>
                  <TableHead>Book &amp; author</TableHead>
                  <TableHead>Call / copy code</TableHead>
                  <TableHead>Genre</TableHead>
                  <TableHead>Availability</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleGroups.map((g) => {
                  const total = g.copies.length;
                  const avail = availCount(g.copies);
                  return (
                    <TableRow key={g.key} className="group">
                      <TableCell>
                        <div className="flex min-w-0 items-center gap-3">
                          <SpineCover title={g.title} genre={g.genre} src={g.cover} size="sm" />
                          <div className="min-w-0 max-w-[320px]">
                            <button
                              type="button"
                              disabled={showArchived}
                              onClick={() => navigate(`/catalog/book/${g.id}`)}
                              title={g.title}
                              className="block max-w-full truncate rounded-sm text-left font-display text-sm font-semibold text-ink transition-colors group-hover:text-accent-ink outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25"
                            >
                              {g.title}
                            </button>
                            <p className="truncate text-xs text-ink-muted">{g.author}</p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <span className="font-sans text-xs font-medium text-ink-muted">
                          {callOrCodeLabel(g)}
                        </span>
                      </TableCell>
                      <TableCell>
                        <GenreBadges genre={g.genre} />
                      </TableCell>
                      <TableCell>
                        <span className="text-xs font-medium tabular-nums text-ink-muted">
                          {avail}/{total}
                        </span>
                      </TableCell>
                      <TableCell className="text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              size="icon"
                              variant="ghost"
                              aria-label={`Actions for ${g.title}`}
                              className="size-8 text-ink-muted hover:text-ink"
                            >
                              <MoreVertical className="size-4" aria-hidden="true" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent>
                            {showArchived ? (
                              <DropdownMenuItem
                                disabled={restoringId === g.id}
                                onSelect={() => restoreBook(g)}
                              >
                                <ArchiveRestore className="size-3.5" aria-hidden="true" />
                                {restoringId === g.id ? 'Restoring…' : 'Unarchive'}
                              </DropdownMenuItem>
                            ) : (
                              <>
                                <DropdownMenuItem onSelect={() => navigate(`/catalog/book/${g.id}`)}>
                                  <BookOpen className="size-3.5" aria-hidden="true" />
                                  View
                                </DropdownMenuItem>
                                <DropdownMenuItem onSelect={() => navigate(`/catalog/book/${g.id}/edit`)}>
                                  <Pencil className="size-3.5" aria-hidden="true" />
                                  Edit
                                </DropdownMenuItem>
                                {admin && (
                                  <DropdownMenuItem
                                    onSelect={() => setArchiving(g)}
                                    className="text-destructive-ink data-[highlighted]:bg-destructive/[0.12] data-[highlighted]:text-destructive-ink"
                                  >
                                    <Archive className="size-3.5" aria-hidden="true" />
                                    Archive
                                  </DropdownMenuItem>
                                )}
                              </>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
          )}
          <Pagination
            page={currentPage}
            totalPages={totalPages}
            onPageChange={setPage}
            ariaLabel="Catalog pagination"
          />
        </>
      ) : (
        <Panel padding="sm">
          <EmptyState
            icon={BookOpen}
            title={showArchived ? 'No archived books' : 'No books found'}
            description={
              showArchived
                ? 'Books you archive will appear here so they can be restored.'
                : 'No titles match the current search or filter selection. Reset the filters to see the full collection.'
            }
            actionText="Reset search"
            onAction={() => {
              setQ('');
              setStatusFilter('');
              setGenreFilter('');
              setPage(1);
            }}
          />
        </Panel>
      )}

      <Dialog
        open={!!archiving}
        onClose={() => {
          if (!archiveBusy) {
            setArchiving(null);
            setArchiveError('');
          }
        }}
        className="max-w-md"
      >
        {archiving && (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <h2 className="font-display text-base font-semibold text-ink">Archive this book?</h2>
              <p className="text-sm text-ink-muted">
                <span className="font-semibold text-ink">{archiving.title}</span> and all of its{' '}
                {archiving.copies.length} {archiving.copies.length === 1 ? 'copy' : 'copies'} will be hidden from the catalog. Borrowing history is kept.
              </p>
            </div>
            {archiveError && (
              <p
                role="alert"
                className="rounded-lg border border-destructive/30 bg-destructive/[0.12] p-3 text-xs text-destructive-ink"
              >
                {archiveError}
              </p>
            )}
            <div className="flex justify-end gap-2.5 border-t border-line pt-4">
              <Button
                variant="outline"
                disabled={archiveBusy}
                onClick={() => {
                  setArchiving(null);
                  setArchiveError('');
                }}
              >
                Cancel
              </Button>
              <Button variant="destructive" disabled={archiveBusy} onClick={confirmArchive}>
                <Archive className="size-4" aria-hidden="true" />
                {archiveBusy ? 'Archiving…' : 'Archive book'}
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
