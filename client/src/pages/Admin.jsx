import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, KeyRound, MoreVertical, Pencil, User, UserCheck, UserPlus, Users, UserX } from 'lucide-react';
import { api } from '../api.js';
import { initialsOf } from '../lib/image.js';
import { readStaff } from '../lib/session.js';
import { Badge } from '../components/ui/badge.jsx';
import { Button } from '../components/ui/button.jsx';
import { ConfirmDialog } from '../components/ui/confirm-dialog.jsx';
import { Dialog } from '../components/ui/dialog.jsx';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../components/ui/dropdown-menu.jsx';
import { EmptyState } from '../components/ui/empty-state.jsx';
import { Field } from '../components/ui/field.jsx';
import { Input } from '../components/ui/input.jsx';
import { PageHeader } from '../components/ui/page-header.jsx';
import { Panel } from '../components/ui/panel.jsx';
import { Skeleton } from '../components/ui/skeleton.jsx';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table.jsx';

const isActive = (u) => Number(u.active) !== 0;

function fullName(u) {
  return [u.firstName, u.lastName].map((x) => String(x || '').trim()).filter(Boolean).join(' ');
}

function Avatar({ user }) {
  return user.avatar ? (
    <img src={user.avatar} alt={`${user.username} photo`} className="size-10 shrink-0 rounded-full border border-line object-cover" />
  ) : (
    <span
      aria-hidden="true"
      className="flex size-10 shrink-0 items-center justify-center rounded-full border border-line bg-accent-soft font-display text-xs font-semibold text-accent-ink"
    >
      {initialsOf(fullName(user) || user.username)}
    </span>
  );
}

