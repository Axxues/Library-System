import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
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
import { fileToCoverDataUrl } from '../cover.jsx';
import { cn } from '../lib/cn.js';
import { isAdmin } from '../lib/session.js';
import { Badge } from '../components/ui/badge.jsx';
import { SpineCover } from '../components/ui/book-cover.jsx';
import { Button } from '../components/ui/button.jsx';
import { Field } from '../components/ui/field.jsx';
import { Input } from '../components/ui/input.jsx';
import { PageHeader } from '../components/ui/page-header.jsx';
import { Panel, PanelHeader } from '../components/ui/panel.jsx';

const SUGGESTED_GENRES = [
  'Fiction',
  'Computer Science',
  'Science & Technology',
  'History',
  'Philosophy',
  'Literature',
  'Biography',
  'General',
];

export default function AddBook() {
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    title: '',
    author: '',
    genre: '',
    classification: '',
    copies: 1,
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [cover, setCover] = useState(null);
  const [coverBusy, setCoverBusy] = useState(false);

  if (!isAdmin()) return <Navigate to="/catalog" replace />;

  const onCoverFile = async (f) => {
    if (!f) return;
    if (!String(f.type || '').startsWith('image/')) {
      setError('Cover must be an image file.');
      return;
    }
    setCoverBusy(true);
    try {
      const url = await fileToCoverDataUrl(f);
      if (url.length > 200000) {
        setError('Cover image too large even after compression.');
      } else {
        setCover(url);
        setError('');
      }
    } catch {
      setError('Could not read that image file.');
    } finally {
      setCoverBusy(false);
    }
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

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const copiesNum = Number(formData.copies);

    if (!formData.title.trim() || !formData.author.trim() || !formData.genre.trim()) {
      setError('Title, author, and genre/category are required.');
      return;
    }

    if (!Number.isInteger(copiesNum) || copiesNum < 1 || copiesNum > 50) {
      setError('Physical copies must be a whole number between 1 and 50.');
      return;
    }

    setSubmitting(true);
    try {
      const data = await api('/api/catalog', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: formData.title.trim(),
          author: formData.author.trim(),
          genre: formData.genre.trim(),
          classification: formData.classification.trim() || undefined,
          copies: copiesNum,
          cover: cover || undefined,
        }),
      });
      setResult(data);
    } catch (err) {
      setError(
        err.message === 'unreachable'
          ? 'Cannot reach the API server at localhost:4000. Please ensure the backend is running.'
          : err.message || 'Failed to add book to catalog.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setFormData({ title: '', author: '', genre: '', classification: '', copies: 1 });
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
                    <p className="truncate font-mono text-sm font-bold text-ink">{copy.copyCode}</p>
                    <p className="truncate font-display text-xs font-medium text-ink-muted">
                      {result.book.title}
                    </p>
                    <Badge variant="neutral" className="text-[11px]">
                      {result.book.genre}
                    </Badge>
                  </div>
                </div>
                <div className="flex items-center justify-between border-t border-line pt-2 font-mono text-[11px] text-ink-muted">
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

  return (
    <div className="space-y-6 text-ink">
      <PageHeader
        backTo="/catalog"
        backLabel="Back to library catalog"
        context="Accession & catalog intake"
        title="Add new book"
        description="Register bibliographic details and automatically issue a QR spine label for every physical copy."
      />

      <form onSubmit={handleSubmit} className="grid items-start gap-6 lg:grid-cols-[1.55fr_1fr]">
        {/* Left: bibliographic intake fields & cover upload */}
        <Panel className="space-y-5">
          <PanelHeader
            icon={BookOpen}
            title="Bibliographic details"
            subtitle="Enter title metadata and optionally upload cover art."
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

            <Field label="Genre / category" htmlFor="book-genre" required>
              <div className="space-y-2.5">
                <Input
                  id="book-genre"
                  required
                  placeholder="e.g. Computer Science"
                  value={formData.genre}
                  onChange={(e) => updateField('genre', e.target.value)}
                />
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 text-xs text-ink-muted">Quick pick:</span>
                  {SUGGESTED_GENRES.map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => updateField('genre', g)}
                      aria-pressed={formData.genre === g}
                      className={cn(
                        'rounded-md border px-2.5 py-1 text-xs transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25',
                        formData.genre === g
                          ? 'border-accent bg-accent-soft font-medium text-accent-ink'
                          : 'border-line bg-surface-subtle text-ink-muted hover:text-ink'
                      )}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>
            </Field>

            <Field
              label="Shelf / classification (optional)"
              htmlFor="book-classification"
              hint="Dewey decimal or library call number"
            >
              <Input
                id="book-classification"
                placeholder="e.g. QA76.64 .D47 1994"
                value={formData.classification}
                onChange={(e) => updateField('classification', e.target.value)}
                className="font-mono"
              />
            </Field>

            <Field
              label="Book cover (optional)"
              htmlFor="book-cover"
              hint={
                coverBusy
                  ? 'Compressing image…'
                  : 'JPG or PNG auto-compressed to fit. Leave empty for a generated color spine.'
              }
            >
              <div className="flex flex-wrap items-center gap-3">
                <SpineCover title={formData.title || 'Book Title'} genre={formData.genre} src={cover} size="md" />
                <div className="min-w-[210px] flex-1">
                  <Input
                    id="book-cover"
                    type="file"
                    accept="image/*"
                    disabled={coverBusy}
                    onChange={(e) => onCoverFile(e.target.files?.[0])}
                    className="h-auto py-1.5 file:mr-3 file:rounded-md file:border-0 file:bg-accent-soft file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-accent-ink hover:file:bg-accent-soft/80"
                  />
                </div>
                {cover && (
                  <Button type="button" variant="outline" size="sm" onClick={() => setCover(null)}>
                    Remove
                  </Button>
                )}
              </div>
            </Field>
          </div>
        </Panel>

        {/* Right: live SpineCover catalog preview & copy count stepper */}
        <div className="space-y-6">
          <Panel className="space-y-4">
            <PanelHeader title="Live catalog preview" subtitle="How this title appears in the catalog." />

            <div className="flex items-start gap-4 border-t border-line pt-4">
              <SpineCover title={formData.title || 'Book Title'} genre={formData.genre} src={cover} size="md" />
              <div className="min-w-0 flex-1 space-y-1">
                <p className="line-clamp-2 font-display text-sm font-semibold text-ink">
                  {formData.title || 'Untitled book'}
                </p>
                <p className="truncate text-xs text-ink-muted">
                  {formData.author || 'Author name'}
                </p>
                <div className="pt-1">
                  <Badge variant="neutral" className="text-[11px]">
                    {formData.genre || 'General'}
                  </Badge>
                </div>
                {formData.classification && (
                  <p className="pt-1 font-mono text-[11px] text-ink-muted">
                    Call: {formData.classification}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-1.5 rounded-lg border border-line bg-surface-subtle p-3 text-xs">
              <div className="flex justify-between text-ink-muted">
                <span>Physical copies</span>
                <span className="font-mono font-semibold tabular-nums text-ink">{copyCount}</span>
              </div>
              <div className="flex justify-between text-ink-muted">
                <span>Initial condition</span>
                <span className="font-semibold text-success-ink">Good</span>
              </div>
              <div className="flex justify-between text-ink-muted">
                <span>Initial status</span>
                <span className="font-semibold text-info-ink">Available</span>
              </div>
            </div>
          </Panel>

          <Panel className="space-y-4">
            <Field
              label="Physical copies (1–50)"
              htmlFor="book-copies"
              required
              hint="Allocates sequential accession barcodes automatically"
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
                  className="text-center font-mono text-base font-bold tabular-nums"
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

            <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-line pt-4">
              <Button type="button" variant="outline" onClick={() => navigate('/catalog')}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                <Plus className="size-4" aria-hidden="true" />
                {submitting ? 'Registering & generating labels…' : 'Add book & generate QR codes'}
              </Button>
            </div>
          </Panel>
        </div>
      </form>
    </div>
  );
}
