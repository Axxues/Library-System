import { useState } from 'react';
import { API_BASE } from '../api';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Eye,
  EyeOff,
  KeyRound,
  Library,
  Lock,
  Moon,
  ShieldCheck,
  Sun,
  User,
  Users,
} from 'lucide-react';
import { Button } from '../components/ui/button.jsx';
import { Input } from '../components/ui/input.jsx';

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
      localStorage.setItem('staff', JSON.stringify({ username: creds.username, role: r.role || 'staff' }));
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
        localStorage.setItem('staff', JSON.stringify({ username: f.username, role: r.role || 'staff' }));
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
    <div className="min-h-screen bg-canvas text-ink selection:bg-accent-soft lg:grid lg:grid-cols-[1.15fr_1fr]">
      {/* Civic hero — flat ember ground, copper rule, no gradients. */}
      <div className="relative hidden flex-col justify-between overflow-hidden border-r border-[#8A5A22] bg-[#15110C] px-10 py-12 text-[#F6F3EE] lg:flex lg:px-14 lg:py-14">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-[#C07A2C]/70" aria-hidden="true" />

        {/* Municipal masthead */}
        <div className="relative flex items-start gap-4">
          <div className="flex size-12 shrink-0 items-center justify-center rounded-md border border-[#C07A2C]/60 text-[#D99A4B]">
            <Library className="size-6 stroke-[1.7]" />
          </div>
          <div className="space-y-1">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#D99A4B]">
              Republic of the Philippines · Province of La Union
            </p>
            <p className="font-serif text-xl font-semibold leading-tight text-[#F6F3EE]">
              Municipality of Sto. Tomas
            </p>
            <p className="text-xs text-[#B7A894]">
              Public Library &amp; Archival Information Services
            </p>
          </div>
        </div>

        {/* Institutional narrative */}
        <div className="relative my-auto max-w-xl space-y-8 py-10">
          <div className="space-y-4">
            <span className="inline-flex items-center gap-2 rounded-sm border border-[#C07A2C]/40 px-2.5 py-1 text-[11px] font-medium tracking-wide text-[#D99A4B]">
              <span className="live-dot" aria-hidden="true" />
              Circulation Workstation · ILMS v2.4
            </span>

            <h1 className="font-serif text-4xl font-semibold leading-[1.15] tracking-tight text-[#F6F3EE]">
              The public record of every book, every borrower, every day.
            </h1>

            <p className="max-w-lg text-sm leading-relaxed text-[#C8BAA5]">
              Authorized municipal staff terminal for the custody and circulation of the
              Sto. Tomas Public Library collection — one quiet desk, connected to the whole
              community it serves.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-md border border-[#F6F3EE]/10 bg-[#F6F3EE]/[0.03] p-4">
              <BookOpen className="mb-3 size-5 stroke-[1.7] text-[#D99A4B]" />
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#F6F3EE]">
                Circulation
              </h2>
              <p className="mt-1.5 text-[11px] leading-relaxed text-[#B7A894]">
                Dual patron and accession codes for verified checkout.
              </p>
            </div>
            <div className="rounded-md border border-[#F6F3EE]/10 bg-[#F6F3EE]/[0.03] p-4">
              <Users className="mb-3 size-5 stroke-[1.7] text-[#D99A4B]" />
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#F6F3EE]">
                Patron Registry
              </h2>
              <p className="mt-1.5 text-[11px] leading-relaxed text-[#B7A894]">
                Resident cardholders, lending clearance, and loan history.
              </p>
            </div>
            <div className="rounded-md border border-[#F6F3EE]/10 bg-[#F6F3EE]/[0.03] p-4">
              <ShieldCheck className="mb-3 size-5 stroke-[1.7] text-[#D99A4B]" />
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#F6F3EE]">
                Audited Access
              </h2>
              <p className="mt-1.5 text-[11px] leading-relaxed text-[#B7A894]">
                Role-based credentials and a record of every transaction.
              </p>
            </div>
          </div>

          <div className="border-l-2 border-[#C07A2C] pl-4">
            <p className="font-serif text-sm italic text-[#D8CBB7]">
              &ldquo;Ang karunungan ay sandigan ng maunlad at mayabong na pamayanan.&rdquo;
            </p>
            <p className="mt-1.5 text-[10px] font-semibold uppercase tracking-widest text-[#9B8B76]">
              Sto. Tomas Municipal Library Charter
            </p>
          </div>
        </div>

        <div className="relative border-t border-[#F6F3EE]/10 pt-4 text-[11px] leading-relaxed text-[#9B8B76]">
          <p className="font-semibold uppercase tracking-wider text-[#B7A894]">
            Notice of system use &amp; data privacy compliance
          </p>
          <p className="mt-1 max-w-2xl">
            This system processes official public library records under Republic Act No. 10173
            (Data Privacy Act of 2012). Access is restricted to authorized library staff and
            municipal personnel. All transactions are recorded.
          </p>
        </div>
      </div>

      {/* Authentication panel — one elevated paper card on the canvas. */}
      <div className="relative flex min-h-screen flex-col bg-canvas px-5 py-6 sm:px-10 lg:min-h-0 lg:px-14 lg:py-10">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 lg:invisible">
            <div className="flex size-9 items-center justify-center rounded-md border border-line bg-accent-soft text-accent">
              <Library className="size-5" />
            </div>
            <div>
              <p className="font-serif text-sm font-semibold leading-tight text-ink">
                Sto. Tomas Public Library
              </p>
              <p className="text-[10px] text-muted-foreground">Circulation Desk Terminal</p>
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
            title={theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
            aria-label="Toggle theme"
          >
            {theme === 'light' ? <Moon className="size-4" /> : <Sun className="size-4 text-accent" />}
          </Button>
        </div>

        <div className="mx-auto flex w-full max-w-md flex-1 items-center py-8">
          <div className="w-full space-y-6 rounded-md border border-line bg-surface p-6 shadow-elevated sm:p-8">
            <div className="space-y-2">
              <p className="inline-flex items-center gap-1.5 rounded-sm border border-line bg-accent-soft px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-accent">
                <ShieldCheck className="size-3" />
                Staff Authentication
              </p>
              <h2 className="font-serif text-3xl font-semibold tracking-tight text-ink">
                {step === 'pw' ? 'Sign in to the desk' : 'Two-factor verification'}
              </h2>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {step === 'pw'
                  ? 'Enter your assigned municipal credentials to open the circulation console.'
                  : 'Confirm the time-based code from your authenticator app to continue.'}
              </p>
            </div>

            {err && (
              <div role="alert" className="flex items-start gap-2.5 rounded-sm border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <div className="space-y-0.5">
                  <p className="font-semibold">Authentication notice</p>
                  <p className="text-destructive/90">{err}</p>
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
                <div className="space-y-1.5">
                  <label htmlFor="login-username" className="text-xs font-semibold text-ink">
                    Staff username
                  </label>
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
                    <User className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="login-password" className="text-xs font-semibold text-ink">
                    Password
                  </label>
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
                    <Lock className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-2 top-2 flex size-5 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:text-accent focus-visible:ring-[3px] focus-visible:ring-accent/30"
                      title={showPassword ? 'Hide password' : 'Show password'}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </div>

                <Button type="submit" disabled={busy} className="w-full">
                  {busy ? 'Authenticating…' : 'Authenticate & enter terminal'}
                  <ArrowRight className="size-4" />
                </Button>

                <div className="mt-6 space-y-2 rounded-sm border border-dashed border-line bg-canvas/60 p-3">
                  <div className="flex items-center justify-between text-[11px] font-medium text-muted-foreground">
                    <span>Development &amp; evaluation access</span>
                    <span className="font-mono text-[10px]">TEST DESK</span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => go({ username: 'staff1', password: 'staff123' })}
                    disabled={busy}
                    className="w-full"
                  >
                    <KeyRound className="size-3.5 text-accent" />
                    Fill &amp; sign in with test staff account
                  </Button>
                </div>
              </form>
            ) : (
              <div className="space-y-5">
                <div className="space-y-2 rounded-sm border border-line bg-accent-soft/40 p-4 text-center">
                  <div className="mx-auto flex size-11 items-center justify-center rounded-md border border-accent/25 bg-surface text-accent">
                    <ShieldCheck className="size-5 stroke-[1.7]" />
                  </div>
                  <p className="text-sm font-semibold text-ink">Security protocol in effect</p>
                  <p className="text-xs text-muted-foreground">
                    Code verification required for staff ID{' '}
                    <span className="font-mono font-semibold text-ink">{f.username}</span>
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="login-totp" className="block text-center text-xs font-semibold text-ink">
                    6-digit verification code
                  </label>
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
                  <p className="text-center text-[11px] text-muted-foreground">
                    Enter the code from your configured authenticator app
                  </p>
                </div>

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
                    className="w-full text-muted-foreground"
                  >
                    Back to credentials
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>

        <p className="text-center text-[11px] text-muted-foreground">
          Sto. Tomas Municipal Library Management System · All rights reserved
        </p>
      </div>
    </div>
  );
}
