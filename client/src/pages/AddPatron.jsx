import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Library,
  Printer,
  QrCode,
  UserPlus,
  Users,
} from 'lucide-react';
import { api, API_BASE } from '../api.js';
import { cn } from '../lib/cn.js';
import { Badge } from '../components/ui/badge.jsx';
import { Button } from '../components/ui/button.jsx';
import { Input } from '../components/ui/input.jsx';

const EMPTY = {
  firstName: '', middleName: '', lastName: '', email: '', contact: '', contact2: '',
  addrStreet: '', addrBarangay: '', addrCity: '', addrProvince: '', addrPostal: '', avatar: null,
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
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const pick = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const dataUrl = await downscale(file);
      if (dataUrl.length > 50000) { setError('Picture still too large after shrink.'); return; }
      setError('');
      setF({ ...f, avatar: dataUrl });
    } catch { setError('Could not read that image.'); }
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

  if (result) {
    return (
      <div className="space-y-6 text-ink">
        <header className="flex flex-col justify-between gap-4 rounded-md border border-success/30 bg-surface p-5 shadow-card sm:flex-row sm:items-center sm:p-6">
          <div className="space-y-1.5">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-success">
              <CheckCircle2 className="size-4" /> Registration successful
            </p>
            <h1 className="font-serif text-3xl font-semibold leading-tight tracking-tight text-ink sm:text-[2rem]">{result.name} is a member</h1>
            <p className="font-mono text-xs text-muted-foreground">{result.code} · print the pass once for their library card</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={() => window.print()}><Printer className="size-4" /> Print pass</Button>
            <Button variant="outline" onClick={resetForm}><UserPlus className="size-4" /> Add another</Button>
            <Button onClick={() => navigate('/patrons')}><Users className="size-4" /> View members</Button>
          </div>
        </header>

        {/* Issued pass — the QR image is produced by the server. */}
        <Panel className="mx-auto max-w-sm space-y-4 text-center">
          <div className="border-b border-line pb-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-accent">Sto. Tomas Municipal Library</p>
            <p className="mt-0.5 text-xs text-muted-foreground">Official patron pass</p>
          </div>
          <div className="flex flex-col items-center gap-3">
            {result.avatar ? (
              <img src={result.avatar} alt={`${result.name} photo`} className="size-20 rounded-sm border border-line object-cover" />
            ) : (
              <span aria-hidden="true" className="flex size-20 items-center justify-center rounded-sm border border-line bg-accent-soft text-2xl font-semibold text-accent">
                {initials(result.name)}
              </span>
            )}
            <div>
              <h2 className="text-sm font-bold text-ink">{result.name}</h2>
              <p className="font-mono text-xs text-muted-foreground">{result.code}</p>
              <Badge variant="neutral" className="mt-1.5">Circulation borrower</Badge>
            </div>
          </div>
          <div className="inline-flex flex-col items-center rounded-sm border border-line bg-white p-3 shadow-xs">
            <img src={`${API_BASE}/api/qr/${result.code}`} alt={`Library card QR for ${result.name}`} className="size-48 object-contain" />
            <p className="mt-2 font-mono text-xs font-bold text-slate-800">{result.code}</p>
          </div>
          <p className="flex items-center justify-center gap-1.5 border-t border-line pt-3 text-[10px] text-muted-foreground">
            <QrCode className="size-3" /> Present this pass at the circulation desk
          </p>
        </Panel>
      </div>
    );
  }

  return (
    <div className="space-y-6 text-ink">
      <button
        type="button"
        onClick={() => navigate('/patrons')}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-accent"
      >
        <ArrowLeft className="size-3.5" /> Back to library members
      </button>

      {/* Masthead — the page's single serif moment. */}
      <header className="rounded-md border border-line bg-surface p-5 shadow-card sm:p-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-accent">Borrower membership intake</p>
        <h1 className="mt-1.5 font-serif text-3xl font-semibold leading-tight tracking-tight text-ink sm:text-[2rem]">Register a borrower</h1>
        <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-muted-foreground">
          Record the member's details and issue a Sto. Tomas library pass with a server-generated QR code.
        </p>
      </header>

      <div className="mx-auto max-w-2xl">
        <Panel>
          <form onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <div role="alert" className="flex items-start gap-2 rounded-sm border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">Identity</p>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="First name" required><Input required placeholder="e.g. Juan" value={f.firstName} onChange={set('firstName')} /></Field>
                <Field label="Middle name"><Input placeholder="e.g. Santos" value={f.middleName} onChange={set('middleName')} /></Field>
                <Field label="Last name" required><Input required placeholder="e.g. Dela Cruz" value={f.lastName} onChange={set('lastName')} /></Field>
              </div>
            </div>

            <div className="space-y-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">Contact</p>
              <Field label="Email"><Input type="email" placeholder="e.g. juan@example.com" value={f.email} onChange={set('email')} /></Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Contact"><Input placeholder="e.g. +63 900 000 0000" value={f.contact} onChange={set('contact')} /></Field>
                <Field label="Secondary contact"><Input placeholder="e.g. +63 900 000 0001" value={f.contact2} onChange={set('contact2')} /></Field>
              </div>
            </div>

            <div className="space-y-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">Address</p>
              <Field label="Street / house no."><Input placeholder="e.g. 123 Rizal St." value={f.addrStreet} onChange={set('addrStreet')} /></Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Barangay"><Input value={f.addrBarangay} onChange={set('addrBarangay')} /></Field>
                <Field label="City / municipality"><Input value={f.addrCity} onChange={set('addrCity')} /></Field>
                <Field label="Province"><Input value={f.addrProvince} onChange={set('addrProvince')} /></Field>
                <Field label="Postal code"><Input className="font-mono" value={f.addrPostal} onChange={set('addrPostal')} /></Field>
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Photo</p>
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-sm border border-line bg-canvas">
                  {f.avatar ? (
                    <img src={f.avatar} alt="Member photo preview" className="size-full object-cover" />
                  ) : (
                    <span className="text-2xl font-bold text-muted-foreground">?</span>
                  )}
                </div>
                <input type="file" accept="image/*" onChange={pick} className="text-xs file:mr-3 file:rounded-sm file:border file:border-line file:bg-canvas file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-ink hover:file:bg-accent-soft focus-visible:rounded-sm focus-visible:ring-[3px] focus-visible:ring-accent/25" />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-line pt-4">
              <Button variant="outline" onClick={() => navigate('/patrons')}>Cancel</Button>
              <Button type="submit" disabled={submitting}>{submitting ? 'Registering…' : 'Save member'}</Button>
            </div>
          </form>
        </Panel>
        <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground">
          <Library className="size-3" /> Membership is free for registered Sto. Tomas residents and students.
        </p>
      </div>
    </div>
  );
}
