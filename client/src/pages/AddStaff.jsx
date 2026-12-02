import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, UserPlus } from 'lucide-react';
import { api } from '../api.js';
import { Button } from '../components/ui/button.jsx';
import { ConfirmDialog } from '../components/ui/confirm-dialog.jsx';
import { Field } from '../components/ui/field.jsx';
import { Input } from '../components/ui/input.jsx';
import { PageHeader } from '../components/ui/page-header.jsx';
import { Panel, PanelHeader } from '../components/ui/panel.jsx';

const EMPTY = { username: '', password: '', confirm: '' };

export default function AddStaff() {
  const navigate = useNavigate();
  const [f, setF] = useState(EMPTY);
  const [error, setError] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const set = (k) => (e) => setF((prev) => ({ ...prev, [k]: e.target.value }));

  // Submitting only validates; the account is created once the confirmation modal is accepted.
  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');
    if (!/^[A-Za-z0-9._-]{3,50}$/.test(f.username.trim())) {
      setError('Username must be 3-50 characters: letters, numbers, dots, dashes or underscores.');
      return;
    }
    if (f.password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (f.password !== f.confirm) {
      setError('The two passwords do not match.');
      return;
    }
    setConfirmOpen(true);
  };

  const createAccount = async () => {
    setSubmitting(true);
    try {
      const made = await api('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: f.username.trim(), password: f.password }),
      });
      navigate('/admin', { state: { created: made.username } });
    } catch (err) {
      setError(
        err.message === 'unreachable'
          ? 'Cannot reach the API server at localhost:4000. Please ensure the backend is running.'
          : err.message || 'Could not create the account.'
      );
      setSubmitting(false);
      setConfirmOpen(false);
    }
  };

  return (
    <div className="space-y-6 text-ink">
      <PageHeader backTo="/admin" backLabel="Back to staff accounts" title="Create staff account" />

      <form onSubmit={handleSubmit}>
        <Panel className="space-y-5">
          <PanelHeader
            icon={UserPlus}
            title="Account details"
            subtitle="Staff can run circulation. Only admins can create accounts."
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

          <fieldset disabled={submitting} className="min-w-0 space-y-4 border-0 p-0">
            <Field label="Username" htmlFor="staff-username" required hint="3-50 letters, numbers, dots, dashes or underscores.">
              <Input id="staff-username" autoComplete="off" value={f.username} onChange={set('username')} />
            </Field>
            <Field label="Password" htmlFor="staff-password" required hint="At least 6 characters.">
              <Input
                id="staff-password"
                type="password"
                autoComplete="new-password"
                value={f.password}
                onChange={set('password')}
              />
            </Field>
            <Field label="Confirm password" htmlFor="staff-confirm" required>
              <Input
                id="staff-confirm"
                type="password"
                autoComplete="new-password"
                value={f.confirm}
                onChange={set('confirm')}
              />
            </Field>
          </fieldset>

          <div className="flex items-center justify-end gap-2.5 border-t border-line pt-4">
            <Button type="button" variant="outline" onClick={() => navigate('/admin')} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              <UserPlus className="size-4" aria-hidden="true" />
              Create staff account
            </Button>
          </div>
        </Panel>
      </form>

      <ConfirmDialog
        open={confirmOpen}
        title="Create this staff account?"
        description={
          <>
            <span className="font-semibold text-ink">{f.username.trim()}</span> will be able to sign in with the Staff
            role. They cannot create other accounts.
          </>
        }
        confirmLabel="Create account"
        busy={submitting}
        onConfirm={createAccount}
        onClose={() => setConfirmOpen(false)}
      />
    </div>
  );
}
