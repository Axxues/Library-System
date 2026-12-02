import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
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
} from 'lucide-react';
import { BrandLogo } from '../components/brand-logo.jsx';
import { Button } from '../components/ui/button.jsx';
import { Field } from '../components/ui/field.jsx';
import { Input } from '../components/ui/input.jsx';

export default function Login({ theme, setTheme }) {
  const [f, setF] = useState({ username: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [err, setErr] = useState('');
  const [step, setStep] = useState('pw');
  const [userId, setUserId] = useState(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const usernameInputRef = useRef(null);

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
    <div className="flex min-h-screen flex-col bg-surface text-ink selection:bg-accent-soft">
      {/* Slim institutional header */}
      <header className="sticky top-0 z-20 border-b border-line bg-surface/95 backdrop-blur-md">
        <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <BrandLogo className="size-9 shrink-0" />
            <div className="min-w-0 leading-tight">
              <p className="truncate font-display text-sm font-bold tracking-tight text-ink">
                Sto. Tomas Library
              </p>
              <p className="truncate text-[11px] text-ink-muted">
                Municipality of Sto. Tomas · Dual-QR Circulation
              </p>
            </div>
          </div>

          <nav className="hidden items-center gap-6 text-sm font-medium text-ink-muted md:flex">
            <Link
              to="/public-books"
              className="transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25 rounded-sm"
            >
              Public Books
            </Link>
            <Link
              to="/lookup"
              className="transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25 rounded-sm"
            >
              Borrower Pass
            </Link>
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <Link
              to="/public-books"
              className="hidden h-9 items-center gap-2 rounded-lg border border-line bg-surface px-3.5 text-xs font-semibold text-ink transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25 sm:inline-flex"
            >
              <BookOpen className="size-3.5 text-ink-muted" aria-hidden="true" />
              Browse Public Books
            </Link>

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

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => usernameInputRef.current?.focus()}
              className="border-accent/40 bg-accent-soft/60 text-accent-ink hover:bg-accent-soft"
            >
              Staff sign in
            </Button>
          </div>
        </div>
      </header>

      {/* Full-bleed asymmetric split */}
      <main className="grid flex-1 lg:grid-cols-[1.25fr_1fr]">
        {/* Left column — Institutional watermark hero (desktop only) */}
        <section
          aria-label="Institutional identification"
          className="relative hidden flex-col justify-between overflow-hidden border-r border-line bg-canvas px-14 py-10 lg:flex"
        >
          <p className="relative z-10 text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-muted">
            Republic of the Philippines
          </p>

          <div className="relative my-auto flex flex-col items-center justify-center py-10 sm:py-16 lg:py-12">
            <BrandLogo
              className="pointer-events-none size-[260px] select-none opacity-[0.14] dark:opacity-[0.20] sm:size-[340px] lg:size-[400px]"
            />

            <div className="absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
              <p className="text-[11px] font-bold uppercase tracking-[0.24em] text-accent-ink sm:text-xs">
                Municipality of Sto. Tomas, La Union
              </p>
              <h2 className="mt-2.5 font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl lg:text-[2.5rem]">
                Library Circulation System
              </h2>
            </div>
          </div>

          <div className="relative z-10 border-t border-line pt-4 text-right">
            <p className="text-xs font-medium text-ink-muted">Authorized Personnel Only</p>
          </div>
        </section>

        {/* Right column — Clean borderless authentication form */}
        <section className="flex flex-col justify-between bg-surface px-6 py-10 sm:px-12 lg:px-16">
          <div className="hidden lg:block" aria-hidden="true" />

          <div className="mx-auto w-full max-w-[380px] space-y-6">
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-[1.75rem]">
                {step === 'pw' ? 'Sign in' : 'Two-factor verification'}
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
                {step === 'pw'
                  ? 'Use a staff account to access the Sto. Tomas Library circulation system.'
                  : 'Confirm the 6-digit code from your authenticator app to continue.'}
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
                <Field label="Username" htmlFor="login-username" required>
                  <div className="relative">
                    <Input
                      ref={usernameInputRef}
                      id="login-username"
                      required
                      autoFocus
                      autoComplete="username"
                      placeholder="Enter your username"
                      value={f.username}
                      onChange={(e) => setF({ ...f, username: e.target.value })}
                      className="h-11 bg-surface-subtle/60 pl-10"
                    />
                    <User
                      className="pointer-events-none absolute left-3.5 top-3.5 size-4 text-ink-muted"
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
                      placeholder="Enter your password"
                      value={f.password}
                      onChange={(e) => setF({ ...f, password: e.target.value })}
                      className="h-11 bg-surface-subtle/60 pl-10 pr-10"
                    />
                    <Lock
                      className="pointer-events-none absolute left-3.5 top-3.5 size-4 text-ink-muted"
                      aria-hidden="true"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-3 flex size-5 items-center justify-center rounded-sm text-ink-muted transition-colors hover:text-accent-ink focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25"
                      title={showPassword ? 'Hide password' : 'Show password'}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </Field>

                <Button type="submit" disabled={busy} className="mt-1 h-11 w-full text-sm font-semibold">
                  <KeyRound className="size-4" aria-hidden="true" />
                  {busy ? 'Signing in…' : 'Sign in'}
                </Button>

                <div className="border-t border-line pt-4">
                  <div className="flex items-center justify-between gap-2 text-xs text-ink-muted mb-2">
                    <span>Demo desk access</span>
                    <span className="font-mono text-[11px]">staff1</span>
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
              <div className="space-y-4">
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
                    className="h-11 bg-surface-subtle/60 text-center font-mono text-xl tracking-[0.35em]"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && code.length === 6 && !busy) goTotp();
                    }}
                  />
                </Field>

                <Button
                  onClick={goTotp}
                  disabled={busy || code.length < 6}
                  className="h-11 w-full"
                >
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
            )}
          </div>

          <div className="mt-6 w-full border-t border-line pt-5 text-center">
            <p className="text-xs text-ink-muted mb-2.5">Not a staff member?</p>
            <Link
              to="/public-books"
              className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface-subtle px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-surface-subtle/80 hover:text-accent-ink focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25"
            >
              <span>Browse public books</span>
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>

          <footer className="pt-8 text-center text-[11px] leading-relaxed text-ink-muted">
            <p className="font-medium">Sto. Tomas Municipal Library · Province of La Union</p>
            <p className="mt-0.5">Authorized access only. Unauthorized access is prohibited.</p>
          </footer>
        </section>
      </main>
    </div>
  );
}
