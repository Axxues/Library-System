import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Minus,
  Plus,
  Printer,
  QrCode,
} from 'lucide-react';
import { api, API_BASE } from '../api.js';
import { cn } from '../lib/cn.js';
import { fileToCoverDataUrl, hue, initials } from '../cover.jsx';
import { Badge } from '../components/ui/badge.jsx';
import { Button } from '../components/ui/button.jsx';
import { Input } from '../components/ui/input.jsx';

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

/* Flat, genre-coloured spine used until a cover is uploaded. */
function SpineCover({ title, genre, src, size = 'md' }) {
  if (src) {
    return <img src={src} alt="" className={cn('shrink-0 rounded-sm border border-line object-cover shadow-xs', size === 'lg' ? 'h-32 w-24' : 'h-20 w-14')} />;
  }
  const h = hue(genre || title);
  const dims = size === 'lg' ? 'h-32 w-24 text-xl' : 'h-20 w-14 text-sm';
  return (
    <span
      aria-hidden="true"
      className={cn('inline-flex shrink-0 overflow-hidden rounded-sm border border-line shadow-xs', dims)}
      style={{ backgroundColor: `hsl(${h} 32% 30%)`, color: `hsl(${h} 55% 92%)` }}
    >
      <span className="w-1.5 shrink-0" style={{ backgroundColor: `hsl(${h} 58% 48%)` }} />
      <span className="flex flex-1 items-center justify-center font-semibold">{initials(title)}</span>
    </span>
  );
}

