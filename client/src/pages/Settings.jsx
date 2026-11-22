import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
  ShieldOff,
  Sliders,
} from 'lucide-react';
import { api } from '../api.js';
import { cn } from '../lib/cn.js';
import { Badge } from '../components/ui/badge.jsx';
import { Button } from '../components/ui/button.jsx';
import { Dialog } from '../components/ui/dialog.jsx';
import { Input } from '../components/ui/input.jsx';

function Panel({ className, children }) {
  return (
    <section className={cn('min-w-0 rounded-md border border-line bg-surface p-5 shadow-card sm:p-6', className)}>
      {children}
    </section>
  );
}

export default function Settings() {
  const [msg, setMsg] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [showPw, setShowPw] = useState(false);
  const [totp, setTotp] = useState({ enabled: false, qr: '', secret: '', code: '' });
  const [busy, setBusy] = useState(false);

  // Inline confirmation dialog replaces the native browser prompt for disabling 2FA.
  const [disableOpen, setDisableOpen] = useState(false);
  const [disablePw, setDisablePw] = useState('');
  const [disableBusy, setDisableBusy] = useState(false);

  const notice = (text, success = false) => {
    setMsg(text);
    setIsSuccess(success);
  };

  useEffect(() => {
    api('/api/profile')
      .then((p) => setTotp((t) => ({ ...t, enabled: !!p.totpEnabled })))
      .catch(() => {});
  }, []);

  const savePw = async (e) => {
    e.preventDefault();
    if (pw.next !== pw.confirm) {
      notice('New passwords do not match.');
      return;
    }
    if (pw.next.length < 6) {
      notice('New password must be at least 6 characters.');
      return;
    }
    setBusy(true);
    setMsg('');
    try {
      await api('/api/settings/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ current: pw.current, next: pw.next }),
      });
      setPw({ current: '', next: '', confirm: '' });
      notice('Password updated successfully.', true);
    } catch (e) {
      notice(
        e.message === 'unreachable'
          ? 'Cannot reach the server.'
          : e.message === 'unauthorized'
          ? 'Session expired.'
          : 'Current password incorrect.'
      );
    } finally {
      setBusy(false);
    }
  };

  const setupTotp = async () => {
    setMsg('');
    try {
      const s = await api('/api/settings/totp/setup', { method: 'POST' });
      setTotp((t) => ({ ...t, qr: s.qr, secret: s.secret || '', code: '' }));
    } catch (e) {
      notice(e.message === 'unreachable' ? 'Cannot reach the server.' : e.message);
    }
  };

  const verifyTotp = async () => {
    setMsg('');
    try {
      await api('/api/settings/totp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: totp.code }),
      });
      setTotp({ enabled: true, qr: '', secret: '', code: '' });
      notice('Two-factor authentication enabled successfully.', true);
    } catch {
      notice('Invalid authentication code. Please check your app.');
    }
  };

  const confirmDisable = async (e) => {
    e.preventDefault();
    if (!disablePw) return;
    setDisableBusy(true);
    setMsg('');
    try {
      await api('/api/settings/totp/disable', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: disablePw }),
      });
      setTotp({ enabled: false, qr: '', secret: '', code: '' });
      setDisableOpen(false);
      setDisablePw('');
      notice('Two-factor authentication has been disabled.', true);
    } catch {
      notice('Password incorrect. Could not disable 2FA.');
      setDisableOpen(false);
      setDisablePw('');
    } finally {
      setDisableBusy(false);
    }
  };

  const closeDisable = () => {
    setDisableOpen(false);
    setDisablePw('');
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5 animate-fade-in">
      {/* Civic page header */}
      <header className="relative overflow-hidden rounded-md border border-line bg-surface px-6 py-6 shadow-card">
        <div className="absolute inset-x-0 top-0 h-0.5 bg-accent" aria-hidden="true" />
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-sm border border-line bg-accent-soft text-accent">
            <Sliders className="size-5 stroke-[1.7]" />
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-accent">Security &amp; preferences</p>
            <h1 className="mt-0.5 font-serif text-3xl font-semibold tracking-tight text-ink">System settings</h1>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Manage your login password and two-factor authenticator app.
            </p>
          </div>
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

      <div className="grid gap-5 md:grid-cols-2">
        {/* Password card */}
        <Panel className="space-y-4">
          <div className="flex items-center gap-3 border-b border-line pb-3">
            <div className="flex size-8 items-center justify-center rounded-sm bg-accent-soft text-accent">
              <Lock className="size-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-ink">Change password</h2>
              <p className="text-xs text-muted-foreground">Minimum of 6 characters required.</p>
            </div>
          </div>

          <form onSubmit={savePw} className="space-y-3.5">
            <div className="space-y-1.5">
              <label htmlFor="pw-current" className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">Current password</label>
              <div className="relative">
                <Input
                  id="pw-current"
                  required
                  type={showPw ? 'text' : 'password'}
                  value={pw.current}
                  onChange={(e) => setPw({ ...pw, current: e.target.value })}
                  placeholder="Enter current password"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="pw-next" className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">New password</label>
              <Input
                id="pw-next"
                required
                type={showPw ? 'text' : 'password'}
                value={pw.next}
                onChange={(e) => setPw({ ...pw, next: e.target.value })}
                placeholder="At least 6 characters"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="pw-confirm" className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">Confirm new password</label>
              <Input
                id="pw-confirm"
                required
                type={showPw ? 'text' : 'password'}
                value={pw.confirm}
                onChange={(e) => setPw({ ...pw, confirm: e.target.value })}
                placeholder="Repeat new password"
              />
            </div>

            <div className="flex items-center justify-between gap-2 pt-2">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setShowPw((v) => !v)}
                aria-label={showPw ? 'Hide passwords' : 'Show passwords'}
              >
                {showPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                {showPw ? 'Hide' : 'Show'}
              </Button>
              <Button type="submit" disabled={busy}>
                <KeyRound className="size-4" />
                {busy ? 'Updating…' : 'Update password'}
              </Button>
            </div>
          </form>
        </Panel>

        {/* Two-factor card */}
        <Panel className="space-y-4">
          <div className="flex items-center justify-between gap-3 border-b border-line pb-3">
            <div className="flex items-center gap-3">
              <div className="flex size-8 items-center justify-center rounded-sm bg-accent-soft text-accent">
                <ShieldCheck className="size-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-ink">Two-factor authentication</h2>
                <p className="text-xs text-muted-foreground">Authenticator app verification</p>
              </div>
            </div>
            <Badge variant={totp.enabled ? 'success' : 'neutral'} statusDot>
              {totp.enabled ? 'Active' : 'Disabled'}
            </Badge>
          </div>

          {!totp.enabled && !totp.qr && (
            <div className="space-y-4 py-1">
              <p className="text-xs leading-relaxed text-muted-foreground">
                Add a second layer of security to your library account with Google Authenticator,
                Microsoft Authenticator, or any TOTP-compatible app.
              </p>
              <Button onClick={setupTotp} variant="outline" className="w-full">
                <ShieldCheck className="size-4 text-accent" />
                Configure two-factor auth
              </Button>
            </div>
          )}

          {!totp.enabled && totp.qr && (
            <div className="space-y-4">
              <p className="text-xs leading-relaxed text-muted-foreground">
                Scan this code with your authenticator app, then enter the 6-digit code below to
                finish setup.
              </p>
              <div className="flex justify-center rounded-sm border border-line bg-canvas p-3">
                <img src={totp.qr} alt="Two-factor authentication QR code" className="size-40 object-contain" />
              </div>
              {totp.secret && (
                <p className="break-all rounded-sm border border-dashed border-line bg-canvas px-3 py-2 text-center font-mono text-[11px] text-muted-foreground">
                  Manual key: {totp.secret}
                </p>
              )}
              <div className="flex gap-2">
                <Input
                  aria-label="Six-digit authentication code"
                  value={totp.code}
                  onChange={(e) => setTotp({ ...totp, code: e.target.value })}
                  placeholder="123456"
                  inputMode="numeric"
                  maxLength={6}
                  className="text-center font-mono"
                />
                <Button onClick={verifyTotp} disabled={!totp.code.trim()}>
                  Verify &amp; enable
                </Button>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setTotp({ enabled: false, qr: '', secret: '', code: '' })}>
                Cancel setup
              </Button>
            </div>
          )}

          {totp.enabled && (
            <div className="space-y-4 py-1">
              <div className="flex items-start gap-3 rounded-sm border border-success/30 bg-success/10 p-4">
                <ShieldCheck className="mt-0.5 size-5 shrink-0 text-success" />
                <div className="text-xs">
                  <p className="font-semibold text-ink">Two-factor protection is on</p>
                  <p className="mt-0.5 text-muted-foreground">
                    Your staff login now requires a time-based verification code.
                  </p>
                </div>
              </div>
              <Button
                variant="outline"
                onClick={() => setDisableOpen(true)}
                className="w-full border-destructive/30 text-destructive hover:bg-destructive/10"
              >
                <ShieldOff className="size-4" />
                Disable two-factor auth
              </Button>
            </div>
          )}
        </Panel>
      </div>

      {/* Inline confirmation dialog — closes on Escape and backdrop via the shared Dialog. */}
      <Dialog open={disableOpen} onClose={closeDisable}>
        <form onSubmit={confirmDisable} className="space-y-4">
          <div className="border-b border-line pb-3">
            <h2 className="font-serif text-xl font-semibold text-ink">Disable two-factor auth?</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Confirm with your account password. This removes the verification step from future sign-ins.
            </p>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="disable-pw" className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Account password
            </label>
            <Input
              id="disable-pw"
              autoFocus
              type="password"
              value={disablePw}
              onChange={(e) => setDisablePw(e.target.value)}
              placeholder="Enter your password to confirm"
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-line pt-3">
            <Button type="button" variant="outline" onClick={closeDisable}>Cancel</Button>
            <Button type="submit" variant="destructive" disabled={disableBusy || !disablePw.trim()}>
              {disableBusy ? 'Disabling…' : 'Disable 2FA'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
