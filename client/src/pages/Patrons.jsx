import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  BookOpen,
  LayoutGrid,
  List,
  Pencil,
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
import policy from '../../../shared/policy.json';
import { isAdmin } from '../lib/session.js';
import { cn } from '../lib/cn.js';
import { BrandLogo } from '../components/brand-logo.jsx';
import { Badge } from '../components/ui/badge.jsx';
import { Button } from '../components/ui/button.jsx';
import { Dialog } from '../components/ui/dialog.jsx';
import { EmptyState } from '../components/ui/empty-state.jsx';
import { Field } from '../components/ui/field.jsx';
import { Input } from '../components/ui/input.jsx';
import { PageHeader } from '../components/ui/page-header.jsx';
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
  const box = size === 'lg' ? 'size-14 text-lg' : size === 'sm' ? 'size-8 text-xs' : 'size-10 text-sm';
  if (patron.avatar) {
    return (
      <img
        src={patron.avatar}
        alt={`${patron.name} photo`}
        className={cn(box, 'shrink-0 rounded-lg border border-line object-cover')}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={cn(
        box,
        'flex shrink-0 items-center justify-center rounded-lg border border-accent/20 bg-accent-soft font-display font-semibold text-accent-ink'
      )}
    >
      {avatarInitials(patron.name)}
    </span>
  );
}

