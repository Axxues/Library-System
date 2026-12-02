import { useState } from 'react';
import { API_BASE } from '../api';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Moon,
  ShieldCheck,
  Sun,
  User,
  Users,
} from 'lucide-react';
import { BrandLogo } from '../components/brand-logo.jsx';
import { Badge } from '../components/ui/badge.jsx';
import { Button } from '../components/ui/button.jsx';
import { Field } from '../components/ui/field.jsx';
import { Input } from '../components/ui/input.jsx';
import { Panel } from '../components/ui/panel.jsx';

const CAPABILITIES = [
  {
    icon: BookOpen,
    title: 'Dual-code circulation',
    description: 'Patron and accession QR verification for every checkout and return.',
  },
  {
    icon: Users,
    title: 'Patron registry',
    description: 'Resident cardholders, lending clearance, and complete loan history.',
  },
  {
    icon: ShieldCheck,
    title: 'Audited staff access',
    description: 'Role-scoped municipal credentials with two-factor verification.',
  },
];

export default function Login({ theme, setTheme }) {
  const [f, setF] = useState({ username: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [err, setErr] = useState('');
  const [step, setStep] = useState('pw');
  const [userId, setUserId] = useState(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  const go = async (creds = f) => {
    setBusy(true);
    setErr('');
    let r;
    try {
      const res = await fetch(`${API_BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(creds),
      });
      r = await res.json();
    } catch {
      setErr('Cannot reach the server — ensure the circulation backend is active.');
      setBusy(false);
      return;
    }
    setBusy(false);

    if (r.totpRequired) {
      setUserId(r.userId);
      setStep('totp');
      return;
    }
    if (r.token) {
      localStorage.setItem('token', r.token);
      localStorage.setItem(
        'staff',
        JSON.stringify({ username: creds.username, role: r.role || 'staff' })
      );
      location.href = '/desk';
    } else {
      setErr(r.error || 'Invalid username or password.');
    }
  };

  const goTotp = async () => {
    setBusy(true);
    setErr('');
    try {
      const res = await fetch(`${API_BASE}/api/auth/totp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, code }),
      });
      const r = await res.json();
      setBusy(false);
      if (r.token) {
        localStorage.setItem('token', r.token);
        localStorage.setItem(
          'staff',
          JSON.stringify({ username: f.username, role: r.role || 'staff' })
        );
        location.href = '/desk';
      } else {
        setErr('Invalid two-factor authentication code.');
      }
    } catch {
      setBusy(false);
      setErr('Cannot reach the server.');
    }
  };

  return (
    <div className="min-h-screen bg-canvas text-ink selection:bg-accent-soft lg:grid lg:grid-cols-[1.1fr_0.9fr]">
      {/* Civic masthead — Deep Civic Cobalt architectural surface with subtle hairline grid */}
      <div
        className="relative hidden flex-col justify-between overflow-hidden border-r border-white/10 px-10 py-11 text-white lg:flex xl:px-14 xl:py-14"
        style={{
          backgroundColor: '#0F295C',
          backgroundImage:
            'linear-gradient(to right, rgba(255, 255, 255, 0.045) 1px, transparent 1px), linear-gradient(to bottom, rgba(255, 255, 255, 0.045) 1px, transparent 1px), linear-gradient(160deg, #0F295C 0%, #172554 100%)',
          backgroundSize: '40px 40px, 40px 40px, 100% 100%',
        }}
      >
        <div className="relative flex items-start gap-4">
          <BrandLogo className="size-12 shrink-0 drop-shadow-md" />
          <div className="space-y-0.5">
            <p className="text-xs font-medium text-blue-200/85">
              Republic of the Philippines · Province of La Union
            </p>
            <p className="font-display text-xl font-semibold leading-tight tracking-tight text-white">
              Municipality of Sto. Tomas
            </p>
            <p className="text-xs text-blue-100/75">
              Public Library &amp; Archival Information Services
            </p>
          </div>
        </div>

        <div className="relative my-auto max-w-xl space-y-8 py-10">
          <div className="space-y-4">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-xs font-medium text-blue-100">
              <span className="live-dot" aria-hidden="true" />
              Circulation workstation · ILMS v2.4
            </span>

            <h1 className="font-display text-4xl font-semibold leading-[1.12] tracking-tight text-white">
              The public record of every book, every borrower, every day.
            </h1>

            <p className="max-w-lg text-sm leading-relaxed text-blue-100/80">
              Authorized municipal staff terminal for the custody and circulation of the
              Sto. Tomas Public Library collection — one quiet desk, connected to the whole
              community it serves.
            </p>
          </div>

          <ul className="divide-y divide-white/10 border-y border-white/10">
            {CAPABILITIES.map(({ icon: Icon, title, description }) => (
              <li key={title} className="flex items-start gap-3.5 py-3.5">
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] text-blue-200">
                  <Icon className="size-4 stroke-[1.75]" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 className="font-display text-sm font-semibold text-white">{title}</h2>
                  <p className="mt-0.5 text-xs leading-relaxed text-blue-100/75">
                    {description}
                  </p>
                </div>
              </li>
            ))}
          </ul>

          <blockquote className="border-l-2 border-blue-400/60 pl-4">
            <p className="font-display text-sm italic text-blue-100/90">
              &ldquo;Ang karunungan ay sandigan ng maunlad at mayabong na pamayanan.&rdquo;
            </p>
            <footer className="mt-1 text-xs font-medium text-blue-200/70">
              Sto. Tomas Municipal Library Charter
            </footer>
          </blockquote>
        </div>

        <div className="relative border-t border-white/15 pt-4 text-xs leading-relaxed text-blue-100/70">
          <p className="font-semibold text-blue-100">
            Notice of system use &amp; data privacy compliance
          </p>
          <p className="mt-1 max-w-2xl">
            This system processes official public library records under Republic Act No. 10173
            (Data Privacy Act of 2012). Access is restricted to authorized library staff and
            municipal personnel. All transactions are recorded.
          </p>
        </div>
      </div>

      {/* Right panel — clean canvas with theme toggle and single crisp Panel sign-in sheet */}
      <div className="relative flex min-h-screen flex-col bg-canvas px-5 py-6 sm:px-10 lg:min-h-0 lg:px-14 lg:py-10">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 lg:invisible">
            <BrandLogo className="size-9" />
            <div>
              <p className="font-display text-sm font-semibold leading-tight text-ink">
                Sto. Tomas Public Library
              </p>
              <p className="text-xs text-ink-muted">Circulation desk terminal</p>
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
            title={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
            aria-label="Toggle theme"
          >
            {theme === 'light' ? (
              <Moon className="size-4" />
            ) : (
              <Sun className="size-4 text-accent-ink" />
            )}
          </Button>
        </div>

        <div className="mx-auto flex w-full max-w-md flex-1 items-center py-8">
          <Panel padding="lg" className="w-full space-y-6">
            <div className="space-y-2">
              <Badge variant="info" statusDot>
                Staff authentication
              </Badge>
              <h2 className="font-display text-2xl font-semibold tracking-tight text-ink sm:text-[1.75rem]">
                {step === 'pw' ? 'Sign in to the desk' : 'Two-factor verification'}
              </h2>
              <p className="text-sm leading-relaxed text-ink-muted">
                {step === 'pw'
                  ? 'Enter your assigned municipal credentials to open the circulation console.'
                  : 'Confirm the time-based code from your authenticator app to continue.'}
              </p>
            </div>

            {err && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/[0.08] p-3 text-xs text-destructive-ink"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <div className="space-y-0.5">
                  <p className="font-semibold">Authentication notice</p>
                  <p>{err}</p>
                </div>
              </div>
            )}

            {step === 'pw' ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  go();
                }}
                className="space-y-4"
              >
                <Field label="Staff username" htmlFor="login-username" required>
                  <div className="relative">
                    <Input
                      id="login-username"
                      required
                      autoFocus
                      autoComplete="username"
                      placeholder="e.g. staff1"
                      value={f.username}
                      onChange={(e) => setF({ ...f, username: e.target.value })}
                      className="pl-9"
                    />
                    <User
                      className="pointer-events-none absolute left-3 top-3 size-4 text-ink-muted"
                      aria-hidden="true"
                    />
                  </div>
                </Field>

                <Field label="Password" htmlFor="login-password" required>
                  <div className="relative">
                    <Input
                      id="login-password"
                      required
                      autoComplete="current-password"
                      type={showPassword ? 'text' : 'password'}
                      placeholder="Enter account password"
                      value={f.password}
                      onChange={(e) => setF({ ...f, password: e.target.value })}
                      className="pl-9 pr-10"
                    />
                    <Lock
                      className="pointer-events-none absolute left-3 top-3 size-4 text-ink-muted"
                      aria-hidden="true"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-2.5 top-2.5 flex size-5 items-center justify-center rounded-sm text-ink-muted transition-colors hover:text-accent-ink focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25"
                      title={showPassword ? 'Hide password' : 'Show password'}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </Field>

                <Button type="submit" disabled={busy} className="w-full">
                  {busy ? 'Authenticating…' : 'Authenticate & enter terminal'}
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Button>

                <div className="space-y-2 rounded-lg border border-dashed border-line bg-surface-subtle/60 p-3">
                  <div className="flex items-center justify-between text-xs text-ink-muted">
                    <span>Development &amp; evaluation access</span>
                    <span className="font-mono text-[11px]">Test desk</span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => go({ username: 'staff1', password: 'staff123' })}
                    disabled={busy}
                    className="w-full"
                  >
                    <KeyRound className="size-3.5 text-accent-ink" aria-hidden="true" />
                    Fill &amp; sign in with test staff account
                  </Button>
                </div>
              </form>
            ) : (
              <div className="space-y-5">
                <div className="space-y-2 rounded-lg border border-line bg-accent-soft/50 p-4 text-center">
                  <div className="mx-auto flex size-11 items-center justify-center rounded-lg border border-accent/25 bg-surface text-accent-ink">
                    <ShieldCheck className="size-5 stroke-[1.75]" aria-hidden="true" />
                  </div>
                  <p className="text-sm font-semibold text-ink">Security protocol in effect</p>
                  <p className="text-xs text-ink-muted">
                    Code verification required for staff ID{' '}
                    <span className="font-mono font-semibold text-ink">{f.username}</span>
                  </p>
                </div>

                <Field
                  label="6-digit verification code"
                  htmlFor="login-totp"
                  hint="Enter the code from your configured authenticator app."
                >
                  <Input
                    id="login-totp"
                    autoFocus
                    inputMode="numeric"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="000000"
                    maxLength={6}
                    className="h-11 text-center font-mono text-xl tracking-[0.35em]"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') goTotp();
                    }}
                  />
                </Field>

                <div className="space-y-2">
                  <Button onClick={goTotp} disabled={busy || code.length < 6} className="w-full">
                    {busy ? 'Verifying code…' : 'Confirm & open circulation desk'}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setStep('pw');
                      setErr('');
                      setCode('');
                    }}
                    className="w-full text-ink-muted"
                  >
                    Back to credentials
                  </Button>
                </div>
              </div>
            )}
          </Panel>
        </div>

        <p className="text-center text-xs text-ink-muted">
          Sto. Tomas Municipal Library Management System · All rights reserved
        </p>
      </div>
    </div>
  );
}
