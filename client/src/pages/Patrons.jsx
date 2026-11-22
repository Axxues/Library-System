import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  BookOpen,
  LayoutGrid,
  Library,
  List,
  Printer,
  QrCode,
  Search,
  ShieldCheck,
  Sparkles,
  User,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { api, API_BASE } from '../api.js';
import { cn } from '../lib/cn.js';
import { Badge } from '../components/ui/badge.jsx';
import { Button } from '../components/ui/button.jsx';
import { Dialog } from '../components/ui/dialog.jsx';
import { Input } from '../components/ui/input.jsx';
import { EmptyState } from '../components/ui/empty-state.jsx';
import { Skeleton, SkeletonCircle } from '../components/ui/skeleton.jsx';
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '../components/ui/table.jsx';

const BORROW_LIMIT = 3;

function downscale(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      const s = 128 / Math.max(img.width, img.height);
      c.width = Math.round(img.width * s);
      c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

function avatarInitials(name) {
  const parts = String(name || 'P').trim().split(/\s+/).filter(Boolean);
  const letter = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0] || 'P')[0];
  return letter.toUpperCase();
}

function Avatar({ patron, size = 'md' }) {
  const box = size === 'lg' ? 'size-16 text-xl' : size === 'sm' ? 'size-8 text-xs' : 'size-10 text-sm';
  if (patron.avatar) {
    return <img src={patron.avatar} alt={`${patron.name} photo`} className={cn(box, 'shrink-0 rounded-sm border border-line object-cover')} />;
  }
  return (
    <span aria-hidden="true" className={cn(box, 'flex shrink-0 items-center justify-center rounded-sm border border-line bg-accent-soft font-semibold text-accent')}>
      {avatarInitials(patron.name)}
    </span>
  );
}

function BorrowingMeter({ count }) {
  const used = Math.min(count, BORROW_LIMIT);
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Borrowing</span>
        <span className={cn('text-[11px] font-semibold', used >= BORROW_LIMIT ? 'text-warning' : 'text-accent')}>
          {count} / {BORROW_LIMIT} titles
        </span>
      </div>
      <div
        role="progressbar"
        aria-label="Borrowing limit used"
        aria-valuenow={used}
        aria-valuemin={0}
        aria-valuemax={BORROW_LIMIT}
        className="h-1.5 w-full overflow-hidden rounded-full bg-canvas"
      >
        <div
          className={cn('h-full rounded-full transition-all duration-300', used >= BORROW_LIMIT ? 'bg-warning' : 'bg-accent')}
          style={{ width: `${(used / BORROW_LIMIT) * 100}%` }}
        />
      </div>
    </div>
  );
}

function Panel({ className, children }) {
  return <section className={cn('min-w-0 rounded-md border border-line bg-surface p-5 shadow-card sm:p-6', className)}>{children}</section>;
}

function Field({ label, required, children, className }) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {label}{required && <span className="text-destructive"> *</span>}
      </label>
      {children}
    </div>
  );
}

function PatronsCardSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-label="Loading membership cards">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="space-y-4 rounded-md border border-line bg-surface p-5 shadow-card">
          <div className="flex items-start justify-between gap-3">
            <SkeletonCircle size="lg" />
            <Skeleton className="h-5 w-16 rounded-full" />
          </div>
          <div className="space-y-2">
            <Skeleton className="h-4 w-4/5 rounded-sm" />
            <Skeleton className="h-3 w-28 rounded-sm" />
          </div>
          <Skeleton className="h-6 w-full rounded-sm" />
          <Skeleton className="h-9 w-full rounded-sm" />
          <div className="flex justify-between gap-2 border-t border-line pt-3">
            <Skeleton className="h-8 w-24 rounded-sm" />
            <Skeleton className="h-8 w-24 rounded-sm" />
          </div>
        </div>
      ))}
    </div>
  );
}

