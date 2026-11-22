import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  Layers,
  Printer,
  QrCode,
  RotateCcw,
  Sparkles,
  Users,
} from 'lucide-react';
import { api } from '../api.js';
import { cn } from '../lib/cn.js';
import { hue, initials } from '../cover.jsx';
import { Badge } from '../components/ui/badge.jsx';
import { Button } from '../components/ui/button.jsx';
import { Input } from '../components/ui/input.jsx';

/* Flat, genre-coloured spine used whenever a title has no uploaded cover. */
function SpineCover({ title, genre, size = 'md', className }) {
  const h = hue(genre || title);
  const dims = {
    sm: 'h-11 w-8 text-[10px]',
    md: 'h-20 w-14 text-sm',
    lg: 'h-32 w-24 text-xl',
  }[size] || 'h-20 w-14 text-sm';
  return (
    <span
      aria-hidden="true"
      className={cn('inline-flex shrink-0 overflow-hidden rounded-sm border border-line shadow-xs', dims, className)}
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

function Notice({ tone = 'error', icon: Icon = AlertCircle, children }) {
  const tones = {
    error: 'border-destructive/30 bg-destructive/10 text-destructive',
    warning: 'border-warning/30 bg-warning/10 text-warning',
    success: 'border-success/30 bg-success/10 text-success',
  };
  return (
    <div role="alert" className={cn('flex items-start gap-2 rounded-sm border p-3 text-xs leading-relaxed', tones[tone])}>
      <Icon className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </div>
  );
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(
    () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  );
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return undefined;
    const onChange = (e) => setReduced(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);
  return reduced;
}

function useCamera() {
  const v = useRef(null);
  const c = useRef(null);
  const target = useRef(null);
  const [denied, setDenied] = useState(false);
  const [active, setActive] = useState(false);

  const stop = () => {
    const el = v.current;
    if (el && el.srcObject) {
      el.srcObject.getTracks().forEach((t) => t.stop());
      el.srcObject = null;
    }
    setActive(false);
  };

  const start = async (set) => {
    target.current = set;
    setDenied(false);
    let s;
    try {
      s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    } catch {
      setDenied(true);
      return;
    }
    if (!v.current) return;
    v.current.srcObject = s;
    await v.current.play();
    setActive(true);
    const tick = () => {
      const cv = c.current;
      const el = v.current;
      if (!cv || !el || !el.srcObject) return;
      cv.width = el.videoWidth;
      cv.height = el.videoHeight;
      const ctx = cv.getContext('2d');
      ctx.drawImage(el, 0, 0);
      const d = ctx.getImageData(0, 0, cv.width, cv.height);
      const q = jsQR(d.data, cv.width, cv.height);
      if (q) {
        target.current?.(q.data);
        stop();
      } else {
        requestAnimationFrame(tick);
      }
    };
    requestAnimationFrame(tick);
  };

  return { v, c, start, stop, denied, active };
}

const STEPS = [
  { id: 'patron', label: '1. Patron identity', hint: 'Scan a membership QR or type the patron code.' },
  { id: 'copy', label: '2. Book copy barcode', hint: 'Scan the accession barcode printed on each spine.' },
  { id: 'confirm', label: '3. Authorize transaction', hint: 'Verify the record, then choose checkout or return.' },
];

export default function Scan() {
  const [step, setStep] = useState(0);
  const [patronCode, setP] = useState('');
  const [copyCode, setC] = useState('');
  const [queue, setQueue] = useState([]);
  const [out, setOut] = useState(null);
  const [busy, setBusy] = useState(false);
  const [dir, setDir] = useState({ patrons: [], catalog: [], recent: [] });
  const cam = useCamera();
  const reduced = useReducedMotion();

  const setForStep = step === 0 ? setP : setC;

  useEffect(() => () => cam.stop(), []);

  useEffect(() => {
    Promise.all([api('/api/catalog'), api('/api/patrons'), api('/api/loans')])
      .then(([cat, pats, loans]) => {
        setDir({
          catalog: Array.isArray(cat) ? cat : [],
          patrons: Array.isArray(pats) ? pats : [],
          recent: Array.isArray(loans) ? loans.slice(0, 5) : [],
        });
      })
      .catch(() => {});
  }, []);

  const patron = dir.patrons.find((x) => x.code === patronCode.trim()) || null;
  const book = dir.catalog.find((x) => x.copyCode === copyCode.trim()) || null;

  const bookFor = (code) => dir.catalog.find((x) => x.copyCode === code) || null;

  const addBook = () => {
    const code = copyCode.trim();
    if (!code || !book || queue.includes(code)) return;
    setQueue((q) => [...q, code]);
    setC('');
  };
  const removeBook = (code) => setQueue((q) => q.filter((c) => c !== code));

  const act = async (action) => {
    setBusy(true);
    const items = [];
    for (const code of queue) {
      let r;
      try {
        r = await api('/api/circulation', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ patronCode, copyCode: code, action }),
        });
      } catch (e) {
        items.push({ copyCode: code, ok: false, error: e.message === 'unreachable' ? 'Cannot reach the server at localhost:4000.' : e.message });
        break;
      }
      if (r.error) items.push({ copyCode: code, ok: false, error: r.error });
      else items.push({ copyCode: code, ok: true, loan: r.loan, ms: r.ms, recs: r.recommendations });
    }
    setBusy(false);
    setOut({ action, items });
    api('/api/loans').then((loans) => {
      if (Array.isArray(loans)) setDir((d) => ({ ...d, recent: loans.slice(0, 5) }));
    }).catch(() => {});
  };

  const next = () => {
    cam.stop();
    setOut(null);
    setStep((s) => Math.min(2, s + 1));
  };

  const back = () => {
    cam.stop();
    setStep((s) => Math.max(0, s - 1));
  };

  const restart = () => {
    cam.stop();
    setOut(null);
    setC('');
    setQueue([]);
    setStep(1);
  };

  const okItems = out ? out.items.filter((i) => i.ok) : [];
  const firstRecs = out ? (out.items.find((i) => i.ok && Array.isArray(i.recs))?.recs || []) : [];

  // ponytail: mirrors the server 7-day loan term; fetch terms if lending rules ever vary
  const policyDue = new Date(Date.now() + 7 * 864e5).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

  const fmtDue = (loan) => loan?.dueAt
    ? new Date(loan.dueAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
    : '—';

  return (
    <div className="space-y-6 text-ink">
      {/* Station masthead — the page's single serif moment. */}
      <header className="flex flex-col justify-between gap-4 rounded-md border border-line bg-surface p-5 shadow-card sm:flex-row sm:items-center sm:p-6">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-accent">
            Sto. Tomas Public Library · Circulation desk
          </p>
          <h1 className="font-serif text-3xl font-semibold leading-tight tracking-tight text-ink sm:text-[2rem]">
            Dual-QR circulation station
          </h1>
          <p className="max-w-2xl text-xs leading-relaxed text-muted-foreground">
            Verify a borrower pass, register the accession barcodes, then authorize the transaction.
            Every completed scan is recorded in the shift log below.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2 self-start rounded-sm border border-line bg-canvas px-3 py-2 sm:self-auto">
          <span className="live-dot" aria-hidden="true" />
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Station online</span>
        </div>
      </header>

      {/* Three-stage workflow */}
      <ol className="grid gap-3 sm:grid-cols-3">
        {STEPS.map((s, idx) => {
          const isActive = idx === step && !out;
          const isDone = idx < step || !!out;
          return (
            <li
              key={s.id}
              onClick={() => {
                if (idx < step && !out) {
                  cam.stop();
                  setStep(idx);
                }
              }}
              className={cn(
                'flex items-center gap-3 rounded-sm border p-4 transition-colors',
                idx < step && !out ? 'cursor-pointer hover:bg-accent-soft/50' : '',
                isActive ? 'border-accent/50 bg-accent-soft/40' : isDone ? 'border-line bg-surface' : 'border-line bg-canvas/60 opacity-70'
              )}
            >
              <span className={cn(
                'flex size-8 shrink-0 items-center justify-center rounded-sm text-xs font-bold',
                isActive ? 'bg-accent text-accent-foreground' : isDone ? 'bg-success/15 text-success' : 'bg-muted text-muted-foreground'
              )}>
                {isDone ? <CheckCircle2 className="size-4" /> : idx + 1}
              </span>
              <div className="min-w-0">
                <p className={cn('text-xs font-bold', isActive ? 'text-accent' : 'text-ink')}>{s.label}</p>
                <p className="truncate text-[11px] text-muted-foreground">{s.hint}</p>
              </div>
            </li>
          );
        })}
      </ol>

      <div className="grid items-start gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        {/* Left: scanner console */}
        <Panel className="space-y-5">
          <div className="flex items-start justify-between gap-3 border-b border-line pb-4">
            <div className="flex items-start gap-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-sm border border-line bg-accent-soft text-accent">
                <QrCode className="size-4" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-ink">
                  {step === 0 ? 'Identify patron' : step === 1 ? 'Register book copies' : 'Authorize transaction'}
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">{STEPS[step].hint}</p>
              </div>
            </div>
            {step > 0 && !out && (
              <Button variant="outline" size="sm" onClick={back}>Back</Button>
            )}
          </div>

          {!out ? (
            <div className="space-y-5">
              {step === 0 && (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label htmlFor="scan-patron" className="text-xs font-semibold text-ink">Patron membership code</label>
                    <div className="relative">
                      <Input
                        id="scan-patron"
                        className="pl-9 font-mono text-sm"
                        value={patronCode}
                        onChange={(e) => setP(e.target.value)}
                        placeholder="Type or scan a patron code…"
                        onKeyDown={(e) => { if (e.key === 'Enter' && patronCode.trim()) next(); }}
                      />
                      <Users className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" />
                    </div>
                    <p className="text-[11px] text-muted-foreground">Manual entry works even when no camera is available.</p>
                  </div>

                  {patronCode.trim() && (
                    patron ? (
                      <div className="flex items-center justify-between gap-3 rounded-sm border border-success/30 bg-success/10 p-4">
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="flex size-10 shrink-0 items-center justify-center rounded-sm bg-accent text-sm font-bold text-accent-foreground">
                            {patron.name.trim()[0]}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-ink">{patron.name}</p>
                            <p className="font-mono text-xs text-muted-foreground">{patron.code} · {patron.role || 'Active member'}</p>
                          </div>
                        </div>
                        <Badge variant="success" statusDot>Verified</Badge>
                      </div>
                    ) : (
                      <Notice>Unregistered patron code. Check the barcode on the membership pass.</Notice>
                    )
                  )}
                </div>
              )}

              {step === 1 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 rounded-sm border border-line bg-canvas px-3 py-2 text-xs">
                    <span className="text-muted-foreground">Assigned borrower</span>
                    <div className="flex items-center gap-2 font-semibold text-ink">
                      <span className="truncate">{patron?.name || patronCode}</span>
                      <button type="button" onClick={() => { cam.stop(); setStep(0); }} className="text-xs font-semibold text-accent underline underline-offset-2">
                        Change
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="scan-copy" className="text-xs font-semibold text-ink">Book accession / barcode</label>
                    <div className="relative">
                      <Input
                        id="scan-copy"
                        className="pl-9 font-mono text-sm"
                        value={copyCode}
                        onChange={(e) => setC(e.target.value)}
                        placeholder="e.g. B-COPY-001"
                        onKeyDown={(e) => { if (e.key === 'Enter' && copyCode.trim()) addBook(); }}
                      />
                      <BookOpen className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" />
                    </div>
                    <p className="text-[11px] text-muted-foreground">Accession labels use the B-COPY-### format printed on every spine.</p>
                  </div>

                  {copyCode.trim() && (
                    book ? (
                      <div className="flex items-center justify-between gap-3 rounded-sm border border-line bg-canvas p-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <SpineCover title={book.title} genre={book.genre} size="sm" />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-ink">{book.title}</p>
                            <p className="truncate text-xs text-muted-foreground">{book.author} · {book.genre}</p>
                          </div>
                        </div>
                        <Badge variant={book.status === 'Available' ? 'success' : 'warning'} statusDot>{book.status}</Badge>
                      </div>
                    ) : (
                      <Notice>Unknown copy barcode. Verify the spine label against the catalog.</Notice>
                    )
                  )}

                  {copyCode.trim() && book && !queue.includes(copyCode.trim()) && (
                    <Button variant="outline" onClick={addBook} className="w-full">
                      <BookOpen className="size-4 text-accent" />
                      Add book to checkout list
                    </Button>
                  )}
                  {copyCode.trim() && queue.includes(copyCode.trim()) && (
                    <p className="text-xs text-muted-foreground">This copy is already in the checkout list.</p>
                  )}

                  {queue.length > 0 && (
                    <div className="space-y-2 rounded-sm border border-line bg-canvas p-3">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Checkout list ({queue.length})
                      </p>
                      {queue.map((code) => {
                        const b = bookFor(code);
                        return (
                          <div key={code} className="flex items-center gap-2.5 border-t border-line/70 pt-2 first:border-0 first:pt-0">
                            <SpineCover title={b?.title} genre={b?.genre} size="sm" />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-semibold text-ink">{b?.title || code}</span>
                              <span className="block font-mono text-[11px] text-muted-foreground">{code}</span>
                            </span>
                            <button type="button" onClick={() => removeBook(code)} className="text-xs font-semibold text-accent underline underline-offset-2">
                              Remove
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Viewfinder: ember ground, copper brackets, reduced-motion-aware laser. */}
              {step < 2 && (
                <div className="overflow-hidden rounded-sm border border-line bg-canvas">
                  {!cam.active ? (
                    <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
                      <div className="flex size-14 items-center justify-center rounded-md border border-line bg-accent-soft text-accent">
                        <Camera className="size-7 stroke-[1.7]" />
                      </div>
                      <p className="mt-3 text-sm font-bold text-ink">Optical sensor ready</p>
                      <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted-foreground">
                        Align a patron ID or book barcode inside the bracket window, or type the code manually above.
                      </p>
                      <Button onClick={() => cam.start(setForStep)} className="mt-4">
                        <Camera className="size-4" />
                        Activate camera
                      </Button>
                    </div>
                  ) : (
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#15110C]">
                      <video ref={cam.v} className="h-full w-full object-cover" />
                      <div className="pointer-events-none absolute inset-8">
                        <span className="absolute left-0 top-0 h-7 w-7 rounded-tl-sm border-l-2 border-t-2 border-[#D99A4B]" />
                        <span className="absolute right-0 top-0 h-7 w-7 rounded-tr-sm border-r-2 border-t-2 border-[#D99A4B]" />
                        <span className="absolute bottom-0 left-0 h-7 w-7 rounded-bl-sm border-b-2 border-l-2 border-[#D99A4B]" />
                        <span className="absolute bottom-0 right-0 h-7 w-7 rounded-br-sm border-b-2 border-r-2 border-[#D99A4B]" />
                        {!reduced && (
                          <span className="animate-laser-scan absolute inset-x-0 h-0.5 bg-[#C07A2C] shadow-[0_0_12px_#C07A2C]" />
                        )}
                      </div>
                      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between bg-[#15110C]/80 px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-[#D99A4B]">
                        <span>{step === 0 ? 'Patron pass' : 'Copy barcode'} · scanning</span>
                        <span className="flex items-center gap-1.5"><span className="live-dot" aria-hidden="true" /> Live</span>
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={cam.stop}
                        className="absolute bottom-3 right-3 bg-[#15110C]/85 text-[#F6F3EE] hover:bg-[#15110C]"
                      >
                        <CameraOff className="size-3.5" />
                        Stop camera
                      </Button>
                    </div>
                  )}
                  <canvas ref={cam.c} hidden />
                  {cam.denied && (
                    <Notice tone="warning">
                      Camera access is unavailable or was declined. Enter the patron or copy code manually — scanning is optional.
                    </Notice>
                  )}
                </div>
              )}

              {/* Step 3: authorization */}
              {step === 2 && (
                <div className="space-y-4">
                  <div className="space-y-3 rounded-sm border border-line bg-canvas p-4">
                    <div className="flex items-center justify-between border-b border-line pb-2">
                      <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Borrower identification</span>
                      <Badge variant="neutral">{patron?.role || 'Member'}</Badge>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="flex size-10 items-center justify-center rounded-sm bg-accent-soft font-bold text-accent">
                        {(patron?.name || 'P')[0]}
                      </span>
                      <div>
                        <p className="text-sm font-bold text-ink">{patron?.name || '—'}</p>
                        <p className="font-mono text-xs text-muted-foreground">{patronCode}</p>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3 rounded-sm border border-line bg-canvas p-4">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Book copies ({queue.length})</p>
                    {queue.map((code) => {
                      const b = bookFor(code);
                      return (
                        <div key={code} className="flex items-center gap-3 border-t border-line/70 pt-3 first:border-0 first:pt-0">
                          <SpineCover title={b?.title} genre={b?.genre} size="sm" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-bold text-ink">{b?.title || '—'}</p>
                            <p className="truncate text-xs text-muted-foreground">{b?.author || ''} · <span className="font-mono">{code}</span></p>
                          </div>
                          <Badge variant={b?.status === 'Available' ? 'success' : 'warning'} statusDot>{b?.status || 'Unknown'}</Badge>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-3 pt-1">
                    <Button variant="outline" onClick={() => act('return')} disabled={busy || queue.length === 0} className="flex-1">
                      <RotateCcw className="size-4" />
                      Process return{queue.length > 1 ? ` (${queue.length})` : ''}
                    </Button>
                    <Button onClick={() => act('checkout')} disabled={busy || queue.length === 0} className="flex-1">
                      <CheckCircle2 className="size-4" />
                      {busy ? 'Authorizing…' : `Complete checkout${queue.length > 1 ? ` (${queue.length})` : ''}`}
                    </Button>
                  </div>
                </div>
              )}

              {step < 2 && (
                <div className="flex justify-end border-t border-line pt-4">
                  <Button onClick={next} disabled={step === 0 ? !patronCode.trim() : queue.length === 0}>
                    Continue
                    <ArrowRight className="size-4" />
                  </Button>
                </div>
              )}
            </div>
          ) : (
            /* Transaction receipt */
            <div className="animate-fade-in space-y-5">
              <div className="flex items-center justify-between gap-3 rounded-md border border-success/30 bg-success/10 p-4">
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="size-6 shrink-0 text-success" />
                  <div>
                    <h2 className="text-sm font-bold text-ink">
                      {out.action === 'return' ? 'Book return confirmed' : 'Checkout authorized'}
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      {okItems.length} of {out.items.length} succeeded · {new Date().toLocaleTimeString()}
                    </p>
                  </div>
                </div>
                <Badge variant="success" statusDot>Success</Badge>
              </div>

              <div className="space-y-2 rounded-sm border border-line bg-canvas p-4">
                <div className="flex justify-between gap-3 border-b border-dashed border-line pb-3">
                  <span className="text-xs text-muted-foreground">Patron name</span>
                  <span className="text-sm font-semibold text-ink">{patron?.name || patronCode}</span>
                </div>
                {out.items.map((it) => {
                  const b = bookFor(it.copyCode);
                  return (
                    <div key={it.copyCode} className="flex items-center justify-between gap-2 border-b border-dashed border-line py-2 last:border-0 last:pb-0">
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-ink">{b?.title || it.copyCode}</span>
                        <span className="block font-mono text-[11px] text-muted-foreground">
                          {it.copyCode}{it.ok ? ` · due ${fmtDue(it.loan)}` : ''}
                        </span>
                        {!it.ok && <span className="block text-xs text-destructive">{it.error}</span>}
                      </span>
                      <Badge variant={it.ok ? 'success' : 'destructive'}>{it.ok ? 'Done' : 'Failed'}</Badge>
                    </div>
                  );
                })}
              </div>

              {firstRecs.length > 0 && (
                <div className="space-y-2">
                  <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    <Sparkles className="size-3.5 text-accent" />
                    Recommended for this patron
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {firstRecs.map((r) => (
                      <span key={r.id} className="inline-flex items-center gap-2 rounded-sm border border-line bg-canvas py-1 pl-1.5 pr-3 text-xs font-medium text-ink">
                        <SpineCover title={r.title} genre={r.genre} size="sm" className="h-6 w-5 text-[8px]" />
                        {r.title}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center gap-3 border-t border-line pt-4">
                <Button variant="outline" onClick={() => window.print()} className="flex-1">
                  <Printer className="size-4" />
                  Print receipt
                </Button>
                <Button onClick={restart} className="flex-1">
                  <QrCode className="size-4" />
                  Scan next item
                </Button>
              </div>
            </div>
          )}
        </Panel>

        {/* Right: smart dock and shift feed */}
        <div className="space-y-6">
          <Panel className="space-y-4">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <h2 className="text-sm font-bold text-ink">Circulation smart dock</h2>
              <Layers className="size-4 text-muted-foreground" />
            </div>

            <div className="space-y-3">
              <div className={cn('space-y-2 rounded-sm border p-4', patron ? 'border-success/40 bg-success/10' : 'border-line bg-canvas/60')}>
                <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <span>Slot 1 · Patron pass</span>
                  <Badge variant={patron ? 'success' : 'neutral'} statusDot>{patron ? 'Active' : 'Standby'}</Badge>
                </div>
                {patron ? (
                  <div className="flex items-center gap-3">
                    <span className="flex size-10 items-center justify-center rounded-sm bg-accent text-xs font-bold text-accent-foreground">{patron.name[0]}</span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-ink">{patron.name}</p>
                      <p className="font-mono text-[11px] text-muted-foreground">{patron.code}</p>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs italic text-muted-foreground">Waiting for a patron QR scan…</p>
                )}
              </div>

              <div className={cn('space-y-2 rounded-sm border p-4', book ? 'border-info/40 bg-info/10' : 'border-line bg-canvas/60')}>
                <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <span>Slot 2 · Book copy</span>
                  <Badge variant={book ? 'info' : 'neutral'} statusDot>{book ? 'Mounted' : 'Standby'}</Badge>
                </div>
                {book ? (
                  <div className="flex items-center gap-3">
                    <SpineCover title={book.title} genre={book.genre} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-ink">{book.title}</p>
                      <p className="truncate text-[11px] text-muted-foreground">{book.copyCode} · {book.genre}</p>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs italic text-muted-foreground">Waiting for a copy barcode scan…</p>
                )}
              </div>
            </div>
            <p className="border-t border-line pt-3 text-xs text-muted-foreground">
              Return deadline: <span className="font-mono font-bold text-accent">{policyDue}</span> · 7-day loans
            </p>
          </Panel>

          <Panel className="space-y-3">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <h2 className="text-sm font-bold text-ink">Shift activity log</h2>
              <Clock className="size-4 text-muted-foreground" />
            </div>
            {dir.recent.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">No activity processed this shift.</p>
            ) : (
              <ul className="divide-y divide-line/70">
                {dir.recent.map((l) => (
                  <li key={l.id} className="flex items-center gap-3 py-3 first:pt-1 last:pb-1">
                    <SpineCover title={l.title} genre={l.genre} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-ink">{l.title || l.copyCode}</p>
                      <p className="font-mono text-[11px] text-muted-foreground">{l.patronCode}</p>
                    </div>
                    <Badge variant={l.returnAt ? 'success' : 'default'} className="text-[10px]">
                      {l.returnAt ? 'Returned' : 'Loan'}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
