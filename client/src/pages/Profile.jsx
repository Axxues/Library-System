import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Lock,
  MapPin,
  Save,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../api.js';
import { cn } from '../lib/cn.js';
import { PhotoCropper } from '../components/photo-cropper.jsx';
import { ConfirmDialog } from '../components/ui/confirm-dialog.jsx';
import { imageFileError } from '../lib/upload.js';
import { Badge } from '../components/ui/badge.jsx';
import { Button } from '../components/ui/button.jsx';
import { Field } from '../components/ui/field.jsx';
import { Input } from '../components/ui/input.jsx';
import { PageHeader } from '../components/ui/page-header.jsx';
import { Panel, PanelHeader } from '../components/ui/panel.jsx';
import { useToast } from '../components/ui/toast.jsx';

const empty = {
  firstName: '',
  middleName: '',
  lastName: '',
  dob: '',
  email: '',
  phone: '',
  addrStreet: '',
  addrBarangay: '',
  addrCity: '',
  addrProvince: '',
  addrPostal: '',
  avatar: null,
};

export default function Profile() {
  const toast = useToast();
  const [form, setForm] = useState(empty);
  const [cropFile, setCropFile] = useState(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [role, setRole] = useState('');
  const [msg, setMsg] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);
  const [busy, setBusy] = useState(false);

  // Password change is its own form: it must not submit with the profile form,
  // and it needs the current password even though the rest of the page does not.
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [pwBusy, setPwBusy] = useState(false);
  const [pwErr, setPwErr] = useState('');
  const [pwDone, setPwDone] = useState('');
  const setPwField = (k) => (e) => setPw((p) => ({ ...p, [k]: e.target.value }));

  const savePassword = async (e) => {
    e.preventDefault();
    setPwErr('');
    setPwDone('');
    if (pw.next !== pw.confirm) return setPwErr('New passwords do not match.');
    if (pw.next.length < 6) return setPwErr('New password must be at least 6 characters.');
    setPwBusy(true);
    try {
      const result = await api('/api/settings/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ current: pw.current, next: pw.next }),
      });
      setPw({ current: '', next: '', confirm: '' });
      // The old token stops matching once the hash changes, so swap it for the
      // fresh one the endpoint issues or the next request would 401.
      if (result.token) localStorage.setItem('token', result.token);
      setPwDone('Password updated.');
    } catch (err) {
      setPwErr(
        err.message === 'unreachable'
          ? 'Cannot reach the server.'
          : err.message === 'unauthorized'
            ? 'Session expired. Sign in again.'
            : 'Current password is incorrect.'
      );
    } finally {
      setPwBusy(false);
    }
  };

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  useEffect(() => {
    let live = true;
    api('/api/profile')
      .then((p) => {
        if (!live) return;
        setRole(p.role || '');
        const f = { ...empty };
        for (const key of Object.keys(empty)) {
          if (p[key] !== null && p[key] !== undefined) {
            f[key] = key === 'dob' && p.dob ? String(p.dob).slice(0, 10) : p[key];
          }
        }
        setForm(f);
      })
      .catch((e) => {
        if (!live) return;
        setIsSuccess(false);
        setMsg(e.message === 'unreachable' ? 'Cannot reach the server.' : e.message);
      });
    return () => {
      live = false;
    };
  }, []);

  const pick = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const problem = imageFileError(file);
    if (problem) {
      setIsSuccess(false);
      setMsg(problem);
      return;
    }
    setMsg('');
    setCropFile(file);
  };

  const applyCrop = (dataUrl) => {
    setCropFile(null);
    if (dataUrl.length > 50000) {
      setIsSuccess(false);
      setMsg('Picture still too large after shrink.');
      return;
    }
    setMsg('');
    setForm((f) => ({ ...f, avatar: dataUrl }));
  };

  // Submitting only validates; the profile is saved once the confirmation modal is accepted.
  const requestSave = (e) => {
    e?.preventDefault();
    setMsg('');
    if (!form.firstName || !form.lastName) {
      setIsSuccess(false);
      setMsg('First and last name are required.');
      return;
    }
    setConfirmOpen(true);
  };

  const save = async () => {
    setBusy(true);
    try {
      await api('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const staff = JSON.parse(localStorage.getItem('staff') || '{}');
      localStorage.setItem('staff', JSON.stringify({ ...staff, avatar: form.avatar || null }));
      window.dispatchEvent(new CustomEvent('stlu-profile-changed', { detail: { avatar: form.avatar || null } }));
      setMsg('');
      toast.success('Profile saved successfully.');
    } catch (err) {
      setIsSuccess(false);
      setMsg(err.message === 'unreachable' ? 'Cannot reach the server.' : err.message);
    } finally {
      setBusy(false);
      setConfirmOpen(false);
    }
  };

  const fullName =
    form.firstName || form.lastName
      ? `${form.firstName} ${form.lastName}`.trim()
      : 'Staff member';

  return (
    <div className="mx-auto max-w-5xl space-y-6 text-ink">
      <PageHeader
        context="Account management"
        title="Staff profile"
        description="Your municipal circulation desk credentials and personnel record."
        badge={<Badge variant="neutral">{role || 'Desk staff'}</Badge>}
      />

      {msg && (
        <div
          role="alert"
          className={cn(
            'flex items-start gap-2.5 rounded-lg border p-3.5 text-xs',
            isSuccess
              ? 'border-success/30 bg-success/[0.12] text-success-ink'
              : 'border-destructive/30 bg-destructive/[0.12] text-destructive-ink'
          )}
        >
          {isSuccess ? (
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          ) : (
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          )}
          <span>{msg}</span>
        </div>
      )}

      <div className="grid items-start gap-6 md:grid-cols-[280px_1fr]">
        {/* Left column: Staff identity & avatar upload card */}
        <Panel className="space-y-4 text-center">
          <div className="mx-auto flex size-28 items-center justify-center overflow-hidden rounded-xl border border-line bg-surface-subtle">
            {form.avatar ? (
              <img
                src={form.avatar}
                alt="Staff avatar preview"
                className="size-full object-cover"
              />
            ) : (
              <span
                aria-hidden="true"
                className="font-display text-4xl font-semibold text-accent-ink"
              >
                {(form.firstName || 'S').charAt(0).toUpperCase()}
              </span>
            )}
          </div>

          <div className="space-y-1">
            <h2 className="font-display text-base font-semibold text-ink">{fullName}</h2>
            <p className="break-words font-sans text-xs text-ink-muted">
              {form.email || 'No email registered'}
            </p>
          </div>

          <label className="inline-flex h-9 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-line bg-surface px-3 text-xs font-medium text-ink shadow-xs transition-colors hover:bg-surface-subtle focus-within:ring-[3px] focus-within:ring-accent/25">
            <Camera className="size-4 text-ink-muted" aria-hidden="true" />
            <span>Upload new photo</span>
            <input type="file" accept="image/*" onChange={pick} className="sr-only" />
          </label>

          <p className="text-xs leading-relaxed text-ink-muted">
            JPG or PNG, resized and stored with your record.
          </p>
          <PhotoCropper file={cropFile} onCancel={() => setCropFile(null)} onConfirm={applyCrop} title="Crop your photo" />
        </Panel>

        {/* Right column: personal details and password, kept in one grid cell so the
            2-column layout does not reflow. */}
        <div className="space-y-6">
        <form onSubmit={requestSave} className="space-y-6">
          <Panel className="space-y-5">
            <PanelHeader
              icon={ShieldCheck}
              title="Identity & contact"
              subtitle="Personal details and desk contact information."
              className="border-b border-line pb-3.5"
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="First name" htmlFor="profile-first-name" required>
                <Input
                  id="profile-first-name"
                  value={form.firstName}
                  onChange={set('firstName')}
                  placeholder="Juan"
                  required
                />
              </Field>
              <Field label="Middle name" htmlFor="profile-middle-name">
                <Input
                  id="profile-middle-name"
                  value={form.middleName}
                  onChange={set('middleName')}
                  placeholder="Santos"
                />
              </Field>
              <Field label="Last name" htmlFor="profile-last-name" required>
                <Input
                  id="profile-last-name"
                  value={form.lastName}
                  onChange={set('lastName')}
                  placeholder="Dela Cruz"
                  required
                />
              </Field>
              <Field label="Date of birth" htmlFor="profile-dob">
                <Input
                  id="profile-dob"
                  type="date"
                  value={form.dob}
                  onChange={set('dob')}
                  className="tabular-nums"
                />
              </Field>
              <Field label="Work email" htmlFor="profile-email">
                <Input
                  id="profile-email"
                  type="email"
                  value={form.email}
                  onChange={set('email')}
                  placeholder="staff@stotomas.gov.ph"
                />
              </Field>
              <Field label="Phone number" htmlFor="profile-phone">
                <Input
                  id="profile-phone"
                  type="tel"
                  value={form.phone}
                  onChange={set('phone')}
                  placeholder="+63 900 000 0000"
                />
              </Field>
            </div>
          </Panel>

          <Panel className="space-y-5">
            <PanelHeader
              icon={MapPin}
              title="Address details"
              subtitle="Residential address for personnel records."
              className="border-b border-line pb-3.5"
            />
            <div className="space-y-4">
              <Field label="Street / house no." htmlFor="profile-street">
                <Input
                  id="profile-street"
                  value={form.addrStreet}
                  onChange={set('addrStreet')}
                  placeholder="123 Rizal St."
                />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Barangay" htmlFor="profile-barangay">
                  <Input
                    id="profile-barangay"
                    value={form.addrBarangay}
                    onChange={set('addrBarangay')}
                  />
                </Field>
                <Field label="City / municipality" htmlFor="profile-city">
                  <Input
                    id="profile-city"
                    value={form.addrCity}
                    onChange={set('addrCity')}
                  />
                </Field>
                <Field label="Province" htmlFor="profile-province">
                  <Input
                    id="profile-province"
                    value={form.addrProvince}
                    onChange={set('addrProvince')}
                  />
                </Field>
                <Field label="Postal code" htmlFor="profile-postal">
                  <Input
                    id="profile-postal"
                    value={form.addrPostal}
                    onChange={set('addrPostal')}
                    className="font-sans"
                  />
                </Field>
              </div>
            </div>

            <div className="flex justify-end border-t border-line pt-4">
              <Button type="submit" disabled={busy}>
                <Save className="size-4" aria-hidden="true" />
                {busy ? 'Saving…' : 'Save changes'}
              </Button>
            </div>
          </Panel>
        </form>

        {/* Security: kept outside the profile form above so the two never submit together. */}
        <form onSubmit={savePassword} className="space-y-6">
          <Panel className="space-y-5">
            <PanelHeader
              icon={Lock}
              title="Change password"
              subtitle="Enter your current password to set a new one."
              className="border-b border-line pb-3.5"
            />
            <div className="space-y-4">
              <Field label="Current password" htmlFor="profile-pw-current" required>
                <Input
                  id="profile-pw-current"
                  type="password"
                  autoComplete="current-password"
                  value={pw.current}
                  onChange={setPwField('current')}
                  required
                />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="New password" htmlFor="profile-pw-next" required>
                  <Input
                    id="profile-pw-next"
                    type="password"
                    autoComplete="new-password"
                    value={pw.next}
                    onChange={setPwField('next')}
                    required
                  />
                </Field>
                <Field label="Confirm new password" htmlFor="profile-pw-confirm" required>
                  <Input
                    id="profile-pw-confirm"
                    type="password"
                    autoComplete="new-password"
                    value={pw.confirm}
                    onChange={setPwField('confirm')}
                    required
                  />
                </Field>
              </div>
              <p className="text-xs leading-relaxed text-ink-muted">
                Minimum 6 characters. Any other device signed in to this account is signed out.
              </p>
            </div>

            {pwErr && (
              <p className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/[0.08] px-3 py-2 text-xs text-destructive-ink">
                <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                {pwErr}
              </p>
            )}
            {pwDone && (
              <p className="flex items-start gap-2 rounded-md border border-success/30 bg-success/[0.08] px-3 py-2 text-xs text-success-ink">
                <CheckCircle2 className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                {pwDone}
              </p>
            )}

            <div className="flex justify-end border-t border-line pt-4">
              <Button type="submit" variant="outline" disabled={pwBusy}>
                <Lock className="size-4" aria-hidden="true" />
                {pwBusy ? 'Updating…' : 'Update password'}
              </Button>
            </div>
          </Panel>
        </form>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Save profile changes?"
        description="Your name, contact details, address and photo will be updated on your staff record."
        confirmLabel="Save changes"
        busy={busy}
        onConfirm={save}
        onClose={() => setConfirmOpen(false)}
      />
    </div>
  );
}