function BorrowingMeter({ count }) {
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

export default function Patrons() {
  const navigate = useNavigate();
  const admin = isAdmin();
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

  const setEdit = (k) => (e) => setEditing((prev) => ({ ...prev, [k]: e.target.value }));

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
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await downscale(file);
      if (dataUrl.length > 50000) {
        setEditError('Picture still too large after shrink.');
        return;
      }
      setEditError('');
      setEditing((prev) => ({ ...prev, avatar: dataUrl }));
    } catch {
      setEditError('Could not read that image.');
    }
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
      await api(`/api/patrons/${encodeURIComponent(editing.code)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      setEditing(null);
      setEditError('');
      load();
    } catch (err) {
      setEditError(err.message || 'Failed to save member.');
    } finally {
      setSaving(false);
    }
  };

  const query = q.trim().toLowerCase();
  const list = rows.filter((p) =>
    `${p.code} ${p.name} ${p.contact || ''} ${p.contact2 || ''} ${p.email || ''} ${p.firstName || ''} ${p.lastName || ''}`
      .toLowerCase()
      .includes(query)
  );

  return (
    <div className="space-y-6 text-ink">
      <PageHeader
        context="Borrower membership directory"
        title="Library members"
        description="Registered residents and students, their borrowing standing, and printable Sto. Tomas library passes."
        badge={
          <Badge variant="neutral">
            <span className="tabular-nums">{rows.length}</span>{' '}
            {rows.length === 1 ? 'active member' : 'active members'}
          </Badge>
        }
        actions={
          admin ? (
            <Button onClick={() => navigate('/patrons/new')}>
              <UserPlus className="size-4" aria-hidden="true" />
              Register patron
            </Button>
          ) : null
        }
      />

      {/* Unified search + Grid/Table toolbar */}
      <Panel padding="sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-md">
            <Input
              placeholder="Search name, patron code, or contact…"
              aria-label="Search members by name, patron code, or contact"
              value={q}
              onChange={(e) => setQ(e.target.value)}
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
        viewMode === 'cards' ? (
          <div className="animate-fade-in grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {list.map((p) => (
              <article
                key={p.code}
                className="card-hover group flex flex-col justify-between gap-4 rounded-xl border border-line bg-surface p-5"
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <Avatar patron={p} size="lg" />
                    <div className="flex items-center gap-1.5">
                      <Badge variant="success" statusDot>Active</Badge>
                      {admin && (
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => openEdit(p)}
                          aria-label={`Edit ${p.name}`}
                          className="size-7 text-ink-muted hover:text-ink"
                        >
                          <Pencil className="size-3.5" aria-hidden="true" />
                        </Button>
                      )}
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
                      <span className="rounded-md border border-line bg-surface-subtle px-2 py-0.5 font-mono text-xs font-semibold text-ink">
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
                  <Button size="sm" variant="outline" onClick={() => openProfile(p)} className="flex-1">
                    <User className="size-3.5 text-accent-ink" aria-hidden="true" />
                    Profile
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
                          <p className="truncate font-display text-sm font-semibold text-ink transition-colors group-hover:text-accent-ink">
                            {p.name}
                          </p>
                          <p className="truncate text-xs text-ink-muted">{p.role || 'General patron'}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <span className="rounded-md border border-line bg-surface-subtle px-2 py-1 font-mono text-xs font-semibold text-ink">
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
                        {activeByPatron[p.code] || 0} / {BORROW_LIMIT}
                      </span>
                      <span className="block text-xs text-ink-muted">titles on loan</span>
                    </TableCell>
                    <TableCell>
                      <Badge variant="success" statusDot>Active</Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button size="sm" variant="outline" onClick={() => setPassPatron(p)}>
                          <QrCode className="size-3.5 text-accent-ink" aria-hidden="true" />
                          Pass
                        </Button>
                        {admin && (
                          <Button size="sm" variant="outline" onClick={() => openEdit(p)}>
                            <Pencil className="size-3.5" aria-hidden="true" />
                            Edit
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => openProfile(p)}
                          aria-label={`Profile details for ${p.name}`}
                        >
                          <User className="size-3.5" aria-hidden="true" />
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
        <Panel padding="sm">
          <EmptyState
            icon={Users}
            title="No members found"
            description="No registered patron matches the current search. Reset the search to see the full directory."
            actionText="Reset search"
            onAction={() => setQ('')}
          />
        </Panel>
      )}

      {/* Printable Municipal Library Member Card — crisp white civic ID card with Sto. Tomas seal & QR */}
      <Dialog open={!!passPatron} onClose={() => setPassPatron(null)} className="max-w-lg">
        {passPatron && (
          <div className="max-h-[calc(100vh-5rem)] space-y-5 overflow-y-auto pr-1">
            <div className="flex items-start justify-between gap-3 border-b border-line pb-3">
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

            <div className="mx-auto max-w-sm overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-elevated">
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
                <span className="rounded-md border border-slate-300 bg-white px-2 py-0.5 font-mono text-xs font-bold text-slate-900">
                  {passPatron.code}
                </span>
              </div>

              <div className="space-y-4 p-5">
                <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
                  <div className="flex shrink-0 flex-col items-center rounded-lg border border-slate-200 bg-white p-2">
                    <img
                      src={`${API_BASE}/api/qr/${passPatron.code}`}
                      alt={`Library card QR for ${passPatron.name}`}
                      className="size-28 object-contain"
                    />
                    <span className="mt-1 font-mono text-[11px] font-bold text-slate-800">
                      {passPatron.code}
                    </span>
                  </div>

                  <div className="min-w-0 flex-1 space-y-2.5 text-center sm:text-left">
                    <div className="flex justify-center sm:justify-start">
                      {passPatron.avatar ? (
                        <img
                          src={passPatron.avatar}
                          alt={`${passPatron.name} photo`}
                          className="size-12 rounded-lg border border-slate-200 object-cover"
                        />
                      ) : (
                        <span
                          aria-hidden="true"
                          className="flex size-12 items-center justify-center rounded-lg border border-blue-200 bg-blue-50 font-display text-sm font-semibold text-blue-800"
                        >
                          {avatarInitials(passPatron.name)}
                        </span>
                      )}
                    </div>
                    <div>
                      <p className="text-[11px] font-medium text-slate-500">Member name</p>
                      <p className="truncate font-display text-sm font-bold text-slate-900">
                        {passPatron.name}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-medium text-slate-500">Membership type</p>
                      <p className="text-xs font-semibold text-blue-800">
                        {passPatron.role || 'Circulation borrower'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-medium text-slate-500">Contact</p>
                      <p className="truncate text-xs text-slate-600">
                        {passPatron.contact || 'Registered resident'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-5 py-2.5 text-[11px] text-slate-600">
                <span>Authorized civic pass</span>
                <span className="font-mono">Dual-QR circulation</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-line pt-3">
              <Button variant="outline" onClick={() => window.print()}>
                <Printer className="size-4" aria-hidden="true" />
                Print pass
              </Button>
              <Button onClick={() => setPassPatron(null)}>Done</Button>
            </div>
          </div>
        )}
      </Dialog>

      {/* Profile dialog — active loans and reading suggestions */}
      <Dialog open={!!prof} onClose={() => setProf(null)}>
        {prof && (
          <div className="max-h-[calc(100vh-5rem)] space-y-5 overflow-y-auto pr-1">
            <div className="flex items-center gap-3 border-b border-line pb-4">
              <Avatar patron={prof} />
              <div className="min-w-0 flex-1">
                <h2 className="truncate font-display text-base font-semibold text-ink">{prof.name}</h2>
                <p className="font-mono text-xs text-ink-muted">{prof.code}</p>
              </div>
              <Badge variant="success" statusDot>Good standing</Badge>
            </div>

            <div className="grid gap-3 rounded-lg border border-line bg-surface-subtle p-4 text-xs sm:grid-cols-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="size-4 shrink-0 text-accent-ink" aria-hidden="true" />
                <span className="text-ink-muted">
                  Privilege: up to <span className="font-semibold tabular-nums text-ink">{BORROW_LIMIT}</span> concurrent titles
                </span>
              </div>
              <div className="flex items-center gap-2">
                <BookOpen className="size-4 shrink-0 text-accent-ink" aria-hidden="true" />
                <span className="text-ink-muted">
                  Currently borrowed: <span className="font-semibold tabular-nums text-ink">{activeByPatron[prof.code] || 0}</span>
                </span>
              </div>
            </div>

            {profBusy ? (
              <div className="space-y-2.5" aria-busy="true" aria-label="Loading patron activity">
                <Skeleton className="h-4 w-40 rounded-sm" />
                <Skeleton className="h-12 w-full rounded-lg" />
                <Skeleton className="h-12 w-full rounded-lg" />
              </div>
            ) : profData?.failed ? (
              <p className="rounded-lg border border-line bg-surface-subtle p-3 text-xs text-ink-muted">
                Activity and recommendations are unavailable right now.
              </p>
            ) : (
              <div className="space-y-4">
                <div>
                  <h3 className="mb-2 font-display text-xs font-semibold text-ink">
                    Active loans (<span className="tabular-nums">{profData?.activeLoans?.length || 0}</span>)
                  </h3>
                  {profData?.activeLoans?.length ? (
                    <ul className="space-y-1.5">
                      {profData.activeLoans.map((l) => (
                        <li
                          key={l.id || l.copyCode}
                          className="flex items-center gap-2.5 rounded-lg border border-line bg-surface-subtle px-3 py-2 text-xs"
                        >
                          <BookOpen className="size-3.5 shrink-0 text-accent-ink" aria-hidden="true" />
                          <span className="min-w-0 flex-1 truncate font-medium text-ink">
                            {l.title || l.copyCode}
                          </span>
                          <span className="shrink-0 font-mono text-[11px] text-ink-muted">{l.copyCode}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="rounded-lg border border-dashed border-line px-3 py-2.5 text-xs text-ink-muted">
                      No titles currently checked out.
                    </p>
                  )}
                </div>

                <div>
                  <h3 className="mb-2 flex items-center gap-1.5 font-display text-xs font-semibold text-ink">
                    <Sparkles className="size-3.5 text-accent-ink" aria-hidden="true" />
                    Suggested next reads
                  </h3>
                  {profData?.recommendations?.length ? (
                    <ul className="flex flex-wrap gap-1.5">
                      {profData.recommendations.map((r) => (
                        <li
                          key={r.id}
                          className="rounded-full border border-line bg-accent-soft px-3 py-1 text-xs font-medium text-accent-ink"
                        >
                          {r.title}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="rounded-lg border border-dashed border-line px-3 py-2.5 text-xs text-ink-muted">
                      No recommendations generated yet.
                    </p>
                  )}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 border-t border-line pt-3">
              <Button variant="outline" onClick={() => { setPassPatron(prof); setProf(null); }}>
                <QrCode className="size-4" aria-hidden="true" />
                View card
              </Button>
              <Button onClick={() => setProf(null)}>Close</Button>
            </div>
          </div>
        )}
      </Dialog>

      {/* Edit member dialog */}
      <Dialog open={!!editing} onClose={() => { setEditing(null); setEditError(''); }}>
        {editing && (
          <form onSubmit={saveEdit} className="max-h-[calc(100vh-5rem)] space-y-5 overflow-y-auto pr-1">
            <div className="flex items-start justify-between gap-3 border-b border-line pb-3">
              <div>
                <h2 className="font-display text-lg font-semibold text-ink">Edit member record</h2>
                <p className="mt-0.5 font-mono text-xs text-ink-muted">{editing.code}</p>
              </div>
              <Button
                size="icon"
                variant="ghost"
                onClick={() => { setEditing(null); setEditError(''); }}
                aria-label="Close edit dialog"
                className="size-8 text-ink-muted"
              >
                <X className="size-4" aria-hidden="true" />
              </Button>
            </div>

            {editError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/[0.12] p-3 text-xs text-destructive-ink"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span>{editError}</span>
              </div>
            )}

            <div className="space-y-3">
              <h3 className="font-display text-xs font-semibold text-accent-ink">Identity</h3>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="First name" htmlFor="edit-first-name" required>
                  <Input
                    id="edit-first-name"
                    required
                    placeholder="e.g. Juan"
                    value={editing.firstName}
                    onChange={setEdit('firstName')}
                  />
                </Field>
                <Field label="Middle name" htmlFor="edit-middle-name">
                  <Input
                    id="edit-middle-name"
                    placeholder="e.g. Santos"
                    value={editing.middleName}
                    onChange={setEdit('middleName')}
                  />
                </Field>
                <Field label="Last name" htmlFor="edit-last-name" required>
                  <Input
                    id="edit-last-name"
                    required
                    placeholder="e.g. Dela Cruz"
                    value={editing.lastName}
                    onChange={setEdit('lastName')}
                  />
                </Field>
              </div>
            </div>

            <div className="space-y-3 border-t border-line pt-4">
              <h3 className="font-display text-xs font-semibold text-accent-ink">Contact</h3>
              <Field label="Email" htmlFor="edit-email">
                <Input
                  id="edit-email"
                  type="email"
                  placeholder="e.g. juan@example.com"
                  value={editing.email}
                  onChange={setEdit('email')}
                />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Contact" htmlFor="edit-contact">
                  <Input
                    id="edit-contact"
                    placeholder="e.g. +63 900 000 0000"
                    value={editing.contact}
                    onChange={setEdit('contact')}
                  />
                </Field>
                <Field label="Secondary contact" htmlFor="edit-contact2">
                  <Input
                    id="edit-contact2"
                    placeholder="e.g. +63 900 000 0001"
                    value={editing.contact2}
                    onChange={setEdit('contact2')}
                  />
                </Field>
              </div>
            </div>

            <div className="space-y-3 border-t border-line pt-4">
              <h3 className="font-display text-xs font-semibold text-accent-ink">Address</h3>
              <Field label="Street / house no." htmlFor="edit-street">
                <Input
                  id="edit-street"
                  placeholder="e.g. 123 Rizal St."
                  value={editing.addrStreet}
                  onChange={setEdit('addrStreet')}
                />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Barangay" htmlFor="edit-barangay">
                  <Input id="edit-barangay" value={editing.addrBarangay} onChange={setEdit('addrBarangay')} />
                </Field>
                <Field label="City / municipality" htmlFor="edit-city">
                  <Input id="edit-city" value={editing.addrCity} onChange={setEdit('addrCity')} />
                </Field>
                <Field label="Province" htmlFor="edit-province">
                  <Input id="edit-province" value={editing.addrProvince} onChange={setEdit('addrProvince')} />
                </Field>
                <Field label="Postal code" htmlFor="edit-postal">
                  <Input
                    id="edit-postal"
                    className="font-mono"
                    value={editing.addrPostal}
                    onChange={setEdit('addrPostal')}
                  />
                </Field>
              </div>
            </div>

            <div className="border-t border-line pt-4">
              <Field label="Photo" htmlFor="edit-photo" hint="JPG or PNG auto-resized to fit the member card.">
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-surface-subtle">
                    {editing.avatar ? (
                      <img src={editing.avatar} alt="Member photo preview" className="size-full object-cover" />
                    ) : (
                      <span className="font-display text-lg font-semibold text-accent-ink">
                        {avatarInitials(`${editing.firstName} ${editing.lastName}`)}
                      </span>
                    )}
                  </div>
                  <div className="min-w-[200px] flex-1">
                    <Input
                      id="edit-photo"
                      type="file"
                      accept="image/*"
                      onChange={pickEdit}
                      className="h-auto py-1.5 file:mr-3 file:rounded-md file:border-0 file:bg-accent-soft file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-accent-ink hover:file:bg-accent-soft/80"
                    />
                  </div>
                  {editing.avatar && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setEditing((prev) => ({ ...prev, avatar: null }))}
                    >
                      Remove
                    </Button>
                  )}
                </div>
              </Field>
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-line pt-4">
              <Button variant="outline" onClick={() => { setEditing(null); setEditError(''); }}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Save changes'}
              </Button>
            </div>
          </form>
        )}
      </Dialog>
    </div>
  );
}
