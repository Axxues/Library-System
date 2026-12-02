import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Printer,
  QrCode,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { api, API_BASE } from '../api.js';
import policy from '../../../shared/policy.json';
import { BrandLogo } from '../components/brand-logo.jsx';
import { Badge } from '../components/ui/badge.jsx';
import { Button } from '../components/ui/button.jsx';
import { ConfirmDialog } from '../components/ui/confirm-dialog.jsx';
import { Field } from '../components/ui/field.jsx';
import { Input } from '../components/ui/input.jsx';
import { PageHeader } from '../components/ui/page-header.jsx';
import { PrintSheet } from '../components/ui/print-sheet.jsx';
import { PhotoCropper } from '../components/photo-cropper.jsx';
import { imageFileError } from '../lib/upload.js';
import { Panel, PanelHeader } from '../components/ui/panel.jsx';
import { useToast } from '../components/ui/toast.jsx';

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

function initials(name) {
  const parts = String(name || 'P').trim().split(/\s+/).filter(Boolean);
  return (parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0] || 'P')[0]).toUpperCase();
}

export default function AddPatron() {
  const navigate = useNavigate();
  const toast = useToast();
  const [f, setF] = useState(EMPTY);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [cropFile, setCropFile] = useState(null);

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

  // Submitting only validates; the registration happens once the confirmation modal is accepted.
  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');
    if (!f.firstName.trim() || !f.lastName.trim()) {
      setError('First and last name are required.');
      return;
    }
    setConfirmOpen(true);
  };

  const register = async () => {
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
      toast.success(`${data.name} registered successfully.`);
    } catch (err) {
      setError(
        err.message === 'unreachable'
          ? 'Cannot reach the API server at localhost:4000. Please ensure the backend is running.'
          : err.message || 'Failed to register member.'
      );
    } finally {
      setSubmitting(false);
      setConfirmOpen(false);
    }
  };

  const resetForm = () => {
    setF(EMPTY);
    setError('');
    setResult(null);
  };

  // Post-registration QR pass confirmation screen
  if (result) {
    const passCard = (
      <div className="mx-auto max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-elevated print:shadow-none">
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
          <span className="rounded-md border border-slate-300 bg-white px-2.5 py-0.5 font-sans text-xs font-bold text-slate-900">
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
              <p className="mt-0.5 font-sans text-xs font-semibold text-slate-600">{result.code}</p>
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
            <p className="mt-2 font-sans text-xs font-bold text-slate-800">{result.code}</p>
          </div>
        </div>

        <div className="flex items-center justify-center gap-1.5 border-t border-slate-200 bg-slate-50 px-5 py-3 text-xs text-slate-600">
          <QrCode className="size-3.5 text-blue-700" aria-hidden="true" />
          <span>Present this pass at the circulation desk</span>
        </div>
      </div>
    );

    return (
      <div className="space-y-6 text-ink">
        <PrintSheet>{passCard}</PrintSheet>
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

        {passCard}
      </div>
    );
  }

  const previewName = [f.firstName, f.middleName, f.lastName]
    .map((x) => x.trim())
    .filter(Boolean)
    .join(' ');

  return (
    <div className="space-y-6 text-ink">
      <PageHeader
        backTo="/patrons"
        backLabel="Back to library members"
        title="Register patron"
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
                  className="font-sans"
                  value={f.addrPostal}
                  onChange={set('addrPostal')}
                />
              </Field>
            </div>
          </div>
        </Panel>

        {/* Right: photo upload & submit controls */}
        <div className="space-y-6">
          <Panel className="space-y-4">
            <Field label="Photo (optional)" htmlFor="patron-photo">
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
              <PhotoCropper
                file={cropFile}
                onCancel={() => setCropFile(null)}
                onConfirm={applyCrop}
                title="Crop patron photo"
              />
            </Field>
          </Panel>

          <Panel className="space-y-4">
            {policy.borrowLimitEnabled && (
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
            )}

            <div className="flex flex-wrap items-center justify-end gap-2.5">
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

      <ConfirmDialog
        open={confirmOpen}
        title="Register this patron?"
        description={
          <>
            <span className="font-semibold text-ink">
              {[f.firstName, f.middleName, f.lastName].map((x) => x.trim()).filter(Boolean).join(' ')}
            </span>{' '}
            will be added to the library members and issued a QR pass.
          </>
        }
        confirmLabel="Register patron"
        busy={submitting}
        onConfirm={register}
        onClose={() => setConfirmOpen(false)}
      />
    </div>
  );
}
