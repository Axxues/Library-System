import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Library,
  Printer,
  QrCode,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { api, API_BASE } from '../api.js';
import policy from '../../../shared/policy.json';
import { isAdmin } from '../lib/session.js';
import { BrandLogo } from '../components/brand-logo.jsx';
import { Badge } from '../components/ui/badge.jsx';
import { Button } from '../components/ui/button.jsx';
import { Field } from '../components/ui/field.jsx';
import { Input } from '../components/ui/input.jsx';
import { PageHeader } from '../components/ui/page-header.jsx';
import { Panel, PanelHeader } from '../components/ui/panel.jsx';

const EMPTY = {
  firstName: '',
  middleName: '',
  lastName: '',
  email: '',
  contact: '',
  contact2: '',
  addrStreet: '',
  addrBarangay: '',
  addrCity: '',
  addrProvince: '',
  addrPostal: '',
  avatar: null,
};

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

function initials(name) {
  const parts = String(name || 'P').trim().split(/\s+/).filter(Boolean);
  return (parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0] || 'P')[0]).toUpperCase();
}

export default function AddPatron() {
  const navigate = useNavigate();
  const [f, setF] = useState(EMPTY);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  if (!isAdmin()) return <Navigate to="/patrons" replace />;

  const set = (k) => (e) => setF((prev) => ({ ...prev, [k]: e.target.value }));

  const pick = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await downscale(file);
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

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!f.firstName.trim() || !f.lastName.trim()) {
      setError('First and last name are required.');
      return;
    }
    setSubmitting(true);
    try {
      const body = {};
      for (const [k, v] of Object.entries(f)) body[k] = k === 'avatar' ? v : String(v || '').trim();
      const data = await api('/api/patrons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      setResult(data);
    } catch (err) {
      setError(
        err.message === 'unreachable'
          ? 'Cannot reach the API server at localhost:4000. Please ensure the backend is running.'
          : err.message || 'Failed to register member.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setF(EMPTY);
    setError('');
    setResult(null);
  };

  // Post-registration QR pass confirmation screen
  if (result) {
    return (
      <div className="space-y-6 text-ink">
        <PageHeader
          context="Registration successful"
          title={`${result.name} is registered`}
          description={`Member code ${result.code} issued · print the pass once for their library card.`}
          badge={
            <Badge variant="success" statusDot>
              <CheckCircle2 className="size-3.5" aria-hidden="true" />
              Pass issued
            </Badge>
          }
          actions={
            <>
              <Button variant="outline" onClick={() => window.print()}>
                <Printer className="size-4" aria-hidden="true" />
                Print pass
              </Button>
              <Button variant="outline" onClick={resetForm}>
                <UserPlus className="size-4" aria-hidden="true" />
                Register another
              </Button>
              <Button onClick={() => navigate('/patrons')}>
                <Users className="size-4" aria-hidden="true" />
                View members
              </Button>
            </>
          }
        />

        {/* Printable Municipal Library Member Card — QR is rendered by the server */}
        <div className="mx-auto max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-elevated">
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4">
            <div className="flex items-center gap-2.5">
              <BrandLogo className="size-9" />
              <div>
                <p className="font-display text-sm font-bold tracking-tight text-slate-900">
                  Sto. Tomas Municipal Library
                </p>
                <p className="text-[11px] font-medium text-slate-600">Municipal Library Member Card</p>
              </div>
            </div>
            <span className="rounded-md border border-slate-300 bg-white px-2.5 py-0.5 font-mono text-xs font-bold text-slate-900">
              {result.code}
            </span>
          </div>

          <div className="space-y-5 p-6 text-center">
            <div className="flex flex-col items-center gap-3">
              {result.avatar ? (
                <img
                  src={result.avatar}
                  alt={`${result.name} photo`}
                  className="size-20 rounded-xl border border-slate-200 object-cover"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="flex size-20 items-center justify-center rounded-xl border border-blue-200 bg-blue-50 font-display text-2xl font-semibold text-blue-800"
                >
                  {initials(result.name)}
                </span>
              )}
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">{result.name}</h2>
                <p className="mt-0.5 font-mono text-xs font-semibold text-slate-600">{result.code}</p>
                <span className="mt-2 inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-800">
                  Circulation borrower
                </span>
              </div>
            </div>

            <div className="inline-flex flex-col items-center rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
              <img
                src={`${API_BASE}/api/qr/${result.code}`}
                alt={`Library card QR for ${result.name}`}
                className="size-44 object-contain"
              />
              <p className="mt-2 font-mono text-xs font-bold text-slate-800">{result.code}</p>
            </div>
          </div>

          <div className="flex items-center justify-center gap-1.5 border-t border-slate-200 bg-slate-50 px-5 py-3 text-xs text-slate-600">
            <QrCode className="size-3.5 text-blue-700" aria-hidden="true" />
            <span>Present this pass at the circulation desk</span>
          </div>
        </div>
      </div>
    );
  }

  const previewName = [f.firstName, f.middleName, f.lastName]
    .map((x) => x.trim())
    .filter(Boolean)
    .join(' ');
  const previewAddress = [f.addrStreet, f.addrBarangay, f.addrCity, f.addrProvince, f.addrPostal]
    .map((x) => x.trim())
    .filter(Boolean)
    .join(', ');

  return (
    <div className="space-y-6 text-ink">
      <PageHeader
        backTo="/patrons"
        backLabel="Back to library members"
        context="Borrower membership intake"
        title="Register a borrower"
        description="Record the member's details and issue a Sto. Tomas library pass with a server-generated QR code."
      />

      <form onSubmit={handleSubmit} className="grid items-start gap-6 lg:grid-cols-[1.55fr_1fr]">
        {/* Left: sectioned intake form */}
        <Panel className="space-y-6">
          <PanelHeader
            icon={UserPlus}
            title="Member application"
            subtitle="Complete identity, contact, and residential details."
          />

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/[0.12] p-3 text-xs text-destructive-ink"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {/* Section 1: Identity */}
          <div className="space-y-3 border-t border-line pt-5">
            <h3 className="font-display text-xs font-semibold text-accent-ink">Identity</h3>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="First name" htmlFor="patron-first-name" required>
                <Input
                  id="patron-first-name"
                  required
                  placeholder="e.g. Juan"
                  value={f.firstName}
                  onChange={set('firstName')}
                />
              </Field>
              <Field label="Middle name" htmlFor="patron-middle-name">
                <Input
                  id="patron-middle-name"
                  placeholder="e.g. Santos"
                  value={f.middleName}
                  onChange={set('middleName')}
                />
              </Field>
              <Field label="Last name" htmlFor="patron-last-name" required>
                <Input
                  id="patron-last-name"
                  required
                  placeholder="e.g. Dela Cruz"
                  value={f.lastName}
                  onChange={set('lastName')}
                />
              </Field>
            </div>
          </div>

          {/* Section 2: Contact */}
          <div className="space-y-3 border-t border-line pt-5">
            <h3 className="font-display text-xs font-semibold text-accent-ink">Contact</h3>
            <Field label="Email" htmlFor="patron-email">
              <Input
                id="patron-email"
                type="email"
                placeholder="e.g. juan@example.com"
                value={f.email}
                onChange={set('email')}
              />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Contact" htmlFor="patron-contact">
                <Input
                  id="patron-contact"
                  placeholder="e.g. +63 900 000 0000"
                  value={f.contact}
                  onChange={set('contact')}
                />
              </Field>
              <Field label="Secondary contact" htmlFor="patron-contact2">
                <Input
                  id="patron-contact2"
                  placeholder="e.g. +63 900 000 0001"
                  value={f.contact2}
                  onChange={set('contact2')}
                />
              </Field>
            </div>
          </div>

          {/* Section 3: Address */}
          <div className="space-y-3 border-t border-line pt-5">
            <h3 className="font-display text-xs font-semibold text-accent-ink">Address</h3>
            <Field label="Street / house no." htmlFor="patron-street">
              <Input
                id="patron-street"
                placeholder="e.g. 123 Rizal St."
                value={f.addrStreet}
                onChange={set('addrStreet')}
              />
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
                <Input
                  id="patron-postal"
                  className="font-mono"
                  value={f.addrPostal}
                  onChange={set('addrPostal')}
                />
              </Field>
            </div>
          </div>

          {/* Section 4: Photo upload */}
          <div className="border-t border-line pt-5">
            <Field
              label="Photo (optional)"
              htmlFor="patron-photo"
              hint="JPG or PNG auto-compressed to fit the printed library pass."
            >
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-surface-subtle">
                  {f.avatar ? (
                    <img src={f.avatar} alt="Member photo preview" className="size-full object-cover" />
                  ) : (
                    <span className="font-display text-lg font-semibold text-accent-ink">
                      {previewName ? initials(previewName) : '?'}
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
                {f.avatar && (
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
            </Field>
          </div>
        </Panel>

        {/* Right: live Library Card preview & submit controls */}
        <div className="space-y-6">
          <Panel className="space-y-4">
            <PanelHeader
              title="Live library card preview"
              subtitle="Preview of the issued Sto. Tomas patron pass."
            />

            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-card">
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
                <div className="flex items-center gap-2">
                  <BrandLogo className="size-8" />
                  <div>
                    <p className="font-display text-xs font-bold tracking-tight text-slate-900">
                      Sto. Tomas Municipal Library
                    </p>
                    <p className="text-[10px] font-medium text-slate-600">Official member card</p>
                  </div>
                </div>
                <span className="rounded-md border border-slate-300 bg-white px-2 py-0.5 font-mono text-[11px] font-bold text-slate-700">
                  P-XXXX
                </span>
              </div>

              <div className="flex items-start gap-3.5 p-4">
                {f.avatar ? (
                  <img
                    src={f.avatar}
                    alt="Preview member avatar"
                    className="size-14 shrink-0 rounded-lg border border-slate-200 object-cover"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="flex size-14 shrink-0 items-center justify-center rounded-lg border border-blue-200 bg-blue-50 font-display text-base font-semibold text-blue-800"
                  >
                    {previewName ? initials(previewName) : 'ST'}
                  </span>
                )}
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="truncate font-display text-sm font-bold text-slate-900">
                    {previewName || 'Member full name'}
                  </p>
                  <p className="text-xs font-semibold text-blue-800">Circulation borrower</p>
                  <p className="truncate text-xs text-slate-600">
                    {f.contact.trim() || f.email.trim() || 'Contact number or email'}
                  </p>
                  {previewAddress && (
                    <p className="line-clamp-2 text-[11px] text-slate-500">{previewAddress}</p>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-2 text-[11px] text-slate-600">
                <span>Authorized civic pass</span>
                <span className="font-mono">QR minted on save</span>
              </div>
            </div>
          </Panel>

          <Panel className="space-y-4">
            <div className="space-y-2 rounded-lg border border-line bg-surface-subtle p-3.5 text-xs text-ink-muted">
              <div className="flex items-center gap-2 font-medium text-ink">
                <ShieldCheck className="size-4 shrink-0 text-accent-ink" aria-hidden="true" />
                <span>Borrowing privilege</span>
              </div>
              <p className="leading-relaxed">
                New members may borrow up to{' '}
                <span className="font-semibold tabular-nums text-ink">{policy.borrowLimit}</span>{' '}
                concurrent titles once their QR pass is issued.
              </p>
            </div>

            <div className="flex items-start gap-2 text-xs text-ink-muted">
              <Library className="mt-0.5 size-3.5 shrink-0 text-accent-ink" aria-hidden="true" />
              <span>Membership is free for registered Sto. Tomas residents and students.</span>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-line pt-4">
              <Button type="button" variant="outline" onClick={() => navigate('/patrons')}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                <UserPlus className="size-4" aria-hidden="true" />
                {submitting ? 'Registering…' : 'Register patron'}
              </Button>
            </div>
          </Panel>
        </div>
      </form>
    </div>
  );
}