function PatronsTableSkeleton() {
  return (
    <div className="animate-fade-in overflow-hidden rounded-md border border-line bg-surface shadow-card" aria-busy="true" aria-label="Loading patron directory">
      <Table className="min-w-[860px]">
        <TableHeader>
          <TableRow>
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
              <TableCell>
                <div className="flex items-center gap-3">
                  <Skeleton className="size-9 rounded-sm" />
                  <div className="space-y-1.5">
                    <Skeleton className="h-4 w-28 rounded-sm" />
                    <Skeleton className="h-3 w-16 rounded-sm" />
                  </div>
                </div>
              </TableCell>
              <TableCell><Skeleton className="h-5 w-20 rounded-sm" /></TableCell>
              <TableCell><Skeleton className="h-4 w-40 rounded-sm" /></TableCell>
              <TableCell><Skeleton className="h-4 w-24 rounded-sm" /></TableCell>
              <TableCell><Skeleton className="h-5 w-16 rounded-full" /></TableCell>
              <TableCell className="text-right"><Skeleton className="ml-auto h-8 w-28 rounded-sm" /></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export default function Patrons() {
  const navigate = useNavigate();
  const [rows, setRows] = useState([]);
  const [activeByPatron, setActiveByPatron] = useState({});
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [passPatron, setPassPatron] = useState(null);
  const [prof, setProf] = useState(null);
  const [profData, setProfData] = useState(null);
  const [profBusy, setProfBusy] = useState(false);
  const [viewMode, setViewMode] = useState(() => localStorage.getItem('patrons_view') || 'cards');
  const [editing, setEditing] = useState(null);
  const [editError, setEditError] = useState('');
  const [saving, setSaving] = useState(false);
  const setEdit = (k) => (e) => setEditing({ ...editing, [k]: e.target.value });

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

  const load = () => {
    setLoading(true);
    fetchDirectory().finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchDirectory().finally(() => setLoading(false));
  }, []);

  const setAndSaveView = (mode) => {
    setViewMode(mode);
    localStorage.setItem('patrons_view', mode);
  };

  const openProfile = (p) => {
    setProf(p);
    setProfData(null);
    setProfBusy(true);
    api(`/api/patrons/${encodeURIComponent(p.code)}/recommendations`)
      .then((d) => setProfData(d))
      .catch(() => setProfData({ activeLoans: [], recommendations: [], failed: true }))
      .finally(() => setProfBusy(false));
  };

  const openEdit = (p) => {
    setEditError('');
    setEditing({
      code: p.code,
      name: p.name || '',
      firstName: p.firstName || '',
      middleName: p.middleName || '',
      lastName: p.lastName || '',
      email: p.email || '',
      contact: p.contact || '',
      contact2: p.contact2 || '',
      addrStreet: p.addrStreet || '',
      addrBarangay: p.addrBarangay || '',
      addrCity: p.addrCity || '',
      addrProvince: p.addrProvince || '',
      addrPostal: p.addrPostal || '',
      avatar: p.avatar || null,
    });
  };

  const pickEdit = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const dataUrl = await downscale(file);
      if (dataUrl.length > 50000) { setEditError('Picture still too large after shrink.'); return; }
      setEditing({ ...editing, avatar: dataUrl });
    } catch { setEditError('Could not read that image.'); }
  };

  const saveEdit = async (e) => {
    e.preventDefault();
    setEditError('');
    if (!String(editing.firstName || '').trim() || !String(editing.lastName || '').trim()) {
      setEditError('First and last name are required.');
      return;
    }
    setSaving(true);
    try {
      const body = {};
      for (const [k, v] of Object.entries(editing)) body[k] = k === 'avatar' ? v : String(v || '').trim();
      await api('/api/patrons/' + editing.code, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      setEditing(null);
      setEditError('');
      load();
    } catch (err) {
      setEditError(err.message || 'Failed to save member.');
    } finally {
      setSaving(false);
    }
  };

  const list = rows.filter((p) =>
    (p.code + ' ' + p.name + ' ' + (p.contact || '') + ' ' + (p.contact2 || '') + ' ' + (p.email || '') + ' ' + (p.firstName || '') + ' ' + (p.lastName || '')).toLowerCase().includes(q.toLowerCase())
  );

  return (
    <div className="space-y-6 text-ink">
      {/* Masthead — the page's single serif moment. */}
      <header className="flex flex-col justify-between gap-4 rounded-md border border-line bg-surface p-5 shadow-card sm:flex-row sm:items-center sm:p-6">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-accent">Borrower membership directory</p>
          <h1 className="font-serif text-3xl font-semibold leading-tight tracking-tight text-ink sm:text-[2rem]">Library members</h1>
          <p className="max-w-2xl text-xs leading-relaxed text-muted-foreground">
            Registered residents and students, their borrowing standing, and printable Sto. Tomas library passes.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Badge variant="neutral">{rows.length} total members</Badge>
          <Button onClick={() => navigate('/patrons/new')} className="self-start sm:self-auto">
            <UserPlus className="size-4" />
            Add member
          </Button>
        </div>
      </header>

      {/* Search + view toggle (persisted through patrons_view). */}
      <Panel className="space-y-4 p-4 sm:p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-md">
            <Input placeholder="Search name, patron code, or contact…" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" />
            <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" />
            {q && (
              <button type="button" onClick={() => setQ('')} aria-label="Clear search" className="absolute right-2.5 top-2.5 text-muted-foreground transition-colors hover:text-accent">
                <X className="size-4" />
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center rounded-sm border border-line bg-canvas p-1" role="group" aria-label="Directory view mode">
              <button
                type="button"
                onClick={() => setAndSaveView('cards')}
                title="Membership cards"
                aria-label="Membership cards"
                aria-pressed={viewMode === 'cards'}
                className={cn('flex size-7 items-center justify-center rounded-sm transition-colors', viewMode === 'cards' ? 'bg-surface text-accent shadow-xs' : 'text-muted-foreground hover:text-ink')}
              >
                <LayoutGrid className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => setAndSaveView('table')}
                title="Directory table"
                aria-label="Directory table"
                aria-pressed={viewMode === 'table'}
                className={cn('flex size-7 items-center justify-center rounded-sm transition-colors', viewMode === 'table' ? 'bg-surface text-accent shadow-xs' : 'text-muted-foreground hover:text-ink')}
              >
                <List className="size-4" />
              </button>
            </div>
            <Badge variant="neutral">{list.length} showing</Badge>
          </div>
        </div>
      </Panel>

      {/* Results */}
      {loading ? (
        viewMode === 'cards' ? <PatronsCardSkeleton /> : <PatronsTableSkeleton />
      ) : list.length > 0 ? (
        viewMode === 'cards' ? (
          <div className="animate-fade-in grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {list.map((p) => (
              <article key={p.code} className="card-hover group flex flex-col gap-4 rounded-md border border-line bg-surface p-5 shadow-card">
                <div className="flex items-start justify-between gap-3">
                  <Avatar patron={p} size="lg" />
                  <Badge variant="success" statusDot>Active</Badge>
                </div>
                <div className="min-w-0 space-y-1">
                  <h2 className="truncate text-sm font-bold text-ink transition-colors group-hover:text-accent" title={p.name}>{p.name}</h2>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-sm border border-line bg-canvas px-2 py-0.5 font-mono text-[11px] font-semibold text-ink">{p.code}</span>
                    <span className="text-[11px] text-muted-foreground">{p.role || 'General patron'}</span>
                  </div>
                </div>
                <BorrowingMeter count={activeByPatron[p.code] || 0} />
                <p className="truncate text-xs text-muted-foreground" title={p.contact || ''}>
                  {p.contact || 'No contact number on file'}
                </p>
                <div className="flex items-center gap-2 border-t border-line pt-3">
                  <Button size="sm" variant="outline" onClick={() => openProfile(p)} className="flex-1">
                    <User className="size-3.5 text-accent" />
                    Profile
                  </Button>
                  <Button size="sm" onClick={() => setPassPatron(p)} className="flex-1">
                    <QrCode className="size-3.5" />
                    Library pass
                  </Button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="animate-fade-in overflow-hidden rounded-md border border-line bg-surface shadow-card">
            <Table className="min-w-[860px]">
              <TableHeader>
                <TableRow>
                  <TableHead>Member</TableHead>
                  <TableHead>Patron code</TableHead>
                  <TableHead>Contact</TableHead>
                  <TableHead>Borrowing</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.map((p) => (
                  <TableRow key={p.code} className="group">
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <Avatar patron={p} />
                        <div className="min-w-0 max-w-[220px]">
                          <p className="truncate text-sm font-semibold text-ink transition-colors group-hover:text-accent">{p.name}</p>
                          <p className="truncate text-xs text-muted-foreground">{p.role || 'General patron'}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <span className="rounded-sm border border-line bg-canvas px-2 py-1 font-mono text-xs font-semibold text-ink">{p.code}</span>
                    </TableCell>
                    <TableCell>
                      <span className="block text-xs text-muted-foreground">{p.contact || 'No contact on file'}</span>
                      {p.contact2 && <span className="block text-xs text-muted-foreground">{p.contact2}</span>}
                      {p.email && <span className="block truncate text-xs text-muted-foreground">{p.email}</span>}
                    </TableCell>
                    <TableCell>
                      <span className="text-xs font-semibold text-ink">{activeByPatron[p.code] || 0} / {BORROW_LIMIT}</span>
                      <span className="block text-[10px] text-muted-foreground">titles on loan</span>
                    </TableCell>
                    <TableCell><Badge variant="success" statusDot>Active</Badge></TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button size="sm" variant="outline" onClick={() => setPassPatron(p)}>
                          <QrCode className="size-3.5 text-accent" /> Pass
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => openEdit(p)}>Edit</Button>
                        <Button size="sm" variant="ghost" onClick={() => openProfile(p)} aria-label={`Details for ${p.name}`}>
                          <User className="size-3.5" />
                          <span className="sr-only">Details</span>
                        </Button>
                      </div>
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
            icon={Users}
            title="No members found"
            description="No registered patron matches the current search. Reset the search to see the full directory."
            actionText="Reset search"
            onAction={() => setQ('')}
          />
        </Panel>
      )}

      {/* Printable Sto. Tomas library pass — QR is rendered by the server. */}
      <Dialog open={!!passPatron} onClose={() => setPassPatron(null)}>
        {passPatron && (
          <div className="max-h-[calc(100vh-5rem)] space-y-4 overflow-y-auto pr-1">
            <div className="border-b border-line pb-3 text-center">
              <p className="text-xs font-semibold uppercase tracking-wider text-accent">Membership card · ready to print</p>
              <h2 className="mt-1 text-sm font-bold text-ink">Sto. Tomas Municipal Library</h2>
            </div>
            <div className="mx-auto max-w-sm rounded-md border-2 border-accent/30 bg-surface p-5 shadow-elevated">
              <div className="flex items-center justify-between gap-3 border-b border-line pb-3">
                <div className="flex items-center gap-2">
                  <span className="flex size-9 items-center justify-center rounded-sm bg-accent text-accent-foreground"><Library className="size-4" /></span>
                  <div>
                    <p className="text-xs font-bold tracking-tight text-ink">STO. TOMAS LIBRARY</p>
                    <p className="text-[9px] uppercase tracking-wider text-muted-foreground">Official patron pass</p>
                  </div>
                </div>
                <Badge variant="outline" className="font-mono text-[10px]">{passPatron.code}</Badge>
              </div>
              <div className="my-4 flex flex-col items-center gap-4 sm:flex-row">
                <div className="flex flex-col items-center rounded-sm border border-line bg-white p-2 shadow-xs">
                  <img src={`${API_BASE}/api/qr/${passPatron.code}`} alt={`Library card QR for ${passPatron.name}`} className="size-28 object-contain" />
                  <p className="mt-1 font-mono text-[10px] font-bold text-slate-800">{passPatron.code}</p>
                </div>
                <div className="min-w-0 flex-1 space-y-2 text-left">
                  <div>
                    <p className="text-[10px] font-semibold uppercase text-muted-foreground">Member name</p>
                    <p className="truncate text-sm font-bold text-ink">{passPatron.name}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold uppercase text-muted-foreground">Membership type</p>
                    <p className="text-xs font-semibold text-accent">{passPatron.role || 'Circulation borrower'}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold uppercase text-muted-foreground">Contact</p>
                    <p className="truncate text-xs text-muted-foreground">{passPatron.contact || 'Registered resident'}</p>
                  </div>
                </div>
              </div>
              <div className="flex justify-between border-t border-line pt-2 text-[10px] text-muted-foreground">
                <span>Authorized card</span><span>Dual-QR system</span>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 border-t border-line pt-3">
              <Button variant="outline" onClick={() => window.print()}><Printer className="size-4" /> Print pass</Button>
              <Button onClick={() => setPassPatron(null)}>Done</Button>
            </div>
          </div>
        )}
      </Dialog>

      {/* Profile dialog — active loans and reading suggestions from the recommender endpoint. */}
      <Dialog open={!!prof} onClose={() => setProf(null)}>
        {prof && (
          <div className="max-h-[calc(100vh-5rem)] space-y-4 overflow-y-auto pr-1">
            <div className="flex items-center gap-3 border-b border-line pb-3">
              <Avatar patron={prof} />
              <div className="min-w-0">
                <h2 className="truncate text-sm font-bold text-ink">{prof.name}</h2>
                <p className="font-mono text-xs text-muted-foreground">{prof.code}</p>
              </div>
              <span className="ml-auto"><Badge variant="success" statusDot>Good standing</Badge></span>
            </div>

            <div className="grid gap-2 rounded-sm border border-line bg-canvas p-4 text-xs sm:grid-cols-2">
              <div className="flex items-center gap-2"><ShieldCheck className="size-4 text-accent" /><span className="text-muted-foreground">Privilege: up to {BORROW_LIMIT} concurrent titles</span></div>
              <div className="flex items-center gap-2"><BookOpen className="size-4 text-accent" /><span className="text-muted-foreground">Currently borrowed: {activeByPatron[prof.code] || 0}</span></div>
            </div>

            {profBusy ? (
              <div className="space-y-2" aria-busy="true" aria-label="Loading patron activity">
                <Skeleton className="h-4 w-40 rounded-sm" />
                <Skeleton className="h-14 w-full rounded-sm" />
                <Skeleton className="h-14 w-full rounded-sm" />
              </div>
            ) : profData?.failed ? (
              <p className="rounded-sm border border-line bg-canvas p-3 text-xs text-muted-foreground">Activity and recommendations are unavailable right now.</p>
            ) : (
              <div className="space-y-3">
                <div>
                  <h3 className="mb-1.5 text-xs font-bold text-ink">Active loans ({profData?.activeLoans?.length || 0})</h3>
                  {profData?.activeLoans?.length ? (
                    <ul className="space-y-1.5">
                      {profData.activeLoans.map((l) => (
                        <li key={l.id || l.copyCode} className="flex items-center gap-2 rounded-sm border border-line bg-canvas px-3 py-2 text-xs">
                          <BookOpen className="size-3.5 shrink-0 text-accent" />
                          <span className="min-w-0 flex-1 truncate text-ink">{l.title || l.copyCode}</span>
                          <span className="shrink-0 font-mono text-[10px] text-muted-foreground">{l.copyCode}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="rounded-sm border border-dashed border-line px-3 py-2 text-xs text-muted-foreground">No titles currently checked out.</p>
                  )}
                </div>
                <div>
                  <h3 className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-ink"><Sparkles className="size-3.5 text-accent" /> Suggested next reads</h3>
                  {profData?.recommendations?.length ? (
                    <ul className="flex flex-wrap gap-1.5">
                      {profData.recommendations.map((r) => (
                        <li key={r.id} className="rounded-full border border-line bg-accent-soft/50 px-2.5 py-1 text-[11px] text-ink">{r.title}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="rounded-sm border border-dashed border-line px-3 py-2 text-xs text-muted-foreground">No recommendations generated yet.</p>
                  )}
                </div>
              </div>
            )}

            <div className="flex justify-end border-t border-line pt-3">
              <Button variant="outline" onClick={() => setProf(null)}>Close</Button>
            </div>
          </div>
        )}
      </Dialog>

      {/* Edit member dialog. */}
      <Dialog open={!!editing} onClose={() => { setEditing(null); setEditError(''); }}>
        {editing && (
          <form onSubmit={saveEdit} className="max-h-[calc(100vh-5rem)] space-y-4 overflow-y-auto pr-1">
            <div className="border-b border-line pb-3">
              <h2 className="text-sm font-bold text-ink">Edit member record</h2>
              <p className="mt-0.5 font-mono text-xs text-muted-foreground">{editing.code}</p>
            </div>
            {editError && (
              <div role="alert" className="flex items-start gap-2 rounded-sm border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>{editError}</span>
              </div>
            )}

            <div className="space-y-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">Identity</p>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="First name" required><Input required placeholder="e.g. Juan" value={editing.firstName} onChange={setEdit('firstName')} /></Field>
                <Field label="Middle name"><Input placeholder="e.g. Santos" value={editing.middleName} onChange={setEdit('middleName')} /></Field>
                <Field label="Last name" required><Input required placeholder="e.g. Dela Cruz" value={editing.lastName} onChange={setEdit('lastName')} /></Field>
              </div>
            </div>

            <div className="space-y-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">Contact</p>
              <Field label="Email"><Input type="email" placeholder="e.g. juan@example.com" value={editing.email} onChange={setEdit('email')} /></Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Contact"><Input placeholder="e.g. +63 900 000 0000" value={editing.contact} onChange={setEdit('contact')} /></Field>
                <Field label="Secondary contact"><Input placeholder="e.g. +63 900 000 0001" value={editing.contact2} onChange={setEdit('contact2')} /></Field>
              </div>
            </div>

            <div className="space-y-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">Address</p>
              <Field label="Street / house no."><Input placeholder="e.g. 123 Rizal St." value={editing.addrStreet} onChange={setEdit('addrStreet')} /></Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Barangay"><Input value={editing.addrBarangay} onChange={setEdit('addrBarangay')} /></Field>
                <Field label="City / municipality"><Input value={editing.addrCity} onChange={setEdit('addrCity')} /></Field>
                <Field label="Province"><Input value={editing.addrProvince} onChange={setEdit('addrProvince')} /></Field>
                <Field label="Postal code"><Input className="font-mono" value={editing.addrPostal} onChange={setEdit('addrPostal')} /></Field>
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Photo</p>
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-sm border border-line bg-canvas">
                  {editing.avatar ? (
                    <img src={editing.avatar} alt="Member photo preview" className="size-full object-cover" />
                  ) : (
                    <span className="text-2xl font-bold text-muted-foreground">?</span>
                  )}
                </div>
                <input type="file" accept="image/*" onChange={pickEdit} className="text-xs file:mr-3 file:rounded-sm file:border file:border-line file:bg-canvas file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-ink hover:file:bg-accent-soft focus-visible:rounded-sm focus-visible:ring-[3px] focus-visible:ring-accent/25" />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-line pt-3">
              <Button variant="outline" onClick={() => { setEditing(null); setEditError(''); }}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</Button>
            </div>
          </form>
        )}
      </Dialog>
    </div>
  );
}
