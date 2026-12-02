import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, Pencil, User } from 'lucide-react';
import { api } from '../api.js';
import { PhotoCropper } from '../components/photo-cropper.jsx';
import { imageFileError } from '../lib/upload.js';
import { Button } from '../components/ui/button.jsx';
import { ConfirmDialog } from '../components/ui/confirm-dialog.jsx';
import { EmptyState } from '../components/ui/empty-state.jsx';
import { Field } from '../components/ui/field.jsx';
import { Input } from '../components/ui/input.jsx';
import { PageHeader } from '../components/ui/page-header.jsx';
import { Panel, PanelHeader } from '../components/ui/panel.jsx';
import { useToast } from '../components/ui/toast.jsx';
import { Skeleton } from '../components/ui/skeleton.jsx';

const FIELDS = [
  'firstName',
  'middleName',
  'lastName',
  'email',
  'contact',
  'contact2',
  'addrStreet',
  'addrBarangay',
  'addrCity',
  'addrProvince',
  'addrPostal',
];

function initials(name) {
  const parts = String(name || 'P').trim().split(/\s+/).filter(Boolean);
  return (parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0] || 'P')[0]).toUpperCase();
}

// One page for both viewing and editing a member; view mode simply disables every input.
export default function PatronDetail({ mode = 'view' }) {
  const { code } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const readOnly = mode === 'view';
  const [f, setF] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [cropFile, setCropFile] = useState(null);

  useEffect(() => {
    let alive = true;
    api(`/api/patrons/${encodeURIComponent(code)}`)
      .then((p) => {
        if (!alive) return;
        if (!p || !p.code) {
          setF(null);
          return;
        }
        const next = { name: p.name || '', avatar: p.avatar || null };
        for (const k of FIELDS) next[k] = p[k] || '';
        // Older records only have a full name (and an email stored as the contact); fill the split fields from them.
        if (!next.firstName && !next.lastName) {
          const parts = next.name.trim().split(/\s+/).filter(Boolean);
          next.firstName = parts[0] || '';
          next.lastName = parts.length > 1 ? parts[parts.length - 1] : '';
          next.middleName = parts.slice(1, -1).join(' ');
        }
        if (!next.email && next.contact.includes('@')) {
          next.email = next.contact;
          next.contact = '';
        }
        setF(next);
      })
      .catch(() => alive && setError('Could not load this member.'))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [code]);

  const set = (k) => (e) => setF((prev) => ({ ...prev, [k]: e.target.value }));

  const pick = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const problem = imageFileError(file);
    if (problem) {
      setError(problem);
      return;
    }
    setError('');
    setCropFile(file);
  };

  const applyCrop = (dataUrl) => {
    setCropFile(null);
    if (dataUrl.length > 50000) {
      setError('Picture still too large after shrink.');
      return;
    }
    setError('');
    setF((prev) => ({ ...prev, avatar: dataUrl }));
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
      const body = { code };
      for (const [k, v] of Object.entries(f)) body[k] = k === 'avatar' ? v : String(v || '').trim();
      await api(`/api/patrons/${encodeURIComponent(code)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      toast.success('Member updated successfully.');
      navigate(`/patrons/${encodeURIComponent(code)}`);
    } catch (err) {
      setError(
        err.message === 'unreachable'
          ? 'Cannot reach the API server at localhost:4000. Please ensure the backend is running.'
          : err.message || 'Failed to save member.'
      );
    } finally {
      setSaving(false);
      setConfirmOpen(false);
    }
  };

  const header = (
    <PageHeader
      backTo="/patrons"
      backLabel="Back to patrons"
      context={code}
      title={readOnly ? 'Member details' : 'Edit member record'}
      actions={
        readOnly && f ? (
          <Button onClick={() => navigate(`/patrons/${encodeURIComponent(code)}/edit`)}>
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
          <Skeleton className="h-10 w-full rounded-lg" />
        </Panel>
      </div>
    );
  }

  if (!f) {
    return (
      <div className="space-y-6 text-ink">
        {header}
        <Panel padding="sm">
          <EmptyState
            icon={User}
            title="Member not found"
            description={error || 'No registered patron matches this code.'}
            actionText="Back to patrons"
            onAction={() => navigate('/patrons')}
          />
        </Panel>
      </div>
    );
  }

  const fullName = [f.firstName, f.middleName, f.lastName].map((x) => x.trim()).filter(Boolean).join(' ');

  return (
    <div className="space-y-6 text-ink">
      {header}

      <form onSubmit={handleSubmit}>
        <Panel className="space-y-6">
          <PanelHeader icon={User} title="Member information" />

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/[0.12] p-3 text-xs text-destructive-ink"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <fieldset disabled={readOnly || saving} className="min-w-0 space-y-6 border-0 p-0">
            <div className="space-y-3 border-t border-line pt-5">
              <h3 className="font-display text-xs font-semibold text-accent-ink">Identity</h3>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="First name" htmlFor="patron-first-name" required={!readOnly}>
                  <Input id="patron-first-name" required value={f.firstName} onChange={set('firstName')} />
                </Field>
                <Field label="Middle name" htmlFor="patron-middle-name">
                  <Input id="patron-middle-name" value={f.middleName} onChange={set('middleName')} />
                </Field>
                <Field label="Last name" htmlFor="patron-last-name" required={!readOnly}>
                  <Input id="patron-last-name" required value={f.lastName} onChange={set('lastName')} />
                </Field>
              </div>
            </div>

            <div className="space-y-3 border-t border-line pt-5">
              <h3 className="font-display text-xs font-semibold text-accent-ink">Contact</h3>
              <Field label="Email" htmlFor="patron-email">
                <Input id="patron-email" type="email" value={f.email} onChange={set('email')} />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Contact" htmlFor="patron-contact">
                  <Input id="patron-contact" value={f.contact} onChange={set('contact')} />
                </Field>
                <Field label="Secondary contact" htmlFor="patron-contact2">
                  <Input id="patron-contact2" value={f.contact2} onChange={set('contact2')} />
                </Field>
              </div>
            </div>

            <div className="space-y-3 border-t border-line pt-5">
              <h3 className="font-display text-xs font-semibold text-accent-ink">Address</h3>
              <Field label="Street / house no." htmlFor="patron-street">
                <Input id="patron-street" value={f.addrStreet} onChange={set('addrStreet')} />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Barangay" htmlFor="patron-barangay">
                  <Input id="patron-barangay" value={f.addrBarangay} onChange={set('addrBarangay')} />
                </Field>
                <Field label="City / municipality" htmlFor="patron-city">
                  <Input id="patron-city" value={f.addrCity} onChange={set('addrCity')} />
                </Field>
                <Field label="Province" htmlFor="patron-province">
                  <Input id="patron-province" value={f.addrProvince} onChange={set('addrProvince')} />
                </Field>
                <Field label="Postal code" htmlFor="patron-postal">
                  <Input id="patron-postal" className="font-sans" value={f.addrPostal} onChange={set('addrPostal')} />
                </Field>
              </div>
            </div>

            <div className="border-t border-line pt-5">
              <Field label="Photo" htmlFor="patron-photo">
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-surface-subtle">
                    {f.avatar ? (
                      <img src={f.avatar} alt="Member photo" className="size-full object-cover" />
                    ) : (
                      <span className="font-display text-lg font-semibold text-accent-ink">
                        {initials(fullName || f.name)}
                      </span>
                    )}
                  </div>
                  <div className="min-w-[200px] flex-1">
                    <Input
                      id="patron-photo"
                      type="file"
                      accept="image/*"
                      onChange={pick}
                      className="h-auto py-1.5 file:mr-3 file:rounded-md file:border-0 file:bg-accent-soft file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-accent-ink hover:file:bg-accent-soft/80"
                    />
                  </div>
                  {f.avatar && !readOnly && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setF((prev) => ({ ...prev, avatar: null }))}
                    >
                      Remove
                    </Button>
                  )}
                </div>
                <PhotoCropper
                  file={cropFile}
                  onCancel={() => setCropFile(null)}
                  onConfirm={applyCrop}
                  title="Crop patron photo"
                />
              </Field>
            </div>
          </fieldset>

          {!readOnly && (
            <div className="flex items-center justify-end gap-2.5 border-t border-line pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate(`/patrons/${encodeURIComponent(code)}`)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Save changes'}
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
            The record for <span className="font-semibold text-ink">{fullName || f.name}</span> ({code}) will be updated.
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
