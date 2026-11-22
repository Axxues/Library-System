import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Library,
  MapPin,
  Save,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../api.js';
import { cn } from '../lib/cn.js';
import { Badge } from '../components/ui/badge.jsx';
import { Button } from '../components/ui/button.jsx';
import { Input } from '../components/ui/input.jsx';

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
  return (
    <section className={cn('min-w-0 rounded-md border border-line bg-surface p-5 shadow-card sm:p-6', className)}>
      {children}
    </section>
  );
}

function Field({ label, required, hint, children, className }) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {label}{required && <span className="text-destructive"> *</span>}
      </label>
      {children}
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

export default function Profile() {
  const [form, setForm] = useState(empty);
  const [role, setRole] = useState('');
  const [msg, setMsg] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  useEffect(() => {
    api('/api/profile')
      .then((p) => {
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
        setIsSuccess(false);
        setMsg(e.message === 'unreachable' ? 'Cannot reach the server.' : e.message);
      });
  }, []);

  const pick = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const dataUrl = await downscale(file);
      if (dataUrl.length > 50000) {
        setIsSuccess(false);
        setMsg('Picture still too large after shrink.');
        return;
      }
      setForm((f) => ({ ...f, avatar: dataUrl }));
    } catch {
      setIsSuccess(false);
      setMsg('Could not read that image.');
    }
  };

  const save = async () => {
    setMsg('');
    if (!form.firstName || !form.lastName) {
      setIsSuccess(false);
      setMsg('First and last name are required.');
      return;
    }
    setBusy(true);
    try {
      await api('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const staff = JSON.parse(localStorage.getItem('staff') || '{}');
      localStorage.setItem('staff', JSON.stringify({ ...staff, avatar: form.avatar || null }));
      setIsSuccess(true);
      setMsg('Profile saved successfully.');
    } catch (e) {
      setIsSuccess(false);
      setMsg(e.message === 'unreachable' ? 'Cannot reach the server.' : e.message);
    } finally {
      setBusy(false);
    }
  };

  const fullName = form.firstName || form.lastName
    ? `${form.firstName} ${form.lastName}`.trim()
    : 'Staff member';

  return (
    <div className="mx-auto max-w-5xl space-y-5 animate-fade-in">
      {/* Civic page header */}
      <header className="relative overflow-hidden rounded-md border border-line bg-surface px-6 py-6 shadow-card">
        <div className="absolute inset-x-0 top-0 h-0.5 bg-accent" aria-hidden="true" />
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-sm border border-line bg-accent-soft text-accent">
              <Library className="size-5 stroke-[1.7]" />
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-accent">Account management</p>
              <h1 className="mt-0.5 font-serif text-3xl font-semibold tracking-tight text-ink">Staff profile</h1>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Your municipal circulation desk credentials and personnel record.
              </p>
            </div>
          </div>
          <Badge variant="neutral" className="self-start uppercase">
            {role || 'Desk staff'}
          </Badge>
        </div>
      </header>

      {msg && (
        <div
          role="alert"
          className={cn(
            'flex items-start gap-2.5 rounded-sm border p-3.5 text-xs',
            isSuccess
              ? 'border-success/30 bg-success/10 text-success'
              : 'border-destructive/30 bg-destructive/10 text-destructive'
          )}
        >
          {isSuccess ? (
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
          ) : (
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
          )}
          <span>{msg}</span>
        </div>
      )}

      <div className="grid gap-5 md:grid-cols-[260px_1fr]">
        {/* Avatar / identity card */}
        <Panel className="space-y-4 text-center">
          <div className="mx-auto flex size-28 items-center justify-center overflow-hidden rounded-sm border border-line bg-canvas shadow-xs">
            {form.avatar ? (
              <img src={form.avatar} alt="Staff avatar preview" className="size-full object-cover" />
            ) : (
              <span aria-hidden="true" className="font-serif text-4xl font-semibold text-accent">
                {(form.firstName || 'S').charAt(0).toUpperCase()}
              </span>
            )}
          </div>
          <div>
            <h2 className="text-sm font-semibold text-ink">{fullName}</h2>
            <p className="mt-0.5 break-words font-mono text-[11px] text-muted-foreground">
              {form.email || 'No email registered'}
            </p>
          </div>
          <label className="inline-flex w-full cursor-pointer items-center justify-center rounded-sm border border-line bg-canvas px-3 py-2 text-xs font-semibold text-ink shadow-xs transition-colors hover:bg-accent-soft focus-within:ring-[3px] focus-within:ring-accent/30">
            <Camera className="mr-2 size-4 text-muted-foreground" />
            Upload new photo
            <input type="file" accept="image/*" onChange={pick} className="hidden" />
          </label>
          <p className="text-[11px] text-muted-foreground">JPG or PNG, resized and stored with your record.</p>
        </Panel>

        <div className="space-y-5">
          {/* Identity & contact */}
          <Panel className="space-y-4">
            <div className="flex items-center gap-2 border-b border-line pb-3">
              <ShieldCheck className="size-4 text-accent" />
              <h2 className="text-sm font-semibold text-ink">Identity &amp; contact</h2>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="First name" required><Input value={form.firstName} onChange={set('firstName')} placeholder="Juan" /></Field>
              <Field label="Middle name"><Input value={form.middleName} onChange={set('middleName')} placeholder="Santos" /></Field>
              <Field label="Last name" required><Input value={form.lastName} onChange={set('lastName')} placeholder="Dela Cruz" /></Field>
              <Field label="Date of birth"><Input type="date" value={form.dob} onChange={set('dob')} /></Field>
              <Field label="Work email"><Input value={form.email} onChange={set('email')} placeholder="staff@stotomas.gov.ph" /></Field>
              <Field label="Phone number"><Input value={form.phone} onChange={set('phone')} placeholder="+63 900 000 0000" /></Field>
            </div>
          </Panel>

          {/* Address + save */}
          <Panel className="space-y-4">
            <div className="flex items-center gap-2 border-b border-line pb-3">
              <MapPin className="size-4 text-accent" />
              <h2 className="text-sm font-semibold text-ink">Address details</h2>
            </div>
            <div className="space-y-4">
              <Field label="Street / house no."><Input value={form.addrStreet} onChange={set('addrStreet')} placeholder="123 Rizal St." /></Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Barangay"><Input value={form.addrBarangay} onChange={set('addrBarangay')} /></Field>
                <Field label="City / municipality"><Input value={form.addrCity} onChange={set('addrCity')} /></Field>
                <Field label="Province"><Input value={form.addrProvince} onChange={set('addrProvince')} /></Field>
                <Field label="Postal code"><Input value={form.addrPostal} onChange={set('addrPostal')} className="font-mono" /></Field>
              </div>
            </div>
            <div className="flex justify-end border-t border-line pt-4">
              <Button onClick={save} disabled={busy}>
                <Save className="size-4" />
                {busy ? 'Saving…' : 'Save changes'}
              </Button>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
