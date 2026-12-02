import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, Pencil, User } from 'lucide-react';
import { api } from '../api.js';
import { downscaleAvatar, initialsOf } from '../lib/image.js';
import { Badge } from '../components/ui/badge.jsx';
import { Button } from '../components/ui/button.jsx';
import { ConfirmDialog } from '../components/ui/confirm-dialog.jsx';
import { EmptyState } from '../components/ui/empty-state.jsx';
import { Field } from '../components/ui/field.jsx';
import { Input } from '../components/ui/input.jsx';
import { PageHeader } from '../components/ui/page-header.jsx';
import { Panel, PanelHeader } from '../components/ui/panel.jsx';
import { Skeleton } from '../components/ui/skeleton.jsx';

const FIELDS = [
  'firstName',
  'middleName',
  'lastName',
  'dob',
  'email',
  'phone',
  'addrStreet',
  'addrBarangay',
  'addrCity',
  'addrProvince',
  'addrPostal',
];

// One page for viewing and editing a staff account; view mode simply disables every input.
// Username, role and password are not editable here.
export default function AccountDetail({ mode = 'view' }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const readOnly = mode === 'view';
  const [account, setAccount] = useState(null);
  const [f, setF] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    api(`/api/users/${encodeURIComponent(id)}`)
      .then((u) => {
        if (!alive) return;
        setAccount(u);
        const next = { avatar: u.avatar || null };
        for (const k of FIELDS) next[k] = u[k] || '';
        setF(next);
      })
      .catch(() => alive && setError('Could not load this account.'))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [id]);

  const set = (k) => (e) => setF((prev) => ({ ...prev, [k]: e.target.value }));

  const pick = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await downscaleAvatar(file);
      if (dataUrl.length > 50000) {
        setError('Picture still too large after shrink.');
        return;
      }
      setError('');
      setF((prev) => ({ ...prev, avatar: dataUrl }));
    } catch {
      setError('Could not read that image.');
    }
  };

  // Submitting only validates; the save happens once the confirmation modal is accepted.
  const handleSubmit = (e) => {
    e.preventDefault();
    if (readOnly) return;
    setError('');
    if (!f.firstName.trim() || !f.lastName.trim()) {
      setError('First and last name are required.');
      return;
    }
    setConfirmOpen(true);
  };

  const save = async () => {
    setSaving(true);
    try {
      const body = { avatar: f.avatar };
      for (const k of FIELDS) body[k] = String(f[k] || '').trim();
      await api(`/api/users/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      navigate(`/admin/${encodeURIComponent(id)}`);
    } catch (err) {
      setError(
        err.message === 'unreachable'
          ? 'Cannot reach the API server at localhost:4000. Please ensure the backend is running.'
          : err.message || 'Failed to save account.'
      );
      setSaving(false);
      setConfirmOpen(false);
    }
  };

  const header = (
    <PageHeader
      backTo="/admin"
      backLabel="Back to staff accounts"
      context={account?.username}
      title={readOnly ? 'Account details' : 'Edit account'}
      actions={
        readOnly && account ? (
          <Button onClick={() => navigate(`/admin/${encodeURIComponent(id)}/edit`)}>
            <Pencil className="size-4" aria-hidden="true" />
            Edit
          </Button>
        ) : null
      }
    />
  );

  if (loading) {
    return (
      <div className="space-y-6 text-ink">
        {header}
        <Panel className="space-y-4" aria-busy="true">
          <Skeleton className="h-5 w-48 rounded-sm" />
          <Skeleton className="h-10 w-full rounded-lg" />
          <Skeleton className="h-10 w-full rounded-lg" />
        </Panel>
      </div>
    );
  }

  if (!account || !f) {
    return (
      <div className="space-y-6 text-ink">
        {header}
        <Panel padding="sm">
          <EmptyState
            icon={User}
            title="Account not found"
            description={error || 'No account matches this link.'}
            actionText="Back to staff accounts"
            onAction={() => navigate('/admin')}
          />
        </Panel>
      </div>
    );
  }

  const fullName = [f.firstName, f.middleName, f.lastName].map((x) => x.trim()).filter(Boolean).join(' ');
  const active = Number(account.active) !== 0;

  return (
    <div className="space-y-6 text-ink">
      {header}

      <form onSubmit={handleSubmit}>
        <Panel className="space-y-6">
          <PanelHeader icon={User} title="Account information" />

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/[0.12] p-3 text-xs text-destructive-ink"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 border-t border-line pt-5">
            <span className="font-sans text-sm font-semibold text-ink">{account.username}</span>
            <Badge variant={account.role === 'admin' ? 'default' : 'neutral'}>
              {account.role === 'admin' ? 'Admin' : 'Staff'}
            </Badge>
            {active ? <Badge variant="success">Active</Badge> : <Badge variant="neutral">Disabled</Badge>}
          </div>

          <fieldset disabled={readOnly || saving} className="min-w-0 space-y-6 border-0 p-0">
            <div className="space-y-3 border-t border-line pt-5">
              <h3 className="font-display text-xs font-semibold text-accent-ink">Identity</h3>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="First name" htmlFor="acct-first" required={!readOnly}>
                  <Input id="acct-first" required value={f.firstName} onChange={set('firstName')} />
                </Field>
                <Field label="Middle name" htmlFor="acct-middle">
                  <Input id="acct-middle" value={f.middleName} onChange={set('middleName')} />
                </Field>
                <Field label="Last name" htmlFor="acct-last" required={!readOnly}>
                  <Input id="acct-last" required value={f.lastName} onChange={set('lastName')} />
                </Field>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Date of birth" htmlFor="acct-dob">
                  <Input id="acct-dob" type="date" value={f.dob} onChange={set('dob')} />
                </Field>
              </div>
            </div>

            <div className="space-y-3 border-t border-line pt-5">
              <h3 className="font-display text-xs font-semibold text-accent-ink">Contact</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Email" htmlFor="acct-email">
                  <Input id="acct-email" type="email" value={f.email} onChange={set('email')} />
                </Field>
                <Field label="Phone" htmlFor="acct-phone">
                  <Input id="acct-phone" value={f.phone} onChange={set('phone')} />
                </Field>
              </div>
            </div>

            <div className="space-y-3 border-t border-line pt-5">
              <h3 className="font-display text-xs font-semibold text-accent-ink">Address</h3>
              <Field label="Street / house no." htmlFor="acct-street">
                <Input id="acct-street" value={f.addrStreet} onChange={set('addrStreet')} />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Barangay" htmlFor="acct-barangay">
                  <Input id="acct-barangay" value={f.addrBarangay} onChange={set('addrBarangay')} />
                </Field>
                <Field label="City / municipality" htmlFor="acct-city">
                  <Input id="acct-city" value={f.addrCity} onChange={set('addrCity')} />
                </Field>
                <Field label="Province" htmlFor="acct-province">
                  <Input id="acct-province" value={f.addrProvince} onChange={set('addrProvince')} />
                </Field>
                <Field label="Postal code" htmlFor="acct-postal">
                  <Input id="acct-postal" className="font-sans" value={f.addrPostal} onChange={set('addrPostal')} />
                </Field>
              </div>
            </div>

            <div className="border-t border-line pt-5">
              <Field label="Photo" htmlFor="acct-photo">
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-surface-subtle">
                    {f.avatar ? (
                      <img src={f.avatar} alt="Account photo" className="size-full object-cover" />
                    ) : (
                      <span className="font-display text-lg font-semibold text-accent-ink">
                        {initialsOf(fullName || account.username)}
                      </span>
                    )}
                  </div>
                  {!readOnly && (
                    <>
                      <div className="min-w-[200px] flex-1">
                        <Input
                          id="acct-photo"
                          type="file"
                          accept="image/*"
                          onChange={pick}
                          className="h-auto py-1.5 file:mr-3 file:rounded-md file:border-0 file:bg-accent-soft file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-accent-ink hover:file:bg-accent-soft/80"
                        />
                      </div>
                      {f.avatar && (
                        <Button type="button" size="sm" variant="outline" onClick={() => setF((prev) => ({ ...prev, avatar: null }))}>
                          Remove
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </Field>
            </div>
          </fieldset>

          {!readOnly && (
            <div className="flex items-center justify-end gap-2.5 border-t border-line pt-4">
              <Button type="button" variant="outline" onClick={() => navigate(`/admin/${encodeURIComponent(id)}`)} disabled={saving}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                Save changes
              </Button>
            </div>
          )}
        </Panel>
      </form>

      <ConfirmDialog
        open={confirmOpen}
        title="Save these changes?"
        description={
          <>
            The details for <span className="font-semibold text-ink">{account.username}</span> will be updated. Their username,
            role and password stay the same.
          </>
        }
        confirmLabel="Save changes"
        busy={saving}
        onConfirm={save}
        onClose={() => setConfirmOpen(false)}
      />
    </div>
  );
}