export default function Admin() {
  const navigate = useNavigate();
  const location = useLocation();
  const me = readStaff().username;
  // Set by the create page after a successful save.
  const [created] = useState(() => location.state?.created || '');
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [toggleTarget, setToggleTarget] = useState(null);
  const [toggling, setToggling] = useState(false);
  // Admin-initiated password reset. Deliberately a separate dialog from the
  // enable/disable confirm: one is reversible, the other signs the person out.
  const [pwTarget, setPwTarget] = useState(null);
  const [pwValue, setPwValue] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState('');
  const [pwNotice, setPwNotice] = useState('');

  useEffect(() => {
    api('/api/users')
      .then((rows) => setAccounts(Array.isArray(rows) ? rows : []))
      .catch((err) => setLoadError(err.message === 'admin required' ? 'Only admins can view accounts.' : 'Could not load the account list.'))
      .finally(() => setLoading(false));
  }, []);

  const confirmToggle = async () => {
    const u = toggleTarget;
    if (!u) return;
    setToggling(true);
    setActionError('');
    try {
      const updated = await api(`/api/users/${encodeURIComponent(u.id)}/active`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: !isActive(u) }),
      });
      setAccounts((prev) => prev.map((r) => (r.id === updated.id ? { ...r, active: updated.active } : r)));
    } catch (err) {
      setActionError(err.message || 'Could not update this account.');
    } finally {
      setToggling(false);
      setToggleTarget(null);
    }
  };

  const openPw = (u) => {
    setPwTarget(u);
    setPwValue('');
    setPwError('');
  };

  const submitPw = async (e) => {
    e.preventDefault();
    if (!pwTarget) return;
    if (pwValue.length < 6) return setPwError('Password must be at least 6 characters.');
    setPwBusy(true);
    setPwError('');
    try {
      await api(`/api/users/${encodeURIComponent(pwTarget.id)}/password`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: pwValue }),
      });
      setPwTarget(null);
      setPwValue('');
      setPwNotice(`Password changed for ${pwTarget.username}. They are signed out on every device.`);
    } catch (err) {
      setPwError(
        err.message === 'unreachable'
          ? 'Cannot reach the server.'
          : err.message === 'unauthorized'
            ? 'Session expired.'
            : err.message || 'Could not change this password.'
      );
    } finally {
      setPwBusy(false);
    }
  };

  return (
    <div className="space-y-6 text-ink">
      <PageHeader
        context="Administration"
        title="Staff accounts"
        description="Everyone who can sign in to the circulation system."
        badge={
          <Badge variant="neutral">
            <span className="tabular-nums">{accounts.length}</span> {accounts.length === 1 ? 'account' : 'accounts'}
          </Badge>
        }
        actions={
          <Button onClick={() => navigate('/admin/new')}>
            <UserPlus className="size-4" aria-hidden="true" />
            Create staff account
          </Button>
        }
      />

      {created && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-lg border border-success/30 bg-success/[0.12] p-3 text-xs text-success-ink"
        >
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>
            Staff account <span className="font-semibold">{created}</span> was created. Share the password with them
            privately.
          </span>
        </div>
      )}

      {pwNotice && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-lg border border-success/30 bg-success/[0.12] p-3 text-xs text-success-ink"
        >
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{pwNotice}</span>
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/[0.12] p-3 text-xs text-destructive-ink"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{actionError}</span>
        </div>
      )}

      {loading ? (
        <Panel className="space-y-3" aria-busy="true">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-10 w-full rounded-lg" />
          ))}
        </Panel>
      ) : loadError ? (
        <Panel padding="sm">
          <p role="alert" className="p-3 text-sm text-destructive-ink">{loadError}</p>
        </Panel>
      ) : accounts.length === 0 ? (
        <Panel padding="sm">
          <EmptyState icon={Users} title="No accounts yet" description="Created accounts will appear here." />
        </Panel>
      ) : (
        <div className="animate-fade-in overflow-hidden rounded-xl border border-line bg-surface">
          <Table className="min-w-[640px]">
            <TableHeader>
              <TableRow>
                <TableHead>Account</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {accounts.map((u) => (
                <TableRow key={u.id}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <Avatar user={u} />
                      <span className="font-sans text-sm font-semibold text-ink">{u.username}</span>
                    </div>
                  </TableCell>
                  <TableCell className="text-xs text-ink-muted">{fullName(u) || '—'}</TableCell>
                  <TableCell>
                    <Badge variant={u.role === 'admin' ? 'default' : 'neutral'}>
                      {u.role === 'admin' ? 'Admin' : 'Staff'}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {isActive(u) ? <Badge variant="success">Active</Badge> : <Badge variant="neutral">Disabled</Badge>}
                  </TableCell>
                  <TableCell className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={`Actions for ${u.username}`}
                          className="size-8 text-ink-muted hover:text-ink"
                        >
                          <MoreVertical className="size-4" aria-hidden="true" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent>
                        <DropdownMenuItem onSelect={() => navigate(`/admin/${u.id}`)}>
                          <User className="size-3.5" aria-hidden="true" />
                          View
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => navigate(`/admin/${u.id}/edit`)}>
                          <Pencil className="size-3.5" aria-hidden="true" />
                          Edit
                        </DropdownMenuItem>
                        {u.username !== me && (
                          <DropdownMenuItem onSelect={() => openPw(u)}>
                            <KeyRound className="size-3.5" aria-hidden="true" />
                            Change password
                          </DropdownMenuItem>
                        )}
                        {u.username !== me && (
                          <DropdownMenuItem
                            onSelect={() => setToggleTarget(u)}
                            className={isActive(u) ? 'text-destructive-ink data-[highlighted]:bg-destructive/[0.12] data-[highlighted]:text-destructive-ink' : undefined}
                          >
                            {isActive(u) ? <UserX className="size-3.5" aria-hidden="true" /> : <UserCheck className="size-3.5" aria-hidden="true" />}
                            {isActive(u) ? 'Disable' : 'Enable'}
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <ConfirmDialog
        open={!!toggleTarget}
        title={toggleTarget && !isActive(toggleTarget) ? 'Enable this account?' : 'Disable this account?'}
        description={
          toggleTarget &&
          (isActive(toggleTarget) ? (
            <>
              <span className="font-semibold text-ink">{toggleTarget.username}</span> will no longer be able to sign in, and
              anyone using this account is signed out right away. Nothing is deleted, and you can enable it again at any time.
            </>
          ) : (
            <>
              <span className="font-semibold text-ink">{toggleTarget.username}</span> will be able to sign in again.
            </>
          ))
        }
        confirmLabel={toggleTarget && !isActive(toggleTarget) ? 'Enable account' : 'Disable account'}
        destructive={!!toggleTarget && isActive(toggleTarget)}
        busy={toggling}
        onConfirm={confirmToggle}
        onClose={() => setToggleTarget(null)}
      />

      <Dialog
        open={!!pwTarget}
        onClose={pwBusy ? undefined : () => setPwTarget(null)}
        className="max-w-md"
      >
        <form onSubmit={submitPw} className="space-y-4">
          <div>
            <h2 className="font-display text-base font-semibold text-ink">Change password</h2>
            <p className="mt-1 text-xs leading-relaxed text-ink-muted">
              Set a new password for{' '}
              <span className="font-sans font-semibold text-ink">{pwTarget?.username}</span>. Their current
              password is not needed, and every device they are signed in on is signed out immediately.
            </p>
          </div>

          <Field label="New password" htmlFor="admin-pw" required>
            <Input
              id="admin-pw"
              type="text"
              autoComplete="new-password"
              value={pwValue}
              onChange={(e) => setPwValue(e.target.value)}
              placeholder="At least 6 characters"
              required
            />
          </Field>
          <p className="text-xs leading-relaxed text-ink-muted">
            Shown in plain text so you can read it back to them. Share it privately.
          </p>

          {pwError && (
            <p role="alert" className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/[0.08] px-3 py-2 text-xs text-destructive-ink">
              <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              {pwError}
            </p>
          )}

          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <Button type="button" variant="ghost" onClick={() => setPwTarget(null)} disabled={pwBusy}>
              Cancel
            </Button>
            <Button type="submit" disabled={pwBusy}>
              <KeyRound className="size-4" aria-hidden="true" />
              {pwBusy ? 'Saving…' : 'Change password'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