function Panel({ className, children }) {
  return (
    <section className={cn('min-w-0 rounded-md border border-line bg-surface p-5 shadow-card sm:p-6', className)}>
      {children}
    </section>
  );
}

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

  const onCoverFile = async (f) => {
    if (!f) return;
    if (!String(f.type || '').startsWith('image/')) { setError('Cover must be an image file.'); return; }
    setCoverBusy(true);
    try {
      const url = await fileToCoverDataUrl(f);
      if (url.length > 200000) setError('Cover image too large even after compression.');
      else { setCover(url); setError(''); }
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

  // Success view with labeled copies
  if (result) {
    return (
      <div className="space-y-6 text-ink">
        <header className="flex flex-col justify-between gap-4 rounded-md border border-success/30 bg-surface p-5 shadow-card sm:flex-row sm:items-center sm:p-6">
          <div className="space-y-1.5">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-success">
              <CheckCircle2 className="size-4" /> Registration successful
            </p>
            <h1 className="font-serif text-3xl font-semibold leading-tight tracking-tight text-ink sm:text-[2rem]">
              Added “{result.book.title}”
            </h1>
            <p className="text-xs leading-relaxed text-muted-foreground">
              By {result.book.author} · {result.copies.length} {result.copies.length === 1 ? 'copy' : 'copies'} registered with unique QR codes
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={() => window.print()}>
              <Printer className="size-4" /> Print spine labels
            </Button>
            <Button variant="outline" onClick={resetForm}>
              <Plus className="size-4" /> Add another
            </Button>
            <Button onClick={() => navigate('/catalog')}>
              <BookOpen className="size-4" /> View catalog
            </Button>
          </div>
        </header>

        <Panel className="space-y-4">
          <div className="flex items-center justify-between gap-3 border-b border-line pb-3">
            <div>
              <h2 className="text-sm font-bold text-ink">Generated accession labels ({result.copies.length})</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">Print and adhere to the inside covers or spines of each copy.</p>
            </div>
            <Badge variant="success" statusDot>Ready to print</Badge>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {result.copies.map((copy) => (
              <article key={copy.copyCode} className="card-hover space-y-3 rounded-sm border border-line bg-canvas p-4">
                <div className="flex items-center gap-3">
                  <div className="flex size-20 shrink-0 items-center justify-center rounded-sm border border-line bg-white p-1 shadow-xs">
                    <img
                      src={copy.qrUrl ? `${API_BASE}${copy.qrUrl}` : `${API_BASE}/api/qr/${copy.copyCode}`}
                      alt={`QR for ${copy.copyCode}`}
                      className="size-full object-contain"
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="truncate font-mono text-sm font-bold text-ink">{copy.copyCode}</p>
                    <p className="truncate text-xs text-muted-foreground">{result.book.title}</p>
                    <Badge variant="outline" className="text-[10px]">{result.book.genre}</Badge>
                  </div>
                </div>
                <div className="flex items-center justify-between border-t border-line pt-2 font-mono text-[11px] text-muted-foreground">
                  <span>Status: Available</span>
                  <span>Cond: Good</span>
                </div>
              </article>
            ))}
          </div>
        </Panel>
      </div>
    );
  }

  return (
    <div className="space-y-6 text-ink">
      {/* Masthead — the page's single serif moment. */}
      <header className="space-y-1.5 rounded-md border border-line bg-surface p-5 shadow-card sm:p-6">
        <button type="button" onClick={() => navigate('/catalog')} className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-accent">
          <ArrowLeft className="size-3.5" /> Back to library catalog
        </button>
        <p className="pt-1 text-xs font-semibold uppercase tracking-wider text-accent">Accession &amp; catalog intake</p>
        <h1 className="font-serif text-3xl font-semibold leading-tight tracking-tight text-ink sm:text-[2rem]">Add new book</h1>
        <p className="max-w-2xl text-xs leading-relaxed text-muted-foreground">
          Register bibliographic details and automatically issue a QR spine label for every physical copy.
        </p>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[1.6fr_1fr]">
        {/* Form */}
        <Panel>
          <form onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <div role="alert" className="flex items-start gap-2 rounded-sm border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="book-title" className="text-xs font-semibold text-ink">Book title <span className="text-destructive">*</span></label>
              <Input
                id="book-title"
                required
                placeholder="e.g. Design Patterns: Elements of Reusable Object-Oriented Software"
                value={formData.title}
                onChange={(e) => updateField('title', e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="book-author" className="text-xs font-semibold text-ink">Author(s) <span className="text-destructive">*</span></label>
              <Input
                id="book-author"
                required
                placeholder="e.g. Erich Gamma, Richard Helm, Ralph Johnson, John Vlissides"
                value={formData.author}
                onChange={(e) => updateField('author', e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="book-genre" className="text-xs font-semibold text-ink">Genre / category <span className="text-destructive">*</span></label>
              <Input
                id="book-genre"
                required
                placeholder="e.g. Computer Science"
                value={formData.genre}
                onChange={(e) => updateField('genre', e.target.value)}
              />
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[11px] text-muted-foreground">Quick pick:</span>
                {SUGGESTED_GENRES.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => updateField('genre', g)}
                    className={cn(
                      'rounded-sm border px-2 py-0.5 text-xs transition-colors',
                      formData.genre === g ? 'border-accent bg-accent-soft/60 font-semibold text-accent' : 'border-line bg-canvas text-muted-foreground hover:bg-accent-soft/40'
                    )}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>

            {/* Cover upload */}
            <div className="space-y-1.5">
              <label htmlFor="book-cover" className="text-xs font-semibold text-ink">Book cover (optional)</label>
              <div className="flex flex-wrap items-center gap-3">
                <SpineCover title={formData.title || 'Book Title'} genre={formData.genre} src={cover} />
                <div className="min-w-[220px] flex-1">
                  <Input
                    id="book-cover"
                    type="file"
                    accept="image/*"
                    disabled={coverBusy}
                    onChange={(e) => onCoverFile(e.target.files?.[0])}
                    className="file:mr-3 file:rounded-sm file:border-0 file:bg-accent-soft file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-accent hover:file:bg-accent-soft/70"
                  />
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {coverBusy ? 'Compressing image…' : 'JPG/PNG auto-compressed to fit. Leave empty for a generated color spine.'}
                  </p>
                </div>
                {cover && (
                  <Button type="button" variant="outline" size="sm" onClick={() => setCover(null)}>Remove</Button>
                )}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="book-classification" className="text-xs font-semibold text-ink">Shelf / classification (optional)</label>
                <Input
                  id="book-classification"
                  placeholder="e.g. QA76.64 .D47 1994"
                  value={formData.classification}
                  onChange={(e) => updateField('classification', e.target.value)}
                />
                <p className="text-[11px] text-muted-foreground">Dewey decimal or library call number</p>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="book-copies" className="text-xs font-semibold text-ink">Physical copies (1–50) <span className="text-destructive">*</span></label>
                <div className="flex items-center gap-2">
                  <Button type="button" variant="outline" size="icon" onClick={() => adjustCopies(-1)} disabled={Number(formData.copies) <= 1} aria-label="Remove one copy">
                    <Minus className="size-4" />
                  </Button>
                  <Input
                    id="book-copies"
                    type="number"
                    min="1"
                    max="50"
                    required
                    value={formData.copies}
                    onChange={(e) => updateField('copies', e.target.value)}
                    className="text-center font-mono text-base font-bold"
                  />
                  <Button type="button" variant="outline" size="icon" onClick={() => adjustCopies(1)} disabled={Number(formData.copies) >= 50} aria-label="Add one copy">
                    <Plus className="size-4" />
                  </Button>
                </div>
                <p className="text-[11px] text-muted-foreground">Allocates sequential accession codes automatically</p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-line pt-4">
              <Button type="button" variant="outline" onClick={() => navigate('/catalog')}>Cancel</Button>
              <Button type="submit" disabled={submitting}>
                <Plus className="size-4" />
                {submitting ? 'Registering & generating labels…' : 'Add book & generate QR codes'}
              </Button>
            </div>
          </form>
        </Panel>

        {/* Live preview */}
        <div className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Live catalog preview</p>
          <Panel className="space-y-4">
            <div className="flex items-start gap-4">
              <SpineCover title={formData.title || 'Book Title'} genre={formData.genre} src={cover} />
              <div className="min-w-0 flex-1 space-y-1">
                <p className="line-clamp-2 text-sm font-bold text-ink">{formData.title || 'Untitled book'}</p>
                <p className="truncate text-xs text-muted-foreground">{formData.author || 'Author name'}</p>
                <Badge variant="outline" className="text-[10px]">{formData.genre || 'General'}</Badge>
                {formData.classification && (
                  <p className="pt-1 font-mono text-[10px] text-muted-foreground">Call: {formData.classification}</p>
                )}
              </div>
            </div>

            <div className="space-y-1 rounded-sm border border-line bg-canvas p-3 text-xs">
              <div className="flex justify-between text-muted-foreground">
                <span>Physical copies</span>
                <span className="font-mono font-bold text-ink">{formData.copies || 1}</span>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <span>Initial condition</span>
                <span className="font-semibold text-success">Good</span>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <span>Initial status</span>
                <span className="font-semibold text-info">Available</span>
              </div>
            </div>

            <div className="flex items-start gap-2 text-xs text-muted-foreground">
              <QrCode className="mt-0.5 size-4 shrink-0 text-accent" />
              <span>{formData.copies || 1} accession barcode labels will be minted on submission.</span>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
