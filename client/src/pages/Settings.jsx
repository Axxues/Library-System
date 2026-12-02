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
} from 'lucide-react';
import { api } from '../api.js';
import { cn } from '../lib/cn.js';
import { Badge } from '../components/ui/badge.jsx';
import { Button } from '../components/ui/button.jsx';
import { Dialog } from '../components/ui/dialog.jsx';
import { Field } from '../components/ui/field.jsx';
import { Input } from '../components/ui/input.jsx';
import { PageHeader } from '../components/ui/page-header.jsx';
import { Panel, PanelHeader } from '../components/ui/panel.jsx';
import { useToast } from '../components/ui/toast.jsx';

export default function Settings() {
  const toast = useToast();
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

  // Successes pop up as a toast; problems stay inline next to the form.
  const notice = (text, success = false) => {
    if (success) {
      setMsg('');
      toast.success(text);
      return;
    }
    setMsg(text);
    setIsSuccess(false);
  };

  useEffect(() => {
    let live = true;
    api('/api/profile')
      .then((p) => {
        if (live) setTotp((t) => ({ ...t, enabled: !!p.totpEnabled }));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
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
      const result = await api('/api/settings/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ current: pw.current, next: pw.next }),
      });
      setPw({ current: '', next: '', confirm: '' });
      if (result.token) localStorage.setItem('token', result.token);
      notice('Password updated successfully.', true);
    } catch (err) {
      notice(
        err.message === 'unreachable'
          ? 'Cannot reach the server.'
          : err.message === 'unauthorized'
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
    } catch (err) {
      notice(err.message === 'unreachable' ? 'Cannot reach the server.' : err.message);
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
    <div className="mx-auto max-w-5xl space-y-6 text-ink">
      <PageHeader
        context="Security & preferences"
        title="System settings"
        description="Manage your login password and two-factor authenticator app."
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

      <div className="grid items-start gap-6 md:grid-cols-2">
        {/* Left column: Change Password form */}
        <Panel className="space-y-5">
          <PanelHeader
            icon={Lock}
            title="Change password"
            subtitle="Minimum of 6 characters required."
            className="border-b border-line pb-3.5"
          />

          <form onSubmit={savePw} className="space-y-4">
            <Field label="Current password" htmlFor="pw-current" required>
              <Input
                id="pw-current"
                required
                type={showPw ? 'text' : 'password'}
                value={pw.current}
                onChange={(e) => setPw({ ...pw, current: e.target.value })}
                placeholder="Enter current password"
              />
            </Field>

            <Field label="New password" htmlFor="pw-next" required>
              <Input
                id="pw-next"
                required
                type={showPw ? 'text' : 'password'}
                value={pw.next}
                onChange={(e) => setPw({ ...pw, next: e.target.value })}
                placeholder="At least 6 characters"
              />
            </Field>

            <Field label="Confirm new password" htmlFor="pw-confirm" required>
              <Input
                id="pw-confirm"
                required
                type={showPw ? 'text' : 'password'}
                value={pw.confirm}
                onChange={(e) => setPw({ ...pw, confirm: e.target.value })}
                placeholder="Repeat new password"
              />
            </Field>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setShowPw((v) => !v)}
                aria-label={showPw ? 'Hide passwords' : 'Show passwords'}
              >
                {showPw ? (
                  <EyeOff className="size-4" aria-hidden="true" />
                ) : (
                  <Eye className="size-4" aria-hidden="true" />
                )}
                <span>{showPw ? 'Hide' : 'Show'}</span>
              </Button>
              <Button type="submit" disabled={busy}>
                <KeyRound className="size-4" aria-hidden="true" />
                {busy ? 'Updating…' : 'Update password'}
              </Button>
            </div>
          </form>
        </Panel>

        {/* Right column: Two-Factor Authentication status, QR enrollment & Disable 2FA */}
        <Panel className="space-y-5">
          <PanelHeader
            icon={ShieldCheck}
            title="Two-factor authentication"
            subtitle="Authenticator app verification"
            action={
              <Badge variant={totp.enabled ? 'success' : 'neutral'} statusDot>
                {totp.enabled ? 'Active' : 'Disabled'}
              </Badge>
            }
            className="border-b border-line pb-3.5"
          />

          {!totp.enabled && !totp.qr && (
            <div className="space-y-4">
              <p className="text-sm leading-relaxed text-ink-muted">
                Add a second layer of security to your library account with Google Authenticator,
                Microsoft Authenticator, or any TOTP-compatible app.
              </p>
              <Button onClick={setupTotp} variant="outline" className="w-full">
                <ShieldCheck className="size-4 text-accent-ink" aria-hidden="true" />
                Configure two-factor auth
              </Button>
            </div>
          )}

          {!totp.enabled && totp.qr && (
            <div className="space-y-4">
              <p className="text-xs leading-relaxed text-ink-muted">
                Scan this code with your authenticator app, then enter the 6-digit code below to
                finish setup.
              </p>
              <div className="flex justify-center rounded-xl border border-line bg-white p-4">
                <img
                  src={totp.qr}
                  alt="Two-factor authentication QR code"
                  className="size-40 object-contain"
                />
              </div>
              {totp.secret && (
                <p className="break-all rounded-lg border border-dashed border-line bg-surface-subtle px-3 py-2 text-center font-sans text-xs text-ink-muted">
                  Manual key: {totp.secret}
                </p>
              )}
              <Field label="Six-digit authentication code" htmlFor="totp-code">
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input
                    id="totp-code"
                    value={totp.code}
                    onChange={(e) => setTotp({ ...totp, code: e.target.value })}
                    placeholder="123456"
                    inputMode="numeric"
                    maxLength={6}
                    className="text-center font-sans tracking-widest tabular-nums"
                  />
                  <Button onClick={verifyTotp} disabled={!totp.code.trim()}>
                    Verify &amp; enable
                  </Button>
                </div>
              </Field>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setTotp({ enabled: false, qr: '', secret: '', code: '' })}
              >
                Cancel setup
              </Button>
            </div>
          )}

          {totp.enabled && (
            <div className="space-y-4">
              <div className="flex items-start gap-3 rounded-xl border border-success/30 bg-success/[0.12] p-4">
                <ShieldCheck
                  className="mt-0.5 size-5 shrink-0 text-success-ink"
                  aria-hidden="true"
                />
                <div className="text-xs">
                  <p className="font-semibold text-ink">Two-factor protection is on</p>
                  <p className="mt-0.5 leading-relaxed text-ink-muted">
                    Your staff login now requires a time-based verification code.
                  </p>
                </div>
              </div>
              <Button
                variant="outline"
                onClick={() => setDisableOpen(true)}
                className="w-full border-destructive/30 text-destructive-ink hover:bg-destructive/[0.12]"
              >
                <ShieldOff className="size-4" aria-hidden="true" />
                Disable two-factor auth
              </Button>
            </div>
          )}
        </Panel>
      </div>

      {/* Inline confirmation dialog — closes on Escape and backdrop via the shared Dialog. */}
      <Dialog open={disableOpen} onClose={closeDisable} className="max-w-md">
        <form onSubmit={confirmDisable} className="space-y-4">
          <div className="border-b border-line pb-3">
            <h2 className="font-display text-lg font-semibold text-ink">
              Disable two-factor auth?
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-ink-muted">
              Confirm with your account password. This removes the verification step from future
              sign-ins.
            </p>
          </div>
          <Field label="Account password" htmlFor="disable-pw" required>
            <Input
              id="disable-pw"
              autoFocus
              required
              type="password"
              value={disablePw}
              onChange={(e) => setDisablePw(e.target.value)}
              placeholder="Enter your password to confirm"
            />
          </Field>
          <div className="flex justify-end gap-2 border-t border-line pt-3">
            <Button type="button" variant="outline" onClick={closeDisable}>
              Cancel
            </Button>
            <Button type="submit" variant="destructive" disabled={disableBusy || !disablePw.trim()}>
              {disableBusy ? 'Disabling…' : 'Disable 2FA'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
