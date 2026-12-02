import { useCallback, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { AlertCircle, Plus, Tags, Trash2 } from 'lucide-react';
import { api } from '../api.js';
import { isAdmin } from '../lib/session.js';
import { Badge } from '../components/ui/badge.jsx';
import { Button } from '../components/ui/button.jsx';
import { Dialog } from '../components/ui/dialog.jsx';
import { EmptyState } from '../components/ui/empty-state.jsx';
import { Field } from '../components/ui/field.jsx';
import { Input } from '../components/ui/input.jsx';
import { PageHeader } from '../components/ui/page-header.jsx';
import { Panel, PanelHeader } from '../components/ui/panel.jsx';
import { useToast } from '../components/ui/toast.jsx';
import { Skeleton } from '../components/ui/skeleton.jsx';

export default function AddGenre() {
  const admin = isAdmin();
  const toast = useToast();
  const location = useLocation();
  const fromAddBook = location.state?.from === '/catalog/new';
  const [genres, setGenres] = useState([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [removeTarget, setRemoveTarget] = useState(null);
  const [removeError, setRemoveError] = useState('');

  const load = useCallback(() => {
    return api('/api/genres')
      .then((d) => setGenres(Array.isArray(d) ? d : []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const submit = async (e) => {
    e.preventDefault();
    const value = name.trim();
    setError('');
    if (!value) {
      setError('Enter a genre name.');
      return;
    }
    setBusy(true);
    try {
      const g = await api('/api/genres', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: value }),
      });
      toast.success(`“${g.name}” added successfully.`);
      setName('');
      await load();
    } catch (err) {
      setError(
        err.message === 'unreachable' ? 'Cannot reach the API server. Please ensure the backend is running.' : err.message
      );
    } finally {
      setBusy(false);
    }
  };

  const confirmRemove = async () => {
    const target = removeTarget;
    setRemoveError('');
    try {
      await api(`/api/genres/${target.id}`, { method: 'DELETE' });
      toast.success(`“${target.name}” removed successfully.`);
      setRemoveTarget(null);
      await load();
    } catch (err) {
      setRemoveError(err.message);
    }
  };

  return (
    <div className="space-y-6 text-ink">
      <PageHeader
        backTo={fromAddBook ? '/catalog/new' : '/catalog'}
        backState={fromAddBook ? { restoreDraft: true } : undefined}
        backLabel={fromAddBook ? 'Back to add new book' : 'Back to library catalog'}
        context="Catalog taxonomy"
        title="Add genre"
        description="Create the genres staff can pick when registering a book. A book can carry more than one genre."
        badge={
          <Badge variant="neutral">
            <span className="tabular-nums">{genres.length}</span> {genres.length === 1 ? 'genre' : 'genres'}
          </Badge>
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_1.2fr]">
        <Panel className="space-y-5">
          <PanelHeader icon={Plus} title="New genre" subtitle="Names are unique and not case-sensitive." />

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/[0.12] p-3 text-xs text-destructive-ink"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={submit} className="space-y-4 border-t border-line pt-4">
            <Field label="Genre name" htmlFor="genre-name" required hint="Up to 40 characters, no commas.">
              <Input
                id="genre-name"
                required
                maxLength={40}
                autoComplete="off"
                placeholder="e.g. Mystery"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setError('');
                }}
              />
            </Field>
            <Button type="submit" disabled={busy} className="w-full">
              <Plus className="size-4" aria-hidden="true" />
              {busy ? 'Adding…' : 'Add genre'}
            </Button>
          </form>
        </Panel>

        <Panel className="space-y-4">
          <PanelHeader icon={Tags} title="All genres" subtitle="Used by books across the catalog." />
          <div className="border-t border-line pt-4">
            {loading ? (
              <div className="space-y-2" aria-busy="true">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-10 w-full rounded-lg" />
                ))}
              </div>
            ) : genres.length === 0 ? (
              <EmptyState icon={Tags} title="No genres yet" description="Add the first genre using the form." />
            ) : (
              <ul className="divide-y divide-line rounded-lg border border-line bg-surface-subtle/40">
                {genres.map((g) => (
                  <li key={g.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                    <span className="min-w-0 truncate text-sm font-medium text-ink">{g.name}</span>
                    <div className="flex shrink-0 items-center gap-3">
                      <span className="text-xs tabular-nums text-ink-muted">
                        {g.books} {g.books === 1 ? 'book' : 'books'}
                      </span>
                      {admin && (
                        <button
                          type="button"
                          disabled={g.books > 0}
                          onClick={() => {
                            setRemoveError('');
                            setRemoveTarget(g);
                          }}
                          title={g.books > 0 ? 'In use by books — cannot remove' : 'Remove genre'}
                          aria-label={`Remove genre ${g.name}`}
                          className="flex size-8 shrink-0 items-center justify-center rounded-md border border-destructive/30 bg-destructive/10 text-destructive-ink transition-colors hover:bg-destructive hover:text-destructive-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-destructive/30 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-destructive/10 disabled:hover:text-destructive-ink"
                        >
                          <Trash2 className="size-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Panel>
      </div>

      <Dialog open={Boolean(removeTarget)} onClose={() => setRemoveTarget(null)} className="max-w-md">
        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-destructive/30 bg-destructive/10 text-destructive-ink">
              <Trash2 className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-lg font-semibold text-ink">Remove genre?</h2>
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                <span className="font-semibold text-ink">{removeTarget?.name}</span> will no longer be offered when
                adding books.
              </p>
              {removeError && <p className="mt-2 text-xs font-medium text-destructive-ink">{removeError}</p>}
            </div>
          </div>
          <div className="flex justify-end gap-2 border-t border-line pt-3">
            <Button type="button" variant="outline" onClick={() => setRemoveTarget(null)}>
              Cancel
            </Button>
            <Button type="button" variant="destructive" onClick={confirmRemove}>
              <Trash2 className="size-4" aria-hidden="true" />
              Remove genre
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
