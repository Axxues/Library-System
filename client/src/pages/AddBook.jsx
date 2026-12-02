import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Minus,
  Plus,
  Printer,
  QrCode,
} from 'lucide-react';
import { api, API_BASE } from '../api.js';
import { PhotoCropper } from '../components/photo-cropper.jsx';
import { imageFileError } from '../lib/upload.js';
import { cn } from '../lib/cn.js';
import { Badge } from '../components/ui/badge.jsx';
import { SpineCover } from '../components/ui/book-cover.jsx';
import { Button } from '../components/ui/button.jsx';
import { ConfirmDialog } from '../components/ui/confirm-dialog.jsx';
import { Field } from '../components/ui/field.jsx';
import { GenreBadges } from '../components/ui/genre-badges.jsx';
import { Input } from '../components/ui/input.jsx';
import { PageHeader } from '../components/ui/page-header.jsx';
import { Panel, PanelHeader } from '../components/ui/panel.jsx';
import { useToast } from '../components/ui/toast.jsx';

const DRAFT_KEY = 'addbook_draft';

function readDraft() {
  try {
    return JSON.parse(sessionStorage.getItem(DRAFT_KEY)) || null;
  } catch {
    return null;
  }
}

export default function AddBook() {
  const navigate = useNavigate();
  const toast = useToast();
  const location = useLocation();
  const { id: editId } = useParams();
  const editing = !!editId;
  const [bookLoading, setBookLoading] = useState(editing);
  const [bookMissing, setBookMissing] = useState(false);
  // The draft is only restored when returning from the Add genre page.
  const [draft] = useState(() => (location.state?.restoreDraft ? readDraft() : null));
  const [genreList, setGenreList] = useState([]);
  const [genresLoading, setGenresLoading] = useState(true);
  const [formData, setFormData] = useState(
    draft?.formData || {
      title: '',
      author: '',
      genre: [],
      classification: '',
      copies: 1,
    }
  );

  useEffect(() => {
    sessionStorage.removeItem(DRAFT_KEY);
  }, []);

  useEffect(() => {
    let live = true;
    api('/api/genres')
      .then((d) => {
        if (live && Array.isArray(d)) setGenreList(d.map((g) => g.name));
      })
      .catch(() => {})
      .finally(() => {
        if (live) setGenresLoading(false);
      });
    return () => {
      live = false;
    };
  }, []);

  const toggleGenre = (g) =>
    setFormData((prev) => ({
      ...prev,
      genre: prev.genre.includes(g) ? prev.genre.filter((x) => x !== g) : [...prev.genre, g],
    }));
  const [submitting, setSubmitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [cover, setCover] = useState(draft?.cover ?? null);
  const [coverCropFile, setCoverCropFile] = useState(null);

  useEffect(() => {
    if (!editing) return undefined;
    let live = true;
    api(`/api/catalog/${encodeURIComponent(editId)}`)
      .then((b) => {
        if (!live) return;
        if (!b || !b.id) {
          setBookMissing(true);
          return;
        }
        setFormData({
          title: b.title || '',
          author: b.author || '',
          genre: String(b.genre || '').split(',').map((g) => g.trim()).filter(Boolean),
          classification: b.classification || '',
          copies: 1,
        });
        setCover(b.cover || null);
      })
      .catch(() => live && setBookMissing(true))
      .finally(() => live && setBookLoading(false));
    return () => {
      live = false;
    };
  }, [editing, editId]);

  const onCoverFile = (f) => {
    if (!f) return;
    const problem = imageFileError(f);
    if (problem) {
      setError(problem);
      return;
    }
    setError('');
    setCoverCropFile(f);
  };

  const applyCoverCrop = (url) => {
    setCoverCropFile(null);
    if (url.length > 200000) {
      setError('Cover image too large even after compression.');
      return;
    }
    setCover(url);
    setError('');
  };

  const updateField = (key, val) => {
    setFormData((prev) => ({ ...prev, [key]: val }));
  };

  const adjustCopies = (delta) => {
    setFormData((prev) => {
      const current = Number(prev.copies) || 1;
      const next = Math.max(1, Math.min(50, current + delta));
      return { ...prev, copies: next };
    });
  };

  // Submitting only validates; the request is sent once the confirmation modal is accepted.
  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');
    const copiesNum = Number(formData.copies);

    if (!formData.title.trim() || !formData.author.trim() || formData.genre.length === 0) {
      setError('Title, author, and at least one genre are required.');
      return;
    }

    if (!editing && (!Number.isInteger(copiesNum) || copiesNum < 1 || copiesNum > 50)) {
      setError('Physical copies must be a whole number between 1 and 50.');
      return;
    }

    setConfirmOpen(true);
  };

  const submit = async () => {
    const copiesNum = Number(formData.copies);
    setSubmitting(true);
    try {
      if (editing) {
        await api(`/api/catalog/${encodeURIComponent(editId)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: formData.title.trim(),
            author: formData.author.trim(),
            genre: formData.genre,
            classification: formData.classification.trim() || null,
            cover: cover || null,
          }),
        });
        toast.success('Book updated successfully.');
        navigate(`/catalog/book/${encodeURIComponent(editId)}`);
        return;
      }
      const data = await api('/api/catalog', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: formData.title.trim(),
          author: formData.author.trim(),
          genre: formData.genre,
          classification: formData.classification.trim() || undefined,
          copies: copiesNum,
          cover: cover || undefined,
        }),
      });
      setResult(data);
      toast.success(`“${data.book.title}” added successfully.`);
    } catch (err) {
      setError(
        err.message === 'unreachable'
          ? 'Cannot reach the API server at localhost:4000. Please ensure the backend is running.'
          : err.message || 'Failed to add book to catalog.'
      );
    } finally {
      setSubmitting(false);
      setConfirmOpen(false);
    }
  };

  const resetForm = () => {
    setFormData({ title: '', author: '', genre: [], classification: '', copies: 1 });
    setError('');
    setResult(null);
    setCover(null);
  };

  // Post-creation QR print sheet
  if (result) {
    return (
      <div className="space-y-6 text-ink">
        <PageHeader
          context="Registration successful"
          title={`Added “${result.book.title}”`}
          description={`By ${result.book.author} · ${result.copies.length} ${result.copies.length === 1 ? 'copy' : 'copies'} registered with unique QR codes`}
          badge={
            <Badge variant="success" statusDot>
              <CheckCircle2 className="size-3.5" aria-hidden="true" />
              Ready to print
            </Badge>
          }
          actions={
            <>
              <Button variant="outline" onClick={() => window.print()}>
                <Printer className="size-4" aria-hidden="true" />
                Print spine labels
              </Button>
              <Button variant="outline" onClick={resetForm}>
                <Plus className="size-4" aria-hidden="true" />
                Add another
              </Button>
              <Button onClick={() => navigate('/catalog')}>
                <BookOpen className="size-4" aria-hidden="true" />
                View catalog
              </Button>
            </>
          }
        />

        <Panel className="space-y-5">
          <PanelHeader
            icon={QrCode}
            title={`Generated accession labels (${result.copies.length})`}
            subtitle="Print and adhere to the inside covers or spines of each copy."
            action={<Badge variant="success" statusDot>Ready to print</Badge>}
          />

          <div className="grid gap-4 border-t border-line pt-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {result.copies.map((copy) => (
              <article
                key={copy.copyCode}
                className="space-y-3 rounded-xl border border-line bg-surface-subtle p-4"
              >
                <div className="flex items-center gap-3">
                  <div className="flex size-20 shrink-0 items-center justify-center rounded-lg border border-line bg-white p-1.5 shadow-xs">
                    <img
                      src={copy.qrUrl ? `${API_BASE}${copy.qrUrl}` : `${API_BASE}/api/qr/${copy.copyCode}`}
                      alt={`QR for ${copy.copyCode}`}
                      className="size-full object-contain"
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="truncate font-sans text-sm font-bold text-ink">{copy.copyCode}</p>
                    <p className="truncate font-display text-xs font-medium text-ink-muted">
                      {result.book.title}
                    </p>
                    <GenreBadges genre={result.book.genre} badgeClassName="text-[11px]" />
                  </div>
                </div>
                <div className="flex items-center justify-between border-t border-line pt-2 font-sans text-[11px] text-ink-muted">
                  <span>Status: Available</span>
                  <span>Condition: Good</span>
                </div>
              </article>
            ))}
          </div>
        </Panel>
      </div>
    );
  }

  const copyCount = Number(formData.copies) || 1;

  if (editing && (bookLoading || bookMissing)) {
    return (
      <div className="space-y-6 text-ink">
        <PageHeader backTo="/catalog" backLabel="Back to library catalog" title="Edit book" />
        <Panel padding="sm">
          <p className="py-6 text-center text-sm text-ink-muted">
            {bookLoading ? 'Loading book…' : 'Book not found. It may have been removed.'}
          </p>
        </Panel>
      </div>
    );
  }

  return (
    <div className="space-y-6 text-ink">
      <PageHeader
        backTo={editing ? `/catalog/book/${editId}` : '/catalog'}
        backLabel={editing ? 'Back to book' : 'Back to library catalog'}
        title={editing ? 'Edit book' : 'Add new book'}
      />

      <form onSubmit={handleSubmit} className="grid items-start gap-6 lg:grid-cols-[1.55fr_1fr]">
        {/* Left: bibliographic intake fields & cover upload */}
        <Panel className="space-y-5">
          <PanelHeader
            icon={BookOpen}
            title="Bibliographic details"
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

          <div className="space-y-4 border-t border-line pt-4">
            <Field label="Book title" htmlFor="book-title" required>
              <Input
                id="book-title"
                required
                placeholder="e.g. Design Patterns: Elements of Reusable Object-Oriented Software"
                value={formData.title}
                onChange={(e) => updateField('title', e.target.value)}
              />
            </Field>

            <Field label="Author(s)" htmlFor="book-author" required>
              <Input
                id="book-author"
                required
                placeholder="e.g. Erich Gamma, Richard Helm, Ralph Johnson, John Vlissides"
                value={formData.author}
                onChange={(e) => updateField('author', e.target.value)}
              />
            </Field>

            <Field
              label="Genres"
              htmlFor="book-genre"
              required
            >
              <div
                id="book-genre"
                role="group"
                aria-label="Genres"
                className={cn(
                  'space-y-2.5 rounded-lg border p-3 transition-colors',
                  formData.genre.length > 0 ? 'border-success' : 'border-warning'
                )}
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  {genresLoading ? (
                    <span className="text-xs text-ink-muted">Loading genres…</span>
                  ) : genreList.length === 0 ? (
                    <span className="text-xs text-ink-muted">No genres yet.</span>
                  ) : (
                    genreList.map((g) => {
                      const active = formData.genre.includes(g);
                      return (
                        <button
                          key={g}
                          type="button"
                          onClick={() => toggleGenre(g)}
                          aria-pressed={active}
                          className={cn(
                            'rounded-md border px-2.5 py-1 text-xs transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25',
                            active
                              ? 'border-accent bg-accent-soft font-medium text-accent-ink'
                              : 'border-line bg-surface-subtle text-ink-muted hover:text-ink'
                          )}
                        >
                          {g}
                        </button>
                      );
                    })
                  )}
                </div>
                {!editing && (
                <Link
                  to="/genres/new"
                  state={{ from: '/catalog/new' }}
                  onClick={() => {
                    try {
                      sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ formData, cover }));
                    } catch {
                      // Draft too large to keep (e.g. a big cover); the form simply starts empty.
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-sm text-xs font-semibold text-accent-ink underline underline-offset-2 outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25"
                >
                  <Plus className="size-3" aria-hidden="true" />
                  Add genre
                </Link>
                )}
              </div>
            </Field>

            <Field
              label="Shelf Location (optional)"
              htmlFor="book-classification"
            >
              <Input
                id="book-classification"
                placeholder="e.g. QA76.64 .D47 1994"
                value={formData.classification}
                onChange={(e) => updateField('classification', e.target.value)}
                className="font-sans"
              />
            </Field>
          </div>
        </Panel>

        {/* Right: cover upload & copy count stepper */}
        <div className="space-y-6">
          <Panel className="space-y-4">
            <Field
              label="Book cover (optional)"
              htmlFor="book-cover"
              hint="Move and resize the picture to crop it. Leave empty for a generated color spine."
            >
              <div className="flex flex-wrap items-center gap-3">
                <SpineCover title={formData.title || 'Book Title'} genre={formData.genre.join(', ')} src={cover} size="md" />
                <div className="min-w-[210px] flex-1">
                  <Input
                    id="book-cover"
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      onCoverFile(f);
                    }}
                    className="h-auto py-1.5 file:mr-3 file:rounded-md file:border-0 file:bg-accent-soft file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-accent-ink hover:file:bg-accent-soft/80"
                  />
                </div>
                {cover && (
                  <Button type="button" variant="outline" size="sm" onClick={() => setCover(null)}>
                    Remove
                  </Button>
                )}
              </div>
              <PhotoCropper
                file={coverCropFile}
                onCancel={() => setCoverCropFile(null)}
                onConfirm={applyCoverCrop}
                title="Crop book cover"
                aspect={0.7}
                frameWidth={224}
                outputWidth={280}
                maxBytes={190000}
              />
            </Field>
          </Panel>

          <Panel className="space-y-4">
            {!editing && (
              <>
            <Field
              label="Physical copies (1–50)"
              htmlFor="book-copies"
              required
            >
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => adjustCopies(-1)}
                  disabled={copyCount <= 1}
                  aria-label="Remove one copy"
                >
                  <Minus className="size-4" aria-hidden="true" />
                </Button>
                <Input
                  id="book-copies"
                  type="number"
                  min="1"
                  max="50"
                  required
                  value={formData.copies}
                  onChange={(e) => updateField('copies', e.target.value)}
                  className="text-center font-sans text-base font-bold tabular-nums"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => adjustCopies(1)}
                  disabled={copyCount >= 50}
                  aria-label="Add one copy"
                >
                  <Plus className="size-4" aria-hidden="true" />
                </Button>
              </div>
            </Field>

            <div className="flex items-start gap-2 rounded-lg border border-line bg-surface-subtle p-3 text-xs text-ink-muted">
              <QrCode className="mt-0.5 size-4 shrink-0 text-accent-ink" aria-hidden="true" />
              <span>
                <span className="font-semibold tabular-nums text-ink">{copyCount}</span> accession{' '}
                {copyCount === 1 ? 'barcode label' : 'barcode labels'} will be minted on submission.
              </span>
            </div>
              </>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-line pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate(editing ? `/catalog/book/${editId}` : '/catalog')}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {!editing && <Plus className="size-4" aria-hidden="true" />}
                {editing
                  ? submitting
                    ? 'Saving…'
                    : 'Save changes'
                  : submitting
                  ? 'Registering & generating labels…'
                  : 'Add book & generate QR codes'}
              </Button>
            </div>
          </Panel>
        </div>
      </form>

      <ConfirmDialog
        open={confirmOpen}
        title={editing ? 'Save these changes?' : 'Add this book?'}
        description={
          editing ? (
            <>
              The details for <span className="font-semibold text-ink">{formData.title.trim()}</span> will be updated.
            </>
          ) : (
            <>
              <span className="font-semibold text-ink">{formData.title.trim()}</span> will be added to the catalog with{' '}
              <span className="font-semibold tabular-nums text-ink">{copyCount}</span> {copyCount === 1 ? 'copy' : 'copies'},
              and a QR label will be generated for each.
            </>
          )
        }
        confirmLabel={editing ? 'Save changes' : 'Add book'}
        busy={submitting}
        onConfirm={submit}
        onClose={() => setConfirmOpen(false)}
      />
    </div>
  );
}
